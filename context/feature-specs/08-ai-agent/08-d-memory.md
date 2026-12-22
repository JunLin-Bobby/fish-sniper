# Memory 管理、快取與使用量儲存

定義 AI 代理的四層記憶分工、單一聊天視窗的上下文視窗（context window）裁剪、首頁當日建議快取自動失效機制，以及每帳號每日額度計數表。
規劃基準：2026-12-10；實作更新：2026-12-17。整體邊界見 [AI 策略代理總覽](08-agent-architecture.md)；協調器見 [08-b](08-b-agent-orchestrator.md)，工具層見 [08-c](08-c-tools.md)。本模組（`memory.py`、`quota.py`、`supabase_repository.py`、`prompts/` 與 migration 腳本）已實作並通過離線單元測試；SQL migration 尚未套用至遠端 Supabase。

## 目標與狀態

- 已實作：四層記憶協調服務、單一聊天視窗與 Context Window 裁剪、聊天室魚獲純文字附件預載、首頁當日建議快取與魚獲版本指紋失效、記憶體 RPM 與資料庫 RPD 額度守門、三份程序記憶模板、Supabase migration 腳本與離線單元測試。
- 涵蓋：四層記憶資料來源、單一對話視窗儲存與清除、Context Window 裁剪、當日建議快取與魚獲指紋失效，以及每帳號短時／每日額度計數。

## 模組架構與存取邊界

`router.py` 依操作性質分流：單純讀寫對話、靜默查快取與額度查詢直接呼叫 `AiMemoryService` 與 `AiQuotaGuard`，避免為無推論邏輯的 CRUD 建立空殼轉接；需要多輪模型推理與工具呼叫的串流請求才交由 `AgentOrchestrator` 協調。

```mermaid
flowchart TB
  subgraph Upper["上層呼叫方（08-b / 08-e）"]
    RT["router.py\n(JWT 驗證與端點分流)"]
    OR["orchestrator.py\n(多輪推論與工具迴圈)"]
  end

  subgraph Mid["08-d 協調層（業務規則）"]
    MEM["memory.py\nAiMemoryService\n(四層記憶 · 視窗裁剪 · 指紋快取)"]
    QUOTA["quota.py\nAiQuotaGuard\n+ InMemoryRpmLimiter (進程共用)"]
  end

  subgraph Repo["08-d 資料存取層"]
    SUPA["supabase_repository.py\nSupabaseAiRepository\n(實作 Memory / Usage Protocol)"]
  end

  subgraph External["既有系統與外部資源"]
    PROMPTS["prompts/\ncommon.txt · chat.txt · daily_brief.txt"]
    CATCH["CatchLogService.get_for_user\n(驗權預載聊天室魚獲純文字附件)"]
    DB[("Supabase PostgreSQL\nai_messages · ai_daily_brief_cache · ai_usage_daily\n+ 唯讀 catch_logs 指紋 RPC")]
  end

  RT -->|"POST /chat/stream · /daily-brief/stream"| OR
  RT -->|"GET/DELETE /messages · GET /daily-brief\n(純讀寫，不經 Orchestrator)"| MEM
  RT -->|"進門驗 RPM/RPD · 查剩餘額度"| QUOTA

  OR -->|"組 WorkingMemory · 判快取 · 寫回紀錄"| MEM
  OR -->|"完成後回寫 Token 用量"| QUOTA

  MEM --> PROMPTS
  MEM --> CATCH
  MEM -->|"AiMemoryRepositoryProtocol"| SUPA
  QUOTA -->|"AiUsageRepositoryProtocol"| SUPA
  SUPA -->|"SupabaseRestClient"| DB
```

## 四層記憶對應規則

| 記憶類型 | 職責 | FishSniper 第一版實作來源 |
| --- | --- | --- |
| **Working Memory（工作記憶）** | 單次請求當下的推論上下文 | 記憶體即時組裝：裁剪後的近期對話訊息 ＋ 目前畫面地點／日期／時間／語言 ＋ 本輪使用者附加的已登記紀錄純文字摘要（後端驗權預載，不傳圖片） ＋ 本輪工具呼叫與 Observation。請求結束即釋放。 |
| **Episodic Memory（情節記憶）** | 記住發生過的對話與釣行事件 | 1. 對話歷史：新增 `ai_messages` 表。<br>2. 個人魚獲經歷：沿用既有 `catch_logs` 表，由 [08-c](08-c-tools.md) 工具按需查詢，**不複製第二份**。 |
| **Semantic Memory（語意記憶）** | 記住可重用的事實與靜態資料 | 既有官方 `fish_species` 目錄、使用者介面語言與畫面選定地點；「自動從對話萃取個人釣魚偏好」保留為第二階段擴充。 |
| **Procedural Memory（程序記憶）** | 記住規劃釣魚策略的步驟與規範 | 版本控管於 `backend/app/aiagent/memory/prompts/` 的系統提示詞模板，不存於資料庫。 |

