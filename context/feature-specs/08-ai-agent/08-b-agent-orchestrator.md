# Agent Loop 與推論協調器

定義代理推論迴圈（Agent Orchestrator），協調記憶組裝、LLM 呼叫與工具執行，並管理步數上限、逾時降級與執行軌跡收集。
規劃基準：2026-12-10；實作更新：2026-12-17。整體邊界見 [AI 策略代理總覽](08-agent-architecture.md)；模型層見 [08-a](08-a-llm-client.md)，工具執行見 [08-c](08-c-tools.md)，記憶與快取見 [08-d](08-d-memory.md)。本模組已實作並通過離線單元測試，尚未與 HTTP 路由或真實 Gemini API 端對端實測。

## 目標與狀態

- 已實作：單一代理推論協調器（`AgentOrchestrator`）、五種標準串流事件（`AgentEvent`）、FastAPI 依賴組裝層（`dependencies.py`）與離線多輪單元測試，同時支援 `#ai` 戰術對話（`chat`）與首頁當日建議（`daily_brief`）。
- 迴圈不直接解析 HTTP 請求，也不包含供應商 SDK 細節；所有外部輸出透過標準內部事件流交給路由層轉為 SSE。

## 模組架構與執行流程

`AgentOrchestrator` 是整個 `aiagent/` 的唯一總指揮：對上透過 `events.py` 向 `router.py` 輸出五種標準串流事件，對下統一協調 `08-d`（記憶與額度）、`08-a`（LLM 單次串流）與 `08-c`（工具菜單與並行執行）。所有真實服務由 `dependencies.py` 於請求組裝階段一次注入。

```mermaid
flowchart TB
  subgraph Router["上層入口（08-e）"]
    RT["router.py\n(POST /chat/stream · POST /daily-brief/stream)"]
  end

  subgraph Wiring["組裝層"]
    DEP["dependencies.py\n組裝 LLMClient · 6 個真實工具 · Memory · Quota"]
  end

  subgraph Orch["08-b 推論協調器（orchestrator.py · events.py）"]
    ENTRY["run_chat / run_daily_brief\n(入口分流 · 查快取 · 成功後持久化)"]
    LOOP["_run_loop (step 1..max_steps)\n(總逾時 60s · 工具去重 · 達上限改 tools=[] 收斂)"]
    EVT["events.py (AgentEvent)\ntool_started · tool_finished · text_delta · done · error"]
  end

  subgraph Lower["底層模組（08-a · 08-c · 08-d）"]
    MEM["08-d AiMemoryService\n(WorkingMemory · 附件預載 · 快取與指紋)"]
    QUOTA["08-d AiQuotaGuard\n(未命中快取才扣額度 · 回寫 Token)"]
    LLM["08-a LLMClient\n(stream_turn 單輪串流)"]
    TOOLS["08-c ToolRegistry + ToolExecutor\n(匯出菜單 · asyncio.gather 並行執行)"]
  end

  DEP -.->|"FastAPI Depends 組裝"| ENTRY
  RT -->|"payload + ToolContext"| ENTRY
  ENTRY --> LOOP
  LOOP --> EVT
  EVT -->|"SSE 串流"| RT

  ENTRY <-->|"組記憶 / 判快取 / 存紀錄"| MEM
  ENTRY <-->|"驗額度 / 寫 Token"| QUOTA
  LOOP <-->|"LLMRequest / LLMStreamEvent"| LLM
  LOOP <-->|"declarations() / execute()"| TOOLS
```

## 執行模式與流程

### 模式對照

| 模式 | 觸發入口 | 快取與持久化行為 |
| --- | --- | --- |
| `chat` | `#ai` 戰術工作區送出訊息 | 讀取單一對話視窗上下文，即時串流進度與文字，成功完成後將使用者訊息、助理回覆與精簡工具軌跡寫入 `ai_messages`。 |
| `daily_brief` | `#home` 點擊「產生當日建議」或「重新產生」 | 依帳號、地點、日期與魚獲指紋檢查 `ai_daily_brief_cache`；命中且非強制重算時直接回傳快取，未命中時執行代理迴圈並寫入快取。 |

### 推論迴圈步驟

1. 接收請求參數與已驗證的 `ToolContext`（含 `user_id`、`locale`、目前選定地點與日期）。
2. 向 Memory 層取得本次請求的系統提示詞（程序記憶）與裁剪後的對話上下文（工作記憶）。
3. 進入推論迴圈（`step = 1` 至 `max_steps`）：
   - 呼叫 `LLMClient.stream_turn(...)`。
   - 收到 `TextDeltaEvent` 時，立即向外發出文字增量事件（僅在確認本輪不會轉向工具呼叫，或於串流時如實呈現文字）。
   - 收到一或多筆 `ToolCallEvent` 時，向外部發出 `tool_started` 事件，交由 `ToolExecutor` 執行工具；同一輪內的多個工具呼叫以 `asyncio.gather` 並行執行。
   - 每個工具完成後，記錄執行軌跡（工具名稱、查詢摘要、狀態、筆數／來源 ID）並發出 `tool_finished` 事件，將結果（Observation）附回本輪工作記憶，進入下一步。
   - 若該步結束原因為 `stop`（未要求呼叫工具），結束迴圈。
