# API 契約、SSE 串流與前端介面

定義 AI 代理對外的 FastAPI 端點、事件串流（SSE）與工具軌跡（Tool Trace）資料契約，以及首頁當日建議與 `#ai` 戰術對話的互動規格。
規劃基準：2026-12-10。整體邊界見 [AI 策略代理總覽](08-agent-architecture.md)；協調器見 [08-b](08-b-agent-orchestrator.md)，記憶與快取見 [08-d](08-d-memory.md)，共用版面與 v4 視覺規則見 [06 儀表板版面](../06-dashboard-layout.md)。本文件目前狀態：後端 API 與 SSE 串流（`backend/app/aiagent/router.py`、`schemas.py`）已實作並通過離線整合測試；正式 React 前端整合尚未開始（已完成 `context/ui-exploration/v4/` 互動預演）。

## 目標與狀態

- 規劃中：取代首頁 AI 摘要卡與 `#ai` 工作區的「功能尚未提供」佔位狀態，接上真實 SSE 串流、快取讀取與「建議依據」來源檢視。
- 首頁當日建議採「預設點擊產生＋有效快取自動回填」，不於開啟首頁時主動呼叫 LLM。
- `#ai` 採每帳號單一對話視窗，並以可折疊的工具執行軌跡呈現代理查證過程。

## 對外 API 契約

所有端點掛載於 `/api/v1/ai`，皆須通過 `CurrentUserDependency`（`Authorization: Bearer <JWT>`）驗證；所有請求 Schema 皆採 `extra="forbid"`。

| 端點 | 方法與回應型別 | 用途與請求內容 |
| --- | --- | --- |
| `/api/v1/ai/daily-brief` | `GET`（JSON） | 僅讀取目前 `(latitude, longitude, forecast_date, locale)` 是否存在未過期且魚獲指紋一致的快取；**不呼叫 LLM、不扣額度**。無快取回傳 `{ brief: null, quota }`。 |
| `/api/v1/ai/daily-brief/stream` | `POST`（SSE） | 請求 `{ location: { latitude, longitude, name? }, forecast_date, locale, force_refresh? }`。未命中快取或 `force_refresh=true` 時執行代理並串流推送；命中快取時直接回傳快取內容與 `cached: true`。 |
| `/api/v1/ai/messages` | `GET`（JSON） | 讀取單一對話視窗歷史訊息。查詢參數：`limit`（預設 `20`、上限 `50`）、`before_id`（選填，向上分頁游標）。回應 `{ items, has_more, quota }`。 |
| `/api/v1/ai/chat/stream` | `POST`（SSE） | 請求 `{ message, locale, selected_location?, selected_date?, attached_catch_log_ids? }`（`message` 去除頭尾空白後須為 1–1,000 字元；`attached_catch_log_ids` 選填，最多 3 筆 UUID，未來擴充 `attached_gear_ids`）。後端驗證附件擁有權後預載純文字摘要，不傳圖片給模型，進入代理迴圈並以 SSE 串流推送。 |
| `/api/v1/ai/messages` | `DELETE`（`204`） | 清空登入帳號於單一對話視窗的 `ai_messages` 紀錄；不影響每日額度與魚獲紀錄。 |

### 傳輸安全與串流規範

- **禁止 URL 攜帶權杖**：前端必須使用 `fetch` 搭配 `Authorization: Bearer` 標頭、`ReadableStream` 解析 SSE 與 `AbortController` 支援取消；不得使用瀏覽器原生 `EventSource` 把 JWT 放進查詢字串。
- **入口額度攔截**：請求在進入代理迴圈前若觸發每分鐘限流或每日額度上限，直接回傳 HTTP `429` JSON（含 `code`、`retry_after_seconds`、`quota`），不建立 SSE 串流。
- **未設定金鑰降級**：若後端未設定 `GEMINI_API_KEY`，串流端點直接回傳 HTTP `503`（`code: "service_unconfigured"`），前端顯示服務尚未啟用提示。
- **快取標頭與代理相容**：SSE 回應須帶入 `Content-Type: text/event-stream`、`Cache-Control: no-cache` 與 `X-Accel-Buffering: no`，避免反向代理緩衝導致前端卡住。

