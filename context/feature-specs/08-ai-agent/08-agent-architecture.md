# AI 策略代理總覽與架構

讓使用者在 FishSniper 內結合天氣預報與個人魚獲紀錄，透過工具調用型 AI 代理取得當日出釣建議並進行多輪策略討論。
規劃基準：2026-12-10。本文件定義整體邊界與共通規則，各模組細節分列於同目錄子規格；目前整體狀態為「規劃中」，尚未實作。

## 目標與狀態

- 規劃中：串接外部大型語言模型（LLM）與既有的天氣、私人魚獲服務，完成首頁「AI 當日建議」與 `#ai` 戰術對話工作區。
- 第一版涵蓋：唯讀工具調用迴圈、事件串流（SSE，Server-Sent Events）即時進度與文字輸出、對話紀錄保存、首頁當日建議快取、執行軌跡（Tool Trace）可解釋介面，以及每帳號額度控管。
- 現有介面邊界沿用 [06 儀表板與工作區版面](../06-dashboard-layout.md)，未串接完成前維持既有狀態提示。
- 常用裝備工具（`get_my_gear`）、長期個人偏好自動萃取與多代理協作列為後續版本。

## 使用流程

1. 使用者在首頁選好地點與日期後，點擊「產生當日建議」觸發 AI 代理。若該帳號在同一地點與日期已有有效快取，直接回傳快取結果；使用者可手動點「重新產生」。
2. 代理依需求呼叫天氣與本人魚獲工具，完成後顯示當日策略摘要。點擊「建議依據」可查看本次實際參考的天氣日期與魚獲紀錄。
3. 使用者進入 `#ai` 戰術工作區，在單一專屬對話視窗中持續提問；需要切換全新話題或清空畫面時，可點擊「開啟新對話／清除紀錄」。
4. 後端以 SSE 串流推送代理目前執行的工具步驟、逐字回覆與精簡版執行軌跡；前端即時顯示進度，並在回覆上方折疊呈現查證來源。
5. 若單一工具失敗、模型逾時或觸發額度上限，系統回傳可理解的降級訊息與後續操作，不影響首頁天氣、魚獲或地圖使用。

## 整體架構與資料流

AI 代理不另設獨立微服務，也不在代理內部額外包裝「環境 API」；既有的天氣與魚獲服務即為代理互動的環境（Environment）。

```mermaid
flowchart TB
  subgraph Client["Frontend (React)"]
    HomeBrief["#home 當日建議卡 + 建議依據彈窗"]
    AIChat["#ai 戰術對話 + 折疊執行軌跡"]
  end

  subgraph AIRouter["FastAPI Router (backend/app/aiagent/router.py)"]
    AuthRL["JWT 驗證 + Rate Limit 與額度檢查"]
  end

  subgraph AgentCore["Agent Core (backend/app/aiagent/)"]
    Orchestrator["Agent Loop / Orchestrator\n(迴圈控制 · 降級 · 組裝 Trace)"]
    LLMClient["LLM Client Adapter\n(模型設定 · 串流 · 例外轉譯)"]
    MemoryMgr["Memory 組裝\n(工作記憶 · 對話 DB · Prompt 規則)"]
    ToolReg["Tool Registry & Executor\n(Schema 宣告 · 強制注入 ToolContext)"]
  end

  subgraph Env["Environment (既有系統與外部服務)"]
    WeatherSvc["CachedForecastService\n(Open-Meteo)"]
    CatchSvc["CatchLogService / Repo\n(catch_logs · fish_species)"]
    AIDB[("Supabase\nai_messages · ai_daily_brief_cache · ai_usage_daily")]
    Provider["外部 LLM API\n(首發 Gemini API)"]
  end

  HomeBrief --> AuthRL
  AIChat --> AuthRL
  AuthRL -->|"POST 串流推論"| Orchestrator
  AuthRL -->|"GET/DELETE 歷史與快取\n(純讀寫，不經 Orchestrator)"| MemoryMgr

  Orchestrator <--> MemoryMgr
  MemoryMgr <--> AIDB

  Orchestrator <-->|"messages + tool schemas\n→ text / tool_calls"| LLMClient
  LLMClient <--> Provider

  Orchestrator -->|"Action (tool + args + ToolContext)"| ToolReg
  ToolReg -->|"Observation (瘦身摘要 / 降級錯誤)"| Orchestrator

  ToolReg --> WeatherSvc
  ToolReg --> CatchSvc
```