### 程序記憶（提示詞模板）核心約束

`backend/app/aiagent/memory/prompts/` 拆分為共用規則與兩種模式模板（`chat`、`daily_brief`），明確要求模型遵守：
- 規劃策略時優先檢查目標日期的天氣（特別是氣壓變化、風速風向與降雨機率），再比對使用者附近或同魚種的歷史魚獲。
- 回答一律使用 `ToolContext.locale` 指定的語言（繁體中文或英文）。
- 缺少歷史魚獲或工具回傳失敗時，明確說明推論依據與資訊缺口，嚴禁編造魚獲、釣點或氣象數值；無相關個人資料時，先提供基於天氣與習性的基礎建議，再於結尾主動詢問使用者的慣用釣法與目標魚種（詳見 [08-f 核心使用情境](08-f-use-cases.md#使用者資料狀態與無資料引導規則)）。
- 回覆聚焦淡水釣魚策略（出釣時段、水域地形類型、釣法與作釣節奏），保持精煉易讀。

## 單一聊天視窗與 Context Window 裁剪

- **單一視窗模型**：第一版每位使用者於 `#ai` 擁有單一持續對話串，不提供多對話列表側欄。
- **顯示歷史讀取**：前端透過分頁 API 讀取 `ai_messages`（預設每次 20 則，支援往上捲動載入更早紀錄）。
- **清除／重新開始**：使用者點擊「清除對話」時，後端直接刪除該帳號在 `ai_messages` 的紀錄，讓聊天畫面與模型上下文同步歸零。**此操作不重設 `ai_usage_daily` 額度計數**，也不影響既有魚獲或當日建議快取。
- **送進模型的裁剪規則**：
  1. 僅從資料庫讀取該帳號最新 `10` 則已保存訊息（約 5 輪問答）作為候選歷史。
  2. 套用估算字元／token 預算上限（歷史對話上限約 `4,000` tokens，對應約 12,000 英文／6,000 中文字元），超額時從最舊訊息開始移除，但永遠保留最新一則使用者提問。
  3. **舊工具原始回傳不進歷史記憶**：`ai_messages` 僅保存 `user` 提問、`assistant` 最終回覆與精簡版 `trace_summary`（JSONB）；組裝下一輪 Working Memory 時，**只帶入文字問答內容**，不重複塞入上一輪的原始工具 JSON。若新問題需要最新或不同條件的資料，由模型再次呼叫工具取得。

## 首頁當日建議快取與自動失效

- **快取鍵**：以 `(user_id, location_key, forecast_date, locale)` 唯一識別，其中 `location_key` 沿用 [03 天氣規格](../03-weather.md#快取) 取小數四位座標（`"{lat:.4f},{lng:.4f}"`）。
- **預設效期**：快取有效期限為 `3` 小時（10,800 秒），且不得晚於目標地點當日結束時間。
- **魚獲變動自動失效（單向依賴）**：
  - 寫入快取時，透過 `aiagent` 的唯讀查詢計算該帳號已發布 `catch_logs` 的版本指紋 `catch_logs_fingerprint`（由「已發布總筆數 ＋ 最新 `updated_at`」組合而成，無魚獲時為 `"0:none"`）。
  - 讀取快取時重新比對目前指紋；只要使用者新增、編輯或刪除魚獲，指紋不一致即視為快取失效，觸發重新計算。
  - 此設計確保 `catch_logs` 模組完全不需要反向依賴或呼叫 `aiagent` 模組。
- **手動重新產生**：前端點擊「重新產生」時帶入 `force_refresh=true`，略過快取檢查並以新結果覆寫（upsert）同一快取鍵。

## 帳號額度與限流儲存

為防止公開 Demo 或正式環境濫用成本，採兩層護欄（不導入 Redis）：

| 層級 | 儲存位置 | 預設規則（可由環境變數調整） |
| --- | --- | --- |
| 短時防連點（RPM） | 單一後端程序記憶體滑動視窗 | 每帳號每分鐘最多 `60` 次 AI 請求（命中當日建議快取不計入）。 |
| 每日總額度（RPD） | Supabase `ai_usage_daily` 表 | 一般登入帳號每日上限 `100` 次（`chat` 與未命中快取的 `daily_brief` 合計）；以 `Asia/Taipei` 計算「今天」，跨服務重啟不歸零。 |

- **原子遞增檢查**：進入 `Agent Orchestrator` 前，於路由層透過資料庫 RPC 原子檢查目前次數並預佔額度（或在確認不命中快取後遞增）；超額立即回傳 `429`。若模型尚未產生任何輸出即因上游錯誤失敗，可視需要不扣減或記錄失敗狀態（避免浪費使用者額度）。

## 資料表規劃（Supabase Migration）

所有表皆啟用列級安全政策（RLS）並明確授權給後端服務角色，且每次後端查詢仍強制過濾 `user_id`；刪除使用者時 `ON DELETE CASCADE` 一併清理：

| 資料表 | 主要欄位 | 約束與索引 |
| --- | --- | --- |
| `ai_messages` | `id`（UUID PK）、`user_id`（FK `users.id`）、`role`（`user`／`assistant`）、`content`（TEXT）、`trace_summary`（JSONB，可空）、`created_at`（TIMESTAMPTZ） | 索引 `(user_id, created_at DESC, id DESC)`；`role` 僅允許 `user` 與 `assistant`。 |
| `ai_daily_brief_cache` | `user_id`（FK `users.id`）、`location_key`（TEXT）、`forecast_date`（DATE）、`locale`（TEXT）、`content`（TEXT）、`trace_summary`（JSONB）、`catch_logs_fingerprint`（TEXT）、`created_at`、`expires_at`（TIMESTAMPTZ） | 複合主鍵 `(user_id, location_key, forecast_date, locale)`。 |
| `ai_usage_daily` | `user_id`（FK `users.id`）、`usage_date`（DATE）、`request_count`（INT）、`input_tokens`（INT）、`output_tokens`（INT）、`updated_at`（TIMESTAMPTZ） | 複合主鍵 `(user_id, usage_date)`；計數欄位均 `>= 0`。 |

## 帳號隔離與登出清理

- 所有讀取、寫入與刪除操作均須比對 `user_id`，查不到資料時只回傳空結果或 404，不洩漏其他帳號狀態。
- 前端登出或切換帳號時，立即清空記憶體中的對話訊息、串流緩衝、當日建議與額度提示；延遲抵達的舊帳號回應不得寫回新帳號畫面。

## 實作位置

| 位置 | 職責 |
| --- | --- |
| `backend/app/aiagent/memory/memory.py` | Working Memory 組裝、Context Window 裁剪、魚獲指紋比對與快取讀寫協調。 |
| `backend/app/aiagent/memory/quota.py` | 記憶體 RPM 滑動視窗與每日 RPD 額度檢查。 |
| `backend/app/aiagent/memory/supabase_repository.py` | `ai_messages`、`ai_daily_brief_cache`、`ai_usage_daily` 與魚獲指紋的資料存取。 |
| `backend/app/aiagent/memory/prompts/` | `common.txt`、`chat.txt`、`daily_brief.txt` 等程序記憶模板。 |
| `supabase/migrations/` | 新增上述三張表與每日額度檢查 RPC。 |

## 完成檢查

- 連續對話超過 10 則訊息時，前端仍可往上捲動讀取完整歷史，但送入 `LLMClient` 的歷史訊息受輪數與預算上限裁剪且永遠保留最新提問。
- 上一輪工具回傳的大段 JSON 不會原封不動出現在下一輪 `LLMRequest.messages` 中。
- 產生當日建議後重複請求同一地點與日期會命中快取；新增、編輯或刪除任一魚獲後再次請求會因指紋變更而重新產生。
- 清除對話會清空 `ai_messages`，但不重設 `ai_usage_daily` 的當日已用次數。
- 超過每分鐘或每日上限時後端拒絕呼叫模型；服務重啟後當日已用額度仍保留。
- 登出換帳號後不會看見前一帳號的對話、當日建議或遲到串流片段。

## 待確認

- 若後續導入免登入「Demo 訪客體驗模式」，是否為 Demo 帳號配置較嚴格的每日總額度（例如每日 10 次或僅開放快取當日建議），避免公開連結耗盡 API 額度。
- 若單帳號對話累積至數百則以上，是否於第二階段加入「自動滾動摘要（Rolling Summary）」將早期對話壓縮成背景段落。