## SSE 事件與 Tool Trace 契約

每個 SSE 事件採用標準 `event: <name>` 與單行 JSON `data: <payload>` 格式：

| 事件名稱 | Payload 欄位 | 前端處理行為 |
| --- | --- | --- |
| `tool_started` | `step`、`tool_name`、`i18n_key`、`params_summary` | 於該則回覆上方的執行軌跡區塊新增進行中步驟。 |
| `tool_finished` | `step`、`tool_name`、`status`（`ok`／`empty`／`error`）、`i18n_key`、`display_data`（如 `count`、`date`）、`referenced_catch_log_ids` | 更新對應步驟狀態與精簡查證結果。 |
| `text_delta` | `text` | 即時附加到目前串流中的回覆文字。 |
| `done` | `message_id`（對話模式）、`cached`（當日建議模式）、`trace`（完整精簡步驟陣列）、`quota`（`used`、`limit`、`resets_at`） | 結束串流、自動收合執行軌跡、更新剩餘額度顯示。 |
| `error` | `code`、`message_key`、`retry_after_seconds?` | 終止串流並以冰灰警示顯示原因與重試操作；已收到的半截文字標記為未完成，不覆蓋既有成功紀錄。 |

- **對外資料過濾**：`trace` 僅包含可供雙語顯示的 `i18n_key`、簡短統計 `display_data` 與該帳號自己的 `referenced_catch_log_ids`，絕不回傳系統提示詞、原始工具 JSON、座標計算細節或後端例外堆疊。

## 首頁「AI 當日建議」與「建議依據」介面