## 子規格與模組分工

同一條規則只在對應子規格完整定義，其他文件以連結引用。

| 子規格 | 對應模組 | 負責定義的內容 |
| --- | --- | --- |
| [08-a-llm-client.md](08-a-llm-client.md) | LLM Client Adapter | 首發供應商（Gemini API／`google-genai`）、模型與推論參數、統一輸入輸出介面、串流解析、逾時重試與例外轉譯。 |
| [08-b-agent-orchestrator.md](08-b-agent-orchestrator.md) | Agent Loop / Orchestrator | 當日建議與對話共用的推論迴圈、最大步數（`max_steps`）、終止與降級條件、Token／耗時統計與內部軌跡收集。 |
| [08-c-tools.md](08-c-tools.md) | Tool Registry & Executor | 工具上下文（`ToolContext`）注入契約、工具宣告 Schema、串接既有服務的規則、輸出瘦身限制與單工具容錯。 |
| [08-d-memory.md](08-d-memory.md) | Memory 組裝與儲存 | 工作／情節／語意／程序四層記憶來源、對話與當日建議快取資料表結構、上下文視窗裁剪與登出隔離。 |
| [08-e-api-and-ui.md](08-e-api-and-ui.md) | FastAPI Router 與對外契約總覽 | 共用 API 端點、SSE 傳輸規範與事件契約總覽；兩大產品介面的前後端細部規格已拆分至下方 `09-a`、`09-b`。 |
| [08-f-use-cases.md](08-f-use-cases.md) | 核心使用情境與期望行為 | 四種資料狀態與五個典型釣魚提問的 Turn 流程、工具驗證矩陣、聊天室紀錄附件與無資料主動引導規則。 |
| [09-a-ai-daily-brief.md](09-a-ai-daily-brief.md) | AI 當日策略（首頁） | 首頁每日建議前後端分開規格：快取與指紋失效、五部位結構化卡片、四階推薦色階與「建議依據」彈窗。 |
| [09-b-ai-chat-workspace.md](09-b-ai-chat-workspace.md) | AI 策略聊天室（`#ai`） | `#ai` 單一對話視窗前後端分開規格：SSE 工具軌跡、附件驗權預載與無背景浮空五卡式附件選擇器。 |

## 安全、權限與額度規則

