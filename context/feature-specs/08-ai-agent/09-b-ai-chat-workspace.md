# AI 策略聊天室（`#ai` 單一對話、工具軌跡與浮空卡片附件）

讓使用者在 `#ai` 獨立工作區內，透過每帳號專屬的單一對話視窗與 AI 代理進行多輪釣魚策略討論，即時檢視工具查證軌跡，並可透過浮空五卡式選擇器附加個人魚獲（未來含裝備）紀錄作為純文字提問脈絡。
規劃基準：2026-12-21。整體代理架構見 [08 總覽](08-agent-architecture.md)，推論迴圈見 [08-b](08-b-agent-orchestrator.md)，唯讀工具見 [08-c](08-c-tools.md)，記憶與額度見 [08-d](08-d-memory.md)，典型情境見 [08-f 使用情境](08-f-use-cases.md)。互動預演已建於 [v4 策略室預覽](../../ui-exploration/v4/index.html#ai)。

## 目標與狀態

- **後端與前端均已實作並通過離線建置與單元測試**：`/api/v1/ai/messages`、`/api/v1/ai/chat/stream`、附件驗權預載與遠端 Supabase 連通已完成；前端 `AiChatWorkspace`、`RichChatMessage`（行級標記天氣三格＋魚種擬餌卡片＋自然對話混排）、`ToolTraceDisclosure`、`AttachmentCardDeck`、`useAiChat` 與 `DashboardPage` 串接亦已完成。
- **後續版本項目**：裝備資料表建立後擴充 `attached_gear_ids` 附件分頁、圖片多模態辨識與多對話室管理列為後續版本。

## 使用流程

1. 使用者切至 `#ai` 工作區時，前端呼叫 `GET /api/v1/ai/messages` 載入最近一頁對話歷史與當日剩餘額度；向上捲動可依 `before_id` 載入更早紀錄。
2. 若對話為空或未展開附件卡片，輸入區上方顯示快捷提問膠囊，點擊即可直接送出。
3. 使用者可點擊輸入列左側的 `+` 按鈕，在原本聊天訊息區域上方浮空展開「五卡式紀錄附件選擇器」（此時自動隱藏並讓出快捷提問列空間），透過粗體左右箭頭、點擊側卡、鍵盤方向鍵或手指滑動挑選最多 3 張個人紀錄卡附加於本則提問。
4. 送出提問後，後端驗證附件擁有權並以純文字摘要併入本輪提問，進入代理多輪工具迴圈，透過 SSE 即時推送工具開始、工具完成、逐字回覆與結束事件。
5. 串流中對話泡泡上方自動展開工具執行軌跡；回答完成後自動收合為單行摘要，點擊可展開並跳轉對應 [04-a 魚獲詳情彈窗](../04-a-catch-logs-card.md)。串流期間點擊「停止」會立即中止且不將未完成半截內容寫入記憶。
6. 使用者需要開新話題時，點右上「清除對話」經確認後呼叫 `DELETE /api/v1/ai/messages` 清空單一視窗紀錄，且不重置當日額度。

---

## 後端規格

### API 端點與權限契約

所有端點掛載於 `/api/v1/ai`，強制通過 `CurrentUserDependency` 驗證；請求模型採 `extra="forbid"`，擁有者一律由後端注入 `ToolContext.user_id`。

| 端點 | 方法與回應 | 職責與驗證規則 |
| --- | --- | --- |
| `/api/v1/ai/messages` | `GET`（JSON） | 查詢參數：`limit`（預設 `20`，範圍 `1–50`）、`before_id`（選填 UUID 向上游標）。回傳 `{ items, has_more, quota }`；`items` 依時間由舊到新排序且**不暴露 `user_id`**，將 `trace_summary` 對外映射為 `trace`。 |
| `/api/v1/ai/chat/stream` | `POST`（SSE） | 請求 `{ message, locale, selected_location?, selected_date?, attached_catch_log_ids? }`。`message` 去除首尾空白後須為 `1–1,000` 字元；`attached_catch_log_ids` 最多 `3` 筆 UUID；座標須為有限合法經緯度。 |
| `/api/v1/ai/messages` | `DELETE`（`204`） | 清空該登入帳號的 `ai_messages` 全部紀錄，回傳空本文 `204`；**不影響** `ai_usage_daily` 額度統計、快取與私人魚獲。 |

### 前導攔截與 SSE 事件契約

- **金鑰與額度前導檢查**：`POST /api/v1/ai/chat/stream` 在建立串流前先檢 `GEMINI_API_KEY`（缺金鑰回 HTTP `503` `{ code: "service_unconfigured", message_key: "ai.error.service_unconfigured" }`），再由 `AiQuotaGuard.check_and_reserve()` 檢查 RPM（`60 次/分`）與原子 RPD（`100 次/日`），超額直接回 HTTP `429` JSON（含 `code`、`message_key`、`retry_after_seconds`、`quota`）與 `Retry-After` 標頭。
- **SSE 回應標頭**：`Content-Type: text/event-stream`、`Cache-Control: no-cache`、`X-Accel-Buffering: no`。
- **五種標準 SSE 事件（單行 JSON `data:`）**：
  - `tool_started`：`{ step, tool_name, i18n_key, params_summary }`
  - `tool_finished`：`{ step, tool_name, status, i18n_key, display_data, referenced_catch_log_ids }`（由後端將 `ToolUiTrace` 攤平輸出，不含原始大 JSON 或例外堆疊）
  - `text_delta`：`{ text }`
  - `done`：`{ message_id, cached: false, trace, quota }`
  - `error`：`{ code, message_key, retry_after_seconds? }`
- **連線中斷與失敗不污染記憶**：若串流中途模型逾時、發生錯誤或偵測 `request.is_disconnected()`，後端立即回收生成器（`aclose()`）並結束迴圈，**不寫入** `ai_messages`；僅整輪正常收尾時才透過 `save_chat_turn()` 寫入一組 `user` 與 `assistant` 紀錄並累加 Token 用量。

### 記憶視窗、多輪工具與附件驗權規則

- **上下文視窗裁剪（Memory 層）**：`AiMemoryService.build_chat_memory()` 載入 `prompts/common.txt`＋`prompts/chat.txt` 與當前台北時間／選定地點脈絡，並自 `ai_messages` 取最近 **10 則**、依中英文加權估算不超過 **4,000 tokens** 由舊往新裁剪；僅帶入純文字對話，不重放舊輪工具原始 JSON。
- **附件擁有權驗證與純文字預載**：對 `attached_catch_log_ids`（去重後上限 3 筆）逐一呼叫 `CatchLogService.get_for_user(ctx.user_id, log_id)` 驗權；非本人或查無之 ID 靜默略過。通過驗權者轉成純文字摘要（魚種、日期時間、釣法、體長體重、座標、截斷至 200 字的備註），**絕不將圖片連結、Storage 路徑或 `user_id` 送入模型**。
- **多輪迴圈與無資料引導**：共用 `AgentOrchestrator._run_loop()`（`max_steps=4`、總逾時 `60s`、請求內相同工具與參數去重、並行執行同輪工具、達步數上限以 `tools=[]` 強制收斂）；`reasoning_effort="low"`、`max_output_tokens=1200`。當帳號尚無魚獲紀錄時，依 [08-f](08-f-use-cases.md) 與 `prompts/chat.txt` 規則，先以氣象條件給基礎建議並主動追問使用者的慣用釣法與目標魚種。

### 後端實作位置

| 位置 | 狀態 | 職責 |
| --- | --- | --- |
| `backend/app/aiagent/router.py` | 已實作 | 定義 `GET/DELETE /messages`、`POST /chat/stream`、503／429 攔截與 SSE 串流轉發。 |
| `backend/app/aiagent/schemas.py` | 已實作 | `ChatStreamRequest`、`AiMessagesResponse` 與 `serialize_agent_event_to_sse()`。 |
| `backend/app/aiagent/orchestrator/orchestrator.py` | 已實作 | `run_chat()` 與多輪工具迴圈、去重、收斂與中斷保護。 |
| `backend/app/aiagent/tools/` | 已實作 | 註冊 6 項唯讀工具（天氣、地名、個人魚獲搜尋／附近／詳情、官方魚種）與 `ToolExecutor`。 |
| `backend/app/aiagent/memory/` | 已實作 | 四層記憶組裝、視窗裁剪、附件驗權預載與 `SupabaseAiRepository`。 |
| `backend/tests/aiagent/test_api_router.py` | 已實作並通過 | 涵蓋 JWT 401、422 邊界、503／429、SSE 串流、附件跨帳號隔離、分頁與清空測試。 |

---

## 前端規格

### 工作區版面結構

- **頂部標題列**：左側為工作區標題與「僅自己可見」私人膠囊；右側顯示「今日剩餘額度（`remaining / limit`）」膠囊，有歷史訊息時顯示「清除對話」次按鈕（點擊開啟確認彈窗，避免誤清空）。
- **訊息舞台（`.chat-stage`）**：
  - 單一對話視窗承載全部歷史訊息與進行中回覆；接近頂端時提供「載入更早紀錄」按鈕（依 `has_more` 與最舊訊息 `id` 向上分頁）。
  - 空狀態顯示歡迎引導訊息；已送出的使用者泡泡若含附件，於文字上方顯示精簡縮圖迷你卡。
  - **此舞台同時作為浮空附件卡匣的疊加容器**（見下節）。
- **快捷提問列（`.ai-prompt-strip`）**：顯示兩項高頻快捷提問膠囊（「今天適合釣魚嗎？」、「今天都釣不到魚，該怎麼辦？」），點擊即送出。**與附件卡片選擇器採互斥顯示（「有我沒他」）**：展開卡片選擇器時立即隱藏快捷提問列並釋放其垂直空間；收合卡片後恢復顯示。
- **底部輸入列（`.composer`）**：
  - 左側：`+` 附加紀錄按鈕（開啟／收合浮空五卡選擇器；已附卡片時右上顯示數量徽章，上限 `3`）。
  - 中間：同步全域選定地點／日期脈絡提示與多行 `Textarea`（`1–1,000` 字；桌面 `Enter` 送出、`Shift+Enter` 換行，中文輸入法組字期間 `isComposing` 禁止誤送）。
  - 右側：一般狀態為實心綠送出按鈕；串流期間切換為「停止」按鈕並鎖定重複送出與輸入。
  - 若已選取附件，於輸入列正上方顯示可單獨移除（`×`）的縮圖迷你卡列，並註明「僅傳純文字摘要給 AI」。

### 結構化聊天回覆元件（`RichChatMessage` 與行級標記協議）

為避免助理回覆只顯示冗長純文字或裸露 Markdown 條列，後端 `prompts/chat.txt` 與前端 `chatBlocksParser.ts` 約定輕量行級標記協議（不引入額外 JSON Schema 套件、不破壞 SSE 首字串流與 `ai_messages` 純文字相容性）：

- **三種可混排區塊**：
  1. **天氣三指標條（`[WEATHER|temp=...|tempNote=...|rain=...|rainNote=...|wind=...|windNote=...]`）**：僅在查過天氣且需呈現氣象重點時輸出 1 行，於氣泡內渲染「氣溫／降雨／風速」三格元件，避免內文重複條列天氣數據。
  2. **推薦魚種與擬餌卡（`[REC|species=...|window=...|lures=...|tip=...]`）**：輸出 1 至 2 筆並排卡片（手機自動單欄堆疊），展示目標魚種、主力時段膠囊、擬餌／釣組標籤與一句操餌提示。
  3. **自然對話段落（`prose`）**：純追問或閒聊不輸出任何標記；前端順手清理裸露 `###` 並將 `**重點**` 安全轉為 `<strong>`（絕不注入原生 HTML）。
- **串流防破圖與優雅降級**：串流進行中若尾行是尚未閉合的 `[WEATHER...` 或 `[REC...` 前綴，解析器暫時隱藏直到收到 `]` 後完整呈現卡片；舊對話紀錄或無標記回覆自動降級為純文字對話。

### 可折疊工具執行軌跡（`ToolTraceDisclosure`）

- 凡本輪有呼叫工具的助理回覆，均於文字上方渲染可折疊軌跡元件：
  - **串流進行中**：預設展開，逐條顯示 `tool_started`（青色脈動點＋多語系步驟文案）並於收到 `tool_finished` 後更新為完成綠點／空結果灰點／錯誤冰灰點與統計數據。
  - **串流完成後**：自動收合為單行摘要（如「已查證 3 項資料」），點擊可隨時重新展開；若步驟含 `referenced_catch_log_ids`，呈現可點擊魚獲膠囊，點擊直接開啟 [04-a 魚獲詳情彈窗](../04-a-catch-logs-card.md)。

### 浮空五卡式紀錄附件選擇器（`AttachmentCardDeck`）

採減法介面設計，直接以最上層透明浮空圖層疊加於聊天訊息舞台（`.chat-stage`）之上：

| 設計面向 | 規格要求 |
| --- | --- |
| 浮空圖層與無雙層背景 | **不新增實色外框容器、不把輸入列往下擠、不使用卡片兩側深色矩形遮罩框**。整個選擇器背景透明，直接浮在聊天區上層；展開時僅將底層訊息區柔化淡暗（低透明度＋輕微模糊），點空白處、`×` 或按 `Esc` 立即收合。 |
| 進場與原地滑動防閃爍 | 僅於點擊 `+` 展開瞬間播放一次由下往上的輕彈滑入動畫；展開後左右切換卡片、點擊側卡或附加／取消皆為**原地更新位置與偏移量**，嚴禁重掛載整塊選擇器造成閃爍。 |
| 分頁與計數 | 頂部浮空列左側提供極簡無框分頁（第一版「魚獲卡」，未來擴充「裝備卡」；啟用項以翡翠綠文字＋底線標示）；右側顯示 `已選數 / 3` 與無框 `×` 關閉鈕。 |
| 五卡直立輪播與遊戲風格箭頭 | 卡片為 `3:4` 滿版圖片搭配圓角實體外框；一次顯示 5 張（`offset = -2, -1, 0, +1, +2`），中央（`0`）高亮放大為目前焦點，左右內外側（`±1`、`±2`）逐層縮小、微傾並漸層黯淡。左右切換使用**純粗體幾何箭頭圖樣**（無圓形按鈕邊框與底色），支援點擊箭頭、點擊側卡移至中央、鍵盤 `←`/`→` 與手機水平滑動。 |
| 下緣漸層資訊揭露 | 桌機滑鼠懸停（限定 `@media (hover: hover) and (pointer: fine)` 避免手機觸控黏滯 hover）或手機觸摸卡片時，卡片下緣由下往上浮出深色漸層遮罩；**魚獲卡僅顯示日期、魚種、體長三項**（裝備卡顯示釣法、名稱、竿規），保持畫面純淨。 |
| 附加操作 | 點擊中央對焦卡或卡片正下方浮空「＋ 附加中央卡片／取消附加」按鈕即可切換附加狀態（已附卡片以青色邊框＋右上勾選徽章標示，上限 3 張）。 |

### 傳輸安全、無障礙與跨裝置規範

- **串流與中斷**：使用 `fetch`＋`Authorization: Bearer` 標頭與 `ReadableStream` 逐行解析 SSE；點「停止」、登出或換帳號時立即呼叫 `AbortController.abort()`，已收到的半截回覆標示「已中止生成（未寫入對話記憶）」，登出時徹底清空前端訊息、草稿與已選附件。
- **響應式與手機鍵盤**：在 `320px–1920px` 寬度下無水平溢位；`< 960px` 預留底部導覽列與 `safe-area-inset-bottom` 空間，確保手機虛擬鍵盤開啟與浮空五卡選擇器展開時皆可正常操作。
- **雙語與減少動態**：所有標題、工具步驟 `i18n_key`、快捷提問、附件標籤與錯誤提示完整支援繁中／英文切換（已生成的歷史回覆保留原本語言）；系統啟用 `prefers-reduced-motion` 時停用滑入動畫、游標閃爍與折疊動畫。

### 前端實作位置

| 位置 | 狀態 | 職責 |
| --- | --- | --- |
| `frontend/src/ai/api/aiApi.ts` | 已實作 | 封裝 `GET/DELETE /messages` 與 `POST /chat/stream`（`fetch`＋SSE 解析與錯誤型別化）。 |
| `frontend/src/ai/hooks/useAiChat.ts` | 已實作 | 管理訊息清單、向上分頁、串流狀態、`AbortController`、附件 ID 狀態與帳號切換清理。 |
| `frontend/src/ai/lib/chatBlocksParser.ts` | 已實作 | 逐行解析 `[WEATHER|...]`、`[REC|...]` 與自然對話段落，支援串流隱藏未閉合標記與安全粗體片段拆分。 |
| `frontend/src/ai/components/RichChatMessage.tsx` | 已實作 | 渲染天氣三指標條、1–2 張魚種擬餌卡片與自然對話段落。 |
| `frontend/src/ai/components/AiChatWorkspace.tsx` | 已實作 | `#ai` 標題列、訊息舞台、兩項快捷提問列（與卡片選擇器互斥）與底部輸入列。 |
| `frontend/src/ai/components/ToolTraceDisclosure.tsx` | 已實作 | 可折疊工具執行軌跡與可點擊魚獲參考連結。 |
| `frontend/src/ai/components/AttachmentCardDeck.tsx` | 已實作 | 無背景浮空五卡直立選擇器、粗體遊戲箭頭、下緣漸層資訊揭露與原地滑動控制。 |
| `frontend/src/dashboard/pages/DashboardPage.tsx` | 已實作 | 掛載 `#ai` 工作區，傳入全域地點／日期、個人魚獲清單與開啟魚獲詳情回呼。 |

---

## 完成檢查

- 所有請求均透過 `Authorization: Bearer` 傳送（URL 不含 JWT）；跨帳號附件 ID 在後端遭靜默過濾且不傳送圖片連結給模型。
- 串流過程中即時顯示工具開始／完成與逐字回覆，結束後工具軌跡自動收合並可點擊開啟對應魚獲詳情；點「停止」立即中止且不污染 `ai_messages`。
- 點 `+` 展開浮空五卡選擇器時，快捷提問列同步隱藏並讓出空間，選擇器無雙層容器底色、無圓框箭頭、左右滑動不閃爍，懸停／觸摸魚獲卡下緣僅顯示日期、魚種與體長。
- 支援中文輸入法防誤送、1–1,000 字驗證、向上分頁載入與確認後清除對話（不重置當日額度）。
- 觸發 `429`、`503` 或串流中途逾時／斷網時顯示可讀錯誤提示與重試指引，不影響其他工作區操作。
- 在 `320、390、700、960、1200、1440、1920px` 與繁中／英文及 `prefers-reduced-motion` 下皆無破版或水平溢位。

## 待確認

- 後續 `common.txt` 與 `chat.txt` 的釣魚領域專業知識與口吻精調（待展示格式驗收後迭代）。
- 從首頁當日建議點「進入 AI 討論 →」切至 `#ai` 時，是否要自動帶入該次當日建議摘要作為追問背景或預填輸入框。
- 裝備資料表上線後，浮空五卡選擇器的「裝備卡」分頁與 `attached_gear_ids` 欄位串接時程。