4. 迴圈成功完成後，加總所有步驟的 `input_tokens`、`output_tokens` 與總耗時，持久化記憶／快取與當日用量，最後發出 `done` 事件。

## 步數上限、防呆與降級規則

- **最大步數（`max_steps`）**：預設 `4` 步（可由環境變數設定）。
- **達步數上限時的收斂**：若走到第 `max_steps` 步時模型仍發出工具呼叫，不再執行新工具；改以 `tools=[]`（停用工具）執行最後一次收斂呼叫，指示模型根據目前已取得的 Observation 直接整理策略，並註明未能進一步查詢的項目。
- **總耗時上限**：單次代理請求總逾時預設 `60` 秒。逾時時取消未完成的模型或工具呼叫，發出逾時錯誤事件並結束串流。
- **重複呼叫防呆**：同一次請求內，若模型以完全相同的工具名稱與參數再次呼叫已執行過的工具，不重打底層服務，直接回傳前一次的 Observation 並附註「已查詢過相同條件，請直接整合結果作答」。
- **工具失敗降級**：單一工具失敗時，由工具層回傳結構化失敗 Observation，迴圈不中斷；模型依其餘可用資料回覆並誠實告知缺口（例如天氣暫時無法查詢）。
- **模型異常處理**：收到 `LLMRateLimitError`、`LLMTimeoutError`、`LLMUpstreamError` 或 `LLMContentBlockedError` 時，立即發出對應的標準錯誤事件終止流程。`LLMInvalidToolCallError` 可於尚有步數時退回一次格式修正提示；仍失敗則降級回報錯誤。
- **用戶端中斷取消**：當前端中止請求或斷線時，立即取消進行中的非同步任務。未完成的半截回覆**不得**寫入 `ai_messages` 或 `ai_daily_brief_cache`，避免污染後續上下文。

## 執行軌跡（Tool Trace）與可觀測性

- **對外軌跡摘要**：協調器在迴圈中收集每一步工具的精簡摘要（`tool`、`status`、`summary_key`、參考魚獲 ID 列表、天氣日期等），只保留可安全呈現給使用者的資訊，**不包含**原始 SQL 參數、內部錯誤堆疊或完整原始 JSON。對外格式定義於 [08-e](08-e-api-and-ui.md)。
- **後端結構化日誌**：每次執行完成或失敗時，記錄 `request_id`、`mode`、`steps`、呼叫的工具名稱清單、各步與總耗時、`input_tokens`、`output_tokens` 與結束狀態（`completed`、`degraded`、`failed`、`cancelled`），不記錄使用者原始提問全文或魚獲私密備註。
- **用量結算**：僅在實際向 LLM 發起至少一次請求時，將該次計入帳號每日使用量（命中 `ai_daily_brief_cache` 不扣每日次數）。

## 實作位置

| 位置 | 職責 |
| --- | --- |
| `backend/app/aiagent/orchestrator/orchestrator.py` | `chat` 與 `daily_brief` 的代理迴圈、收斂、去重與降級控制。 |
| `backend/app/aiagent/orchestrator/events.py` | 協調器對路由層發出的內部事件型別（`tool_started`、`tool_finished`、`text_delta`、`done`、`error`）。 |
| `backend/app/aiagent/orchestrator/dependencies.py` | 組裝 `LLMClient`、`ToolExecutor`、`AiMemoryService`、`AiQuotaGuard` 與協調器依賴。 |

## 完成檢查

- 單輪純文字回覆、單工具呼叫、同輪多工具並行呼叫與多步工具鏈皆能正常收斂並回傳完整文字。
- 超過 `max_steps` 時會觸發 `tools=[]` 的最後收斂呼叫，不會無限迴圈。
- 同一請求內重複呼叫相同工具與參數時會命中請求內去重，不重複呼叫底層服務。
- 單一工具回傳錯誤時，代理仍能根據其他工具結果完成降級建議並標示缺口。
- 用戶端中途取消連線時，後端取消進行中任務且不把未完成內容寫入對話紀錄或快取。
- 命中當日建議快取時，不呼叫 `LLMClient`，也不扣除使用者每日額度。

## 待確認

- `daily_brief` 觸發降級時目前已採「不寫入長效快取，讓使用者可立即重試」策略；上線後可依實測觀察是否需補短效快取。