以下為整套 AI 功能的不變條件，沿用 [系統架構](../../architecture-context.md#不變條件)：

- **金鑰與呼叫邊界**：LLM API 金鑰只存於後端環境變數，瀏覽器不直接呼叫任何模型供應商。
- **身分與資料隔離**：所有 AI 端點皆須通過 `CurrentUserDependency` 驗證。工具執行一律由後端注入已驗證的 `ToolContext.user_id`，模型參數不接受也不信任任何帳號 ID。查不到或非本人的對話紀錄一律回傳 404。
- **唯讀工具邊界**：第一版所有工具均為唯讀查詢，禁止代理新增、修改或刪除魚獲、照片或帳號資料。
- **隱私與供應商方案**：開發測試可使用免費層；正式環境若會送出真實私人魚獲摘要，應使用不將 API 內容用於模型訓練的付費方案（含訂閱附帶抵用金），並在送出前剔除圖片連結與非必要個資。
- **防濫用與成本護欄（位於入口層 `AIRouter`＋使用量計數）**：所有端點於進入代理迴圈前，在路由入口依賴執行每帳號短時限流（rate limit）與每日請求上限檢查；超額直接回傳 `429` 且不呼叫 LLM。首頁當日建議一律採手動點擊觸發並搭配快取，避免載入首頁即消耗額度。
- **快取一致性（單向依賴）**：使用者新增、編輯或刪除魚獲後，首頁當日建議快取須自動失效。做法以 `aiagent` 讀取該帳號最新魚獲版本（如筆數與最新更新時間）比對快取狀態，不讓 `catch_logs` 反向依賴 `aiagent`。
- **單一對話與視窗管理**：第一版採每帳號單一聊天視窗搭配「清除／重設對話」操作；資料庫保留顯示紀錄，送進模型的上下文由 Memory 層依最近輪數與 token 上限裁剪，避免超過模型視窗（context window）。
- **禁止編造資料**：當使用者沒有相關魚獲或工具回傳不可用時，代理必須明確說明推論依據與缺口，不可虛構歷史魚獲或天氣數值。

## 非目標範圍

- 不導入重型代理框架（如 LangChain、LangGraph、CrewAI），以官方 SDK 搭配輕量迴圈實作。
- 第一版不建置向量資料庫（Vector DB）或 RAG 管線；私人魚獲與魚種直接透過結構化查詢工具存取。
- 不實作魚種照片辨識、照片地點推論或自動修改魚獲紀錄。
- 不在代理內開放檔案系統、終端機或任意網址抓取工具。
- 不提供跨帳號或公開社群的釣點推薦。

## 實作位置

| 位置 | 預計職責 |
| --- | --- |
| `backend/app/aiagent/` | 路由、限流、Agent 迴圈、LLM Client Adapter、Tool Registry、Memory 組裝、提示詞（`prompts/`）與資料存取層（repository）。 |
| `backend/app/weather/`、`backend/app/catch_logs/` | 維持既有職責；由 `aiagent` 的工具層透過依賴注入呼叫，不反向依賴 `aiagent`。 |
| `backend/app/core/config.py` | 管理 LLM 金鑰、預設模型、逾時、最大步數與每帳號額度設定。 |
| `supabase/migrations/` | 新增對話、訊息與當日建議快取資料表及權限約束。 |
| `frontend/src/ai/` | SSE 串流客戶端、對話與當日建議狀態管理、`#ai` 戰術工作區、工具軌跡折疊元件與「建議依據」內容。 |
| `frontend/src/dashboard/` | 串接首頁當日建議卡與「建議依據」彈窗，共用目前選定的地點與預報日期。 |

## 完成檢查

以下為整體架構整合後的驗收要求，各模組細項見對應子規格：

- 未登入請求或存取他人對話 ID 時，後端正確拒絕（401／404），且任何提示詞注入都無法查詢其他帳號魚獲。
- 進入首頁不會自動呼叫模型；點擊產生後可取得並快取建議，點「建議依據」顯示與實際工具呼叫一致的來源。
- `#ai` 對話可即時串流顯示工具執行進度與回覆文字，重新整理後仍可讀取已保存的對話歷史。
- 模型回傳 `429`、逾時或單一工具（例如天氣）失敗時，代理能優雅降級且不影響其他工作區。
- 更換 LLM 供應商設定或以假客戶端（mock）執行測試時，不須修改 Agent 迴圈、工具或前端程式。
- 320px 手機至 1920px 桌面與繁中／英文切換下，`#home` 與 `#ai` 介面皆符合 v4 純黑極簡規範且無水平溢出。

## 待確認

- 若導入免登入 Demo 訪客模式，其獨立每日額度與限流策略（見 [08-d](08-d-memory.md#待確認)）。
- 上線預設 Gemini 模型代號、思考預算與前端 Markdown 渲染套件選型（見 [08-a](08-a-llm-client.md#待確認) 與 [08-e](08-e-api-and-ui.md#待確認)）。
- 未來導入常用裝備功能後，以新增唯讀工具 `get_my_gear` 的方式接入（見 [08-c](08-c-tools.md#待確認)）。
