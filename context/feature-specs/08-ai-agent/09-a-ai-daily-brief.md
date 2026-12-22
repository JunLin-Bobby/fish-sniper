# AI 當日策略（首頁每日建議與建議依據）

讓使用者在首頁針對目前選定的地點與日期，按需觸發 AI 代理結合天氣預報與本人歷史魚獲，以結構化指標卡與串流短評呈現當日出釣策略，並可查看「建議依據」。
規劃基準：2026-12-21。整體代理架構見 [08 總覽](08-agent-architecture.md)，推論迴圈見 [08-b](08-b-agent-orchestrator.md)，快取與額度見 [08-d](08-d-memory.md)，共用儀表板版面見 [06 儀表板版面](../06-dashboard-layout.md)。互動預演已建於 [v4 首頁預覽](../../ui-exploration/v4/index.html#home)。

## 目標與狀態

- **後端與前端均已實作並通過離線建置與單元測試**：`/api/v1/ai/daily-brief`、`/api/v1/ai/daily-brief/stream`、`ai_daily_brief_cache`、`prompts/daily_brief.txt` 結構化輸出標記，以及前端 `DailyBriefCard`、`DailyBriefBasisContent`、`useDailyBrief` 與 `DashboardPage` 串接皆已完成；遠端 Supabase 連線已驗證，真實帳號端對端 Gemini 串流待人工登入實測。
- **後續版本項目**：座標反查地名（Reverse Geocoding）列為後續功能；第一版「建議地區」元件先直接顯示魚獲／選定座標。

## 使用流程

1. 使用者開啟首頁（`#home`）或切換天氣卡上的地點與 7 天日期時，前端靜默呼叫 `GET /api/v1/ai/daily-brief` 檢查該 `(地點座標, 日期, 語系)` 是否存在有效快取；此步驟**不呼叫 LLM、不扣額度**。
2. 若無有效快取，卡片顯示閒置預覽（座標、三格指標虛線佔位與「產生今日建議」主按鈕）。
3. 使用者點擊「產生今日建議」後，前端以 `fetch`＋`Authorization: Bearer` 呼叫 `POST /api/v1/ai/daily-brief/stream`，即時顯示工具查證進度（查天氣、檢索附近個人魚獲）、填入結構化指標卡並逐字串流戰術短評；串流期間可點「停止」中止請求。
4. 生成完成後自動寫入快取；重新整理或切回同地點日期直接回填並顯示「已快取」徽章。使用者可點「重新產生」（帶 `force_refresh: true`）強制重算，或點「進入 AI 討論 →」前往 `#ai` 深入追問。
5. 點擊右上「建議依據」開啟共用彈窗，核對本次實際查證的天氣日期與個人魚獲筆數，並可直接點擊參考魚獲開啟 [04-a 魚獲詳情彈窗](../04-a-catch-logs-card.md)。
6. 當使用者新增、編輯或刪除任何一筆魚獲後，透過魚獲版本指紋自動使舊快取失效，回到首頁時不會顯示過期建議。

---

## 後端規格

### API 端點與權限契約

所有端點掛載於 `/api/v1/ai`，強制套用 `CurrentUserDependency`（`Authorization: Bearer <JWT>`），請求 Schema 均採 `extra="forbid"`，絕不接受前端傳入 `user_id`。

| 端點 | 方法與回應 | 職責與行為規則 |
| --- | --- | --- |
| `/api/v1/ai/daily-brief` | `GET`（JSON） | 查詢參數：`latitude`（`-90..90` 有限值）、`longitude`（`-180..180` 有限值）、`forecast_date`（`YYYY-MM-DD`）、`locale`（`zh-TW`／`en`）。僅比對快取有效期限與魚獲指紋，**不呼叫 LLM、不扣額度**。未命中回傳 `{ brief: null, quota }`。 |
| `/api/v1/ai/daily-brief/stream` | `POST`（SSE） | 請求 `{ location: { latitude, longitude, name? }, forecast_date, locale, force_refresh? }`。未命中快取或 `force_refresh=true` 時才預佔 1 次每日額度並執行代理；快取命中時直接以 SSE 推送快取內容與 `cached: true`，**不扣額度、不重呼 LLM**。 |

### 前導檢查、限流與串流標頭

- **金鑰檢查**：`POST /api/v1/ai/daily-brief/stream` 若偵測 `GEMINI_API_KEY` 未設定，直接回傳 HTTP `503` JSON（`{ code: "service_unconfigured", message_key: "ai.error.service_unconfigured" }`），不影響 `GET /daily-brief` 與非 AI 路由。
- **入口額度攔截**：需執行模型推論前，由 `AiQuotaGuard.check_and_reserve()` 依序檢查記憶體 RPM（預設 `60 次/分`）與資料庫原子 RPD（`reserve_ai_daily_quota`，預設 `100 次/日`）；超額直接回傳 HTTP `429` JSON（含 `code`、`message_key`、`retry_after_seconds`、`quota`）與 `Retry-After` 標頭，不建立 SSE。
- **SSE 傳輸標頭與斷線清理**：回應須帶 `Content-Type: text/event-stream`、`Cache-Control: no-cache`、`X-Accel-Buffering: no`。偵測 `request.is_disconnected()` 時立即跳出並呼叫 `events.aclose()`，中止後端代理迴圈且不寫入半截快取。
- **Token 統計與輸出上限**：單次當日建議推論設定 `reasoning_effort="low"`、`max_output_tokens=600`（待升級結構化輸出時視需要微調），完成後將各輪累計的 `input_tokens` 與 `output_tokens`（含 `thoughts_token_count`）透過 `record_ai_token_usage` 寫入 `ai_usage_daily`。

### 快取與單向失效機制

- **快取複合鍵**：`(user_id, location_key, forecast_date, locale)`，其中 `location_key` 統一將經緯度格式化為小數四位（如 `24.9582,121.5416`）。
- **有效條件**：同時滿足 `expires_at > now`（預設 TTL 3 小時且不跨台北當地隔日 `00:00`）且 `catch_logs_fingerprint` 與即時呼叫 `get_catch_logs_fingerprint(user_id)` 一致。
- **單向依賴**：`catch_logs` 模組不反向呼叫 `aiagent`；魚獲新增／編輯／刪除後由指紋差異自動判定快取失效。
- **降級不快取**：若推論過程發生工具逾時、工具錯誤或達 `max_steps` 強制收斂（`outcome.degraded == True`），當次結果仍可呈現給前端，但**不寫入** `ai_daily_brief_cache`，方便使用者稍後重試。

### 結構化指標與推薦程度（待定案擴充項目）

為支援前端模組化顯示五項核心資訊，後續需於後端補齊以下資料契約與 Prompt 規則：

- **固定來源指標（由後端工具資料直接衍生，不靠模型猜測數值）**：
  - `rain_probability_pct`（降雨機率 `%`）與簡短判讀鍵
  - `wind_speed_mps`、`wind_direction`（風速與風向）
  - `target_location`：`{ latitude, longitude, display_name: null }`（座標反查地名完成前 `display_name` 維持 `null`，前端直接顯示座標）
- **AI 推論衍生欄位（須定義結構化輸出與 Prompt 準則）**：
  - `recommendation_tier`：`Literal["low", "medium", "high", "peak"]`（對應「低／中／高／極高」，暫不顯示百分比分數）
  - `best_window`：當日主力時段（如 `06:00–08:30`）與選填次佳時段
  - `species_recommendations`：**最多 2 筆**魚種專屬建議清單，每筆包含 `species_id?`、`species_name`（推薦魚種）、`tag?`（如「個人紀錄」或「氣象適配」）與 `advice`（針對該魚種的特別作釣建議，避免重複羅列卡片上已有的氣象數字）
- **評判標準草擬方向（待於 `prompts/daily_brief.txt` 與規則層收斂）**：
  - 綜合考量降雨機率、風速與陣風、氣壓變化趨勢（如降壓轉變窗口）、氣溫適宜區間，以及使用者於該座標周邊的歷史中魚時段與魚種紀錄；若遇雷雨／強風等安全風險，即使歷史咬況佳仍須強制壓低推薦等級。

### 後端實作位置

| 位置 | 狀態 | 職責 |
| --- | --- | --- |
| `backend/app/aiagent/router.py` | 已實作 | 定義 `GET /daily-brief`、`POST /daily-brief/stream`、前導 503／429 檢查與 SSE 包裝。 |
| `backend/app/aiagent/schemas.py` | 已實作（結構化欄位待擴充） | 請求驗證、快取回應 DTO 與 SSE 事件序列化。 |
| `backend/app/aiagent/orchestrator/orchestrator.py` | 已實作 | `run_daily_brief()` 快取命中分流、多輪工具迴圈與降級不快取判斷。 |
| `backend/app/aiagent/memory/memory.py` | 已實作 | `lookup_daily_brief()`、`save_daily_brief()` 與指紋／TTL 檢查。 |
| `backend/app/aiagent/memory/prompts/daily_brief.txt` | 已實作（評判規則待細化） | 當日建議程序記憶與推薦程度輸出規範。 |
| `supabase/migrations/202612170001_create_ai_memory_and_usage.sql` | 已套用遠端 DB | 建立 `ai_daily_brief_cache`、`ai_usage_daily` 與三個 RPC。 |

---

## 前端規格

### 卡片五種狀態與互動行為

| 狀態 | 畫面內容與操作 |
| --- | --- |
| 未選地點 | 提示先在天氣卡選定釣點或授權定位；停用「產生今日建議」按鈕。 |
| 尚無建議（預設閒置） | 顯示目標座標與日期、三格虛線佔位預覽（降雨機率／風速／最佳時段）、實心綠主按鈕「產生今日建議」與次按鈕「進入 AI 討論 →」。 |
| 產生中（串流） | 顯示即時工具查證膠囊（進行中脈動藍點 → 完成綠點）、資料回傳後展開結構化指標區並逐字串流戰術短評與游標；操作列改顯示「停止」按鈕（觸發 `AbortController.abort()`）。 |
| 已產生／已快取 | 完整呈現五個結構化部位與戰術短評；快取命中時於標題旁顯示「已快取」徽章；底部提供「重新產生」與「進入 AI 討論 →」。 |
| 錯誤／達額度上限 | 卡片內顯示可讀錯誤提示（`429` 顯示剩餘重置時間，`503` 顯示服務未啟用）與重試按鈕；**不影響**同頁天氣、魚獲與裝備卡操作。 |

### 結構化版面與元件部位分工

卡片由上至下分為五個固定部位，資訊依類別拆開，不將氣象數字與策略文字混成單一大段：

| 部位 | 元件內容 | 顯示規則 |
| --- | --- | --- |
| 1. 表頭列 | `AI 當日策略` 膠囊、選填 `已快取` 膠囊、右側 `建議依據` 連結 | 點擊 `建議依據` 開啟 `WorkspaceDialog`。 |
| 2. 建議地區橫幅 | 左側定位圖示＋`建議座標` 標籤＋`參考 N 筆魚獲`（或 `僅依氣象推論`）膠囊＋等寬座標＋`地名轉換待開發` 副標（右側四階推薦程度徽章**暫時隱藏**，待釣況分析 Prompt 與評判準則完善後重新開放） | 座標完整顯示不截斷（`tabular-nums`）；未來接入反查地名後以地名為主標題、座標退為副標。 |
| 3. 核心指標三格卡 | 三欄等寬小卡：**降雨機率**（水滴圖示＋`%`＋口語判讀）、**風速**（風速圖示＋`m/s`＋風向體感）、**最佳時段**（時鐘圖示＋主力時段＋次佳窗口） | 桌面採 3 欄並排；手機（`< 480px`）改為「降雨機率＋風速」並排、「最佳時段」獨佔整列橫條，兼顧可讀性與零溢位。 |
| 4. 魚種特別建議輪播區（`.brief-advice-box`） | 獨立微框容器，單頁拆成兩塊：**推薦魚種**（標籤＋魚種名稱＋來源／釣法副標）與**針對該魚種的特別建議**（1–2 句專屬操餌與標點策略）；**最多 2 種魚** | 採**左右滑動輪播**（搭配左右切換鈕與分頁圓點）**僅切換本建議區塊**，上方座標、推薦程度與三格指標卡固定不動且不整頁重繪；串流期間先呈現第 1 種魚的即時逐字輸出，啟用 `prefers-reduced-motion` 時停用滑動過渡與游標閃爍。 |
| 5. 底部資訊與操作列 | 查證日期與來源筆數、`重新產生` 按鈕、`進入 AI 討論 →` 按鈕 | 寫入／串流期間鎖定重複點擊。 |

### 四階推薦程度色階規則（目前前端暫時隱藏）

> 註：因釣況評判 Prompt 尚未收斂，前端 `DailyBriefCard` 暫時隱藏推薦程度徽章（解析器與樣式保留，待後續重新啟用）。

推薦程度採四階文字搭配 4 格訊號條（依序點亮 1／2／3／4 格），以明確區分出釣適宜度與熱度，**此處為當日策略推薦徽章的專屬四階語意色定義**：

| 等級 | 繁中／英文 | 亮格數 | 深色模式（Dark / OLED）主色 | 淺色模式（Light Glass）主色 |
| --- | --- | --- | --- | --- |
| `low` | 低 / Low | 1 / 4 | 綠色（`#2ee88a`） | 深翠綠（`#0f8a52`） |
| `medium` | 中 / Fair | 2 / 4 | 藍色（`#4da6ff`） | 湛藍（`#1a6fd4`） |
| `high` | 高 / High | 3 / 4 | 金色（`#f5c451`） | 琥珀金（`#a66d04`） |
| `peak` | 極高 / Prime | 4 / 4 | 紅色（`#ff5c6c`＋柔光暈） | 緋紅（`#c82333`） |

### 「建議依據」彈窗（共用 `WorkspaceDialog`）

- 尚未產生當日建議時：簡述本功能僅結合目前選定天氣與登入帳號本人魚獲，不存取他人資料。
- 已有當日建議（含已快取）時：依序條列 `trace` 中的工具查證結果（查詢地點日期、找到的魚獲筆數），並以可點擊膠囊列出 `referenced_catch_log_ids` 對應魚獲，點擊直接開啟 [04-a 魚獲詳情彈窗](../04-a-catch-logs-card.md)；若為 0 筆魚獲，明確註明本次僅依氣象條件推論。

### 狀態生命週期與安全要求

- **禁止原生 `EventSource`**：所有串流請求須由 `frontend/src/ai/api/aiApi.ts` 使用 `fetch`＋`Authorization: Bearer` 標頭與 `ReadableStream` 解析，避免 JWT 出現在 URL。
- **競態與帳號隔離**：切換地點、切換日期、元件卸載或登出／換帳號時，立即呼叫 `AbortController.abort()` 中止進行中的串流並丟棄晚到事件，清空前一位使用者的記憶體快取。
- **魚獲變動同步**：當 `DashboardPage` 偵測魚獲新增、編輯或刪除成功時，主動清除前端暫存並重新觸發一次靜默 `GET /daily-brief`（確保立即回到未命中閒置態）。
- **雙語與響應式**：繁中／英文完整覆蓋所有標籤、口語判讀、四階名稱與錯誤訊息；在 `320px–1920px` 寬度下不得出現整頁水平溢位。

### 前端實作位置

| 位置 | 狀態 | 職責 |
| --- | --- | --- |
| `frontend/src/ai/api/aiApi.ts` | 規劃中 | 封裝 `GET /daily-brief` 與 `POST /daily-brief/stream` 的 `fetch`＋SSE 解析與錯誤型別化。 |
| `frontend/src/ai/hooks/useDailyBrief.ts` | 規劃中 | 管理五種狀態、`AbortController`、地點／日期／魚獲變動重查與帳號切換清理。 |
| `frontend/src/ai/components/DailyBriefCard.tsx` | 規劃中 | 呈現五個模組化部位、四階色階徽章、三格核心指標與串流游標。 |
| `frontend/src/ai/components/DailyBriefBasisContent.tsx` | 規劃中 | 於共用 `WorkspaceDialog` 渲染查證軌跡與可點擊魚獲參考連結。 |
| `frontend/src/dashboard/pages/DashboardPage.tsx` | 規劃中 | 替換首頁 AI 佔位卡，傳入共用選定地點／日期、魚獲版本訊號與跳轉 `#ai`／開啟魚獲詳情回呼。 |

---

## 完成檢查

- 開啟首頁或切換地點／日期時只呼叫 `GET /api/v1/ai/daily-brief`，絕不自動呼叫模型或扣除每日額度。
- 點擊「產生今日建議」正確串流工具進度與短評並寫入快取；重整後自動回填「已快取」；新增／編輯／刪除魚獲後快取自動失效。
- 卡片完整拆分為建議座標、四階推薦程度（綠低／藍中／金高／紅極高）、降雨機率（含 icon）、風速（含 icon）、最佳時段（含 icon）與魚種特別建議輪播區（拆成「推薦魚種」＋「針對魚種的特別建議」，最多 2 種，左右滑動僅切換建議區塊不影響上方指標），且在 `320、390、700、960、1200、1440、1920px` 皆無座標截斷或水平溢位。
- 點擊「建議依據」可核對實際工具步驟並開啟對應魚獲詳情；點擊「停止」可即時中止前後端串流且不殘留損壞快取。
- 觸發 `429` 額度上限、`503` 服務未啟用或網路中斷時，僅在卡片內降級提示，不影響天氣、魚獲與地圖操作。

## 待確認

- 四階推薦程度（`low`／`medium`／`high`／`peak`）的最終權重與門檻（氣象規則為主＋AI 微調，或完全由 LLM 結構化輸出）。
- 後端結構化欄位在 SSE 中的傳輸方式（於 `done` 附帶 `structured` 物件，或於工具完成後發出一顆獨立 `brief_meta` 事件讓指標卡提早亮起）。
- 座標反查地名（Reverse Geocoding）的供應商選型與快取策略（留待後續獨立規劃）。