版面比例與斷點沿用 [06 儀表板版面](../06-dashboard-layout.md#首頁資訊排列)，套用 v4 純黑極簡配色（`#000000` 基底、輕毛玻璃卡片、`#2ee88a` 主綠、`#42d9ec` 青色與冰灰警示，不使用紅、橙、黃、紫、粉）。

| 卡片狀態 | 呈現內容與操作 |
| --- | --- |
| 未選地點 | 提示先在天氣卡選擇釣點位置；「產生當日建議」按鈕停用。 |
| 尚無建議（預設） | 簡短說明將結合目前所選地點、日期的天氣與個人魚獲；提供實心綠主按鈕「產生當日建議」。切換地點或日期時先靜默呼叫 `GET /api/v1/ai/daily-brief` 檢查是否已有快取。 |
| 產生中（串流） | 顯示即時工具步驟提示與逐字生成內容，提供「停止」按鈕可中止請求。 |
| 已產生 | 顯示當日策略重點、產生時間（若命中快取標示「已快取」）、次按鈕「重新產生」、「建議依據」與「前往深入討論 →」（切換至 `#ai`）。 |
| 錯誤／達額度上限 | 卡片內以冰灰 `Alert` 說明原因（超額時顯示重置時間），提供重試，不影響同頁天氣、魚獲與裝備卡。 |

### 「建議依據」彈窗（共用 `WorkspaceDialog`）

- 點擊首頁卡片右上「建議依據」開啟彈窗，取代原本靜態說明。
- 尚未產生當日建議時，顯示簡短資料來源說明（天氣預報＋個人魚獲，僅讀本人資料）。
- 已有當日建議時，列出該次 `trace` 中的工具步驟：查詢的天氣日期與地點、檢索到的魚獲筆數，以及可點擊的參考魚獲清單（點擊後直接開啟既有 [04-a 魚獲詳情彈窗](../04-a-catch-logs-card.md)）。若為 0 筆魚獲，明確註明「本次僅依天氣預報與魚種習性推論」。

## `#ai` 戰術對話工作區

- **標題列**：左側顯示標題與私人膠囊，右側顯示「當日剩餘額度」膠囊與「清除對話」次按鈕（點擊後開啟確認彈窗，避免誤清空）。
- **訊息區（單一視窗）**：
  - 向上捲動接近頂端時提供「載入更早紀錄」或自動載入分頁。
  - 零訊息空狀態顯示 3 個一鍵快捷提問膠囊（如依目前地點規劃出釣時段、整理近期魚獲釣法規律、氣壓與風向應對策略），點擊即送出。
  - **可折疊工具軌跡（Tool Trace）**：每則有呼叫工具的助理回覆上方顯示軌跡區塊。串流中自動展開呈現即時步驟；完成後自動收合為單行摘要（如「已查證 2 項資料」），點擊可展開並連往引用的魚獲詳情。
- **底部輸入列**：
  - 顯示目前帶入的地點／日期脈絡提示（同步全域天氣選擇，缺地點時仍可純聊釣魚策略）。
  - 提供「附上個人紀錄」入口，可從已登記魚獲（未來含裝備）挑選最多 3 筆附加於本則提問；UI 於輸入列與訊息泡泡顯示縮圖小卡，送出至後端只攜帶紀錄 ID，預設僅傳純文字摘要給模型。
  - 多行 `Textarea`（1–1,000 字，桌面 `Enter` 送出、`Shift+Enter` 換行，中文輸入法組字期間 `isComposing` 不誤送）；串流期間送出鈕改為「停止生成」，並鎖定重複送出。
  - `< 960px` 底部留出導覽列與 `safe-area-inset-bottom` 空間，確保手機鍵盤開啟時仍可閱讀與操作。
- **視覺、雙語與無障礙**：
  - 所有狀態文字、工具步驟 `i18n_key`、快捷提問與錯誤訊息均完整支援繁中／英文切換；已產生的歷史回覆保留生成當下語言。
  - 320px–1920px 無整頁水平溢出；使用者啟用減少動態（`prefers-reduced-motion`）時停用串流光標閃爍與折疊動畫。
  - 登出或換帳號時立即中止進行中的 SSE `AbortController`，清空記憶體狀態與暫存輸入。

## 實作位置

| 位置 | 職責 |
| --- | --- |
| `backend/app/aiagent/router.py` | 定義 `/api/v1/ai/*` 路由、入口額度依賴檢查、SSE 串流回應格式化。 |
| `backend/app/aiagent/schemas.py` | 定義對外請求／回應 Pydantic 模型與 SSE payload 型別。 |
| `backend/app/main.py` | 掛載 AI 路由（確認 CORS 與現有中介層相容 SSE）。 |
| `frontend/src/ai/api/aiApi.ts` | `fetch` + `ReadableStream` SSE 解析器、快取讀取、分頁讀取與清除對話 API。 |
| `frontend/src/ai/hooks/` | `useDailyBrief`、`useAiChat`（管理串流狀態、`AbortController`、分頁與帳號切換清理）。 |
| `frontend/src/ai/components/` | `DailyBriefCard`、`DailyBriefBasisContent`、`AiChatWorkspace`、`ToolTraceDisclosure`。 |
| `frontend/src/dashboard/pages/DashboardPage.tsx` | 替換首頁 AI 預覽卡、「建議依據」彈窗與 `#ai` 預覽工作區，傳入共用地點／日期與魚獲變動訊號。 |

## 完成檢查

- 前端所有 AI 請求均使用 `Authorization: Bearer`，URL 不含 JWT；取消串流時後端同步停止執行。
- 開啟或重新整理首頁時只查快取、不呼叫模型；點擊「產生當日建議」即時串流並寫入快取，新增／編輯／刪除魚獲後快取自動失效。
- 點「建議依據」與對話中的 Tool Trace，皆可核對實際查證步驟並開啟對應魚獲詳情。
- 對話輸入支援中文輸入法防誤送、1,000 字驗證、停止生成、向上分頁與確認清除。
- 觸發 `429` 額度上限、上游逾時或斷網時，頁面顯示清楚提示與重置／重試指引，不影響天氣、魚獲與地圖操作。
- 320、390、700、960、1200、1440、1920px 與繁中／英文下無水平溢出，配色符合 v4 純黑極簡規範且支援減少動態。

## 待確認

- 助理回覆的 Markdown 渲染範圍（建議採安全受限子集：粗體、條列、標題，禁止原生 HTML 注入）與選用套件。
- 從首頁「前往深入討論 →」跳至 `#ai` 時，是否僅切換頁籤，或自動將該次當日建議帶入對話背景／預填追問。
