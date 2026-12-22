# LLM Client Adapter

封裝與外部大型語言模型（LLM）供應商的單次請求、串流回應與例外轉譯，讓代理迴圈與業務邏輯不依賴特定供應商 SDK。
規劃基準：2026-12-10；實作更新：2026-12-14。整體邊界見 [AI 策略代理總覽](08-agent-architecture.md)；本模組已實作於後端並通過離線單元測試，尚未對真實 Gemini API 進行實測或部署。

## 目標與狀態

- 已實作：中性的 `LLMClient` 協定（protocol）、標準化請求與串流事件契約、統一例外類別，以及基於官方 `google-genai` Python SDK 的 `GeminiLLMClient`（含環境變數設定與離線單元測試）。
- 本模組只負責「送出一次模型請求並回傳標準化串流事件」，不決定迴圈步數、不執行任何釣魚業務工具、不直接存取資料庫。
- 透過相同介面保留日後切換 OpenAI／Anthropic 或於單元測試注入假客戶端（mock）的彈性。

## 統一輸入與輸出契約

### 輸入（`LLMRequest`）

| 欄位 | 型別與說明 |
| --- | --- |
| `system_prompt` | 字串。本次請求的系統指令與程序規則。 |
| `messages` | 標準化訊息列表，支援四種角色：`user`、`assistant`、`tool_call`、`tool_result`。 |
| `tools` | 中性的工具定義清單（名稱、說明、JSON Schema）；傳入空清單表示本輪禁止呼叫工具。 |
| `model` | 選填字串。省略時採用環境設定的預設模型。 |
| `reasoning_effort` | 選填列舉（`none`、`low`、`medium`），控制思考預算以平衡延遲與品質。 |
| `temperature` | 選填浮點數（0.0–1.0），未指定時使用模組預設值。 |
| `max_output_tokens` | 正整數上限，防止單次回覆過長或失控消耗額度。 |

### 串流事件輸出（`LLMStreamEvent`）

`LLMClient.stream_turn(request)` 回傳非同步事件迭代器，只產生以下三種與供應商無關的事件：

| 事件 | 攜帶資料與規則 |
| --- | --- |
| `TextDeltaEvent` | `text`：增量文字片段，供上層即時轉發給 SSE。 |
| `ToolCallEvent` | `call_id`、`name`、`arguments`（已驗證的 `dict`）。若供應商分段送出工具參數，由本層完整組裝並解析 JSON 後才發出一次事件，不將半截 JSON 暴露給上層。 |
| `TurnCompletedEvent` | `finish_reason`（`stop`、`tool_calls`、`max_tokens`、`safety`）與 `usage`（`input_tokens`、`output_tokens`）。每次正常結束的請求必定以此事件結尾。 |

- 若供應商未回傳 `call_id`（例如部分 Gemini 回應），本層為每個工具呼叫補上該輪唯一的合成 ID，確保後續 `tool_result` 可正確配對。

## 首發供應商設定（Gemini API）

- **SDK 與驗證**：使用官方 `google-genai` 套件，金鑰僅由後端環境變數 `GEMINI_API_KEY` 載入。缺少金鑰時，AI 端點回傳明確的服務未設定錯誤，不阻礙既有天氣與魚獲功能啟動。
- **模型設定**：由 `GEMINI_MODEL` 環境變數指定預設模型（建議選用低延遲、支援函式呼叫的 Flash 系列），不將模型名稱寫死在程式碼。
- **思考與輸出預算**：首頁當日建議與一般對話可透過設定區分預設 `reasoning_effort` 與 `max_output_tokens`。若所選模型不支援思考預算參數，本層記錄警告並略過該參數，不拋出錯誤。
- **多語與輸出穩定性**：由系統提示詞控制回覆語言（繁體中文或英文），本層不額外改寫模型輸出文字。
- **隱私方案**：開發環境可使用免費層測試；正式環境應使用付費層或訂閱抵用金對應的金鑰，避免真實私人魚獲摘要被供應商用於模型訓練。

## 逾時、重試與例外轉譯

所有供應商 SDK 例外與連線錯誤必須在本層轉譯為統一內部例外，避免上層綁定 SDK 型別：

| 內部例外 | 觸發情境 | 是否重試 |
| --- | --- | --- |
| `LLMAuthError` | API 金鑰缺少、無效或權限不足。 | 不重試 |
| `LLMRateLimitError` | 上游回傳 `429` 或配額耗盡；保留上游提供的 `retry_after_seconds`（若有）。 | 不重試 |
| `LLMTimeoutError` | 單次模型請求超過逾時上限（預設 30 秒，可設定）。 | 僅於尚未輸出任何事件前重試 1 次 |
| `LLMUpstreamError` | 上游 `5xx` 或暫時性網路中斷。 | 僅於尚未輸出任何事件前重試 1 次 |
| `LLMContentBlockedError` | 回應遭供應商安全政策攔截且無可用內容。 | 不重試 |
| `LLMInvalidToolCallError` | 模型產出無法解析的 JSON 工具參數或缺少工具名稱。 | 不重試（交由上層降級） |

- **串流中斷不重試原則**：一旦已向下游發出任何 `TextDeltaEvent` 或 `ToolCallEvent`，遇到連線中斷一律直接拋出例外，避免重複輸出半段文字。
- **敏感資訊保護**：例外訊息與日誌不得包含 `GEMINI_API_KEY`、授權標頭或完整使用者輸入內容。

## 實作位置

| 位置 | 職責 |
| --- | --- |
| `backend/app/aiagent/llm/protocol.py` | 定義 `LLMClient` 協定介面。 |
| `backend/app/aiagent/llm/schemas.py` | 定義 `LLMRequest`、標準化訊息、工具宣告與 `LLMStreamEvent` 型別。 |
| `backend/app/aiagent/llm/errors.py` | 定義統一內部例外類別。 |
| `backend/app/aiagent/llm/gemini_client.py` | `google-genai` 串接、事件轉換、參數映射、逾時與重試。 |
| `backend/app/core/config.py` | 新增 `GEMINI_API_KEY`、`GEMINI_MODEL`、`AI_LLM_TIMEOUT_SECONDS` 等環境變數設定。 |

## 完成檢查

- 使用可替換假客戶端驗證 `LLMRequest` 到 `LLMStreamEvent` 的所有角色轉換，包含純文字串流與多筆工具呼叫。
- Gemini 回應未帶 `call_id` 時，本層仍產生唯一配對 ID 且不重複。
- 尚未輸出事件前遇到 `5xx` 會重試 1 次；已輸出文字後中斷或遇到 `429` 不重試。
- 逾時、金鑰錯誤、安全攔截與非法工具 JSON 皆轉譯為對應內部例外，且錯誤訊息不洩漏金鑰。
- 缺少 `GEMINI_API_KEY` 時，後端既有 `/health`、登入、天氣與魚獲路由仍可正常啟動與運作。

## 待確認

- 上線時預設採用的確切 Gemini 模型代號（依 Google AI Studio 當時可用型號、延遲與額度決定）。
- `chat` 與 `daily_brief` 兩模式各自的預設 `max_output_tokens` 與 `reasoning_effort` 建議值（實測首字延遲後調整）。
