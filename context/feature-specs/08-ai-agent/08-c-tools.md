# Tool Registry 與工具執行層

定義 AI 代理如何安全地呼叫既有的天氣、魚獲與魚種服務，包含工具上下文（`ToolContext`）注入、參數驗證、輸出瘦身與錯誤容錯規則。
規劃基準：2026-12-10；實作更新：2026-12-16。整體邊界見 [AI 策略代理總覽](08-agent-architecture.md)；協調迴圈見 [08-b](08-b-agent-orchestrator.md)。本模組已實作於後端並通過離線單元測試，尚未與真實資料庫、上游 API 或代理迴圈整合實測。

## 目標與狀態

- 已實作：`ToolContext`、`ToolRegistry`、`ToolExecutor` 與 6 個唯讀工具（`get_weather_forecast`、`search_location`、`search_my_catch_logs`、`get_nearby_catch_logs`、`get_catch_log_detail`、`list_official_fish_species`）及離線單元測試（依 [08-f 核心使用情境](08-f-use-cases.md) 反推驗證）。
- 既有的 `CachedForecastService`、`WeatherService`、`CatchLogService` 與 `SupabaseFishSpeciesRepository` 即為代理互動的環境（Environment）；工具透過依賴注入直接呼叫這些服務，**不另設內部 HTTP 呼叫或重複實作「環境 API」**。
- 第一版嚴格禁止任何新增、修改或刪除資料庫紀錄的工具。

## 模組架構與資料流

`tools/` 服務兩個不同時間點：問模型前透過 `ToolRegistry.declarations()` 匯出中性 `LLMToolDeclaration` 清單；模型回傳工具名稱與參數後，由 `ToolExecutor.execute()` 統一查表、驗證、限時執行並產出 `ToolOutput(for_llm, for_ui)`。

```mermaid
flowchart TB
  subgraph Upper["上層與模型契約（08-a / 08-b）"]
    OR["orchestrator.py\n(AgentOrchestrator)"]
    DECL["llm/schemas.py\n(LLMToolDeclaration)"]
  end

  subgraph ToolsCore["08-c 工具核心（tools/registry.py · context.py）"]
    REG["ToolRegistry\n(dict: name -> ToolSpec)"]
    EXEC["ToolExecutor\n(查表 · Pydantic 驗證 · 8s 逾時 · 容錯 · 8k 裁切)"]
    CTX["ToolContext (frozen)\n(user_id · locale · now · selected_location)"]
  end

  subgraph ToolImpl["6 個唯讀工具（由 build_default_tool_registry 組裝）"]
    WT["weather_tools.py\nget_weather_forecast · search_location"]
    CT["catch_log_tools.py\nsearch_my_catch_logs · get_nearby_catch_logs · get_catch_log_detail"]
    ST["species_tools.py\nlist_official_fish_species"]
  end

  subgraph Env["既有後端服務（透過 Protocol 注入）"]
    WS["CachedForecastService / WeatherService\n(Open-Meteo + 記憶體快取)"]
    CS["CatchLogService\n(只用唯讀查詢方法)"]
    SR["SupabaseFishSpeciesRepository\n(list_active)"]
  end

  REG -.->|"匯出 list[LLMToolDeclaration]"| DECL
  OR -->|"1. 問模型前取工具菜單"| REG
  OR -->|"2. 收到 ToolCallEvent 後執行"| EXEC
  CTX -->|"後端強制注入"| EXEC

  EXEC -->|"查 ToolSpec"| REG
  EXEC -->|"handler(parsed_args, ctx)"| WT
  EXEC -->|"handler(parsed_args, ctx)"| CT
  EXEC -->|"handler(parsed_args, ctx)"| ST
  EXEC -->|"ToolOutput(for_llm, for_ui)"| OR

  WT --> WS
  CT --> CS
  ST --> SR
```

## 工具上下文（`ToolContext`）與權限隔離

每個工具的參數明確分為「模型可填」與「後端強制注入」兩組：

| 來源 | 內容 | 權限規則 |
| --- | --- | --- |
| 模型輸入（Pydantic Schema） | 查詢條件（如魚種關鍵字、天數、半徑、日期） | 一律設定 `extra="forbid"`，不宣告也不接受任何 `user_id` 或 `owner_id` 欄位。 |
| 後端注入（`ToolContext`） | `user_id`（來自 `CurrentUserDependency`）、`locale`（`zh-TW`／`en`）、`now`（含時區當前時間，用於判斷當日已過與剩餘時段）、`today`（台北日期）、`selected_location`（畫面選定座標與地名，選填）、`selected_date`（畫面選定預報日期，選填） | 由路由層驗證 JWT 後建立並交給 `ToolExecutor`，模型無法讀取或竄改；所有個人資料查詢只認 `ctx.user_id`。 |

## 第一版工具清單

| 工具名稱 | 對應既有服務 | 模型輸入參數 | 輸出瘦身與限制 |
| --- | --- | --- | --- |
| `get_weather_forecast` | `CachedForecastService.get_daily_weather` | `day`（選填，預設 `ctx.selected_date` 或 `ctx.today`，限 [03 天氣規格](../03-weather.md) 的七天範圍）、`latitude`／`longitude`（選填，預設 `ctx.selected_location`） | 回傳 `date`、`timezone`、`summary`（高低溫、最高降雨機率、最大風速與陣風），以及濃縮後的關鍵時段（每 3 小時一筆：溫度、氣壓、降雨機率、風速與風向），並補上「當日氣壓變化趨勢」（上升／持平／下降）。座標皆缺時回傳缺地點提示。 |
| `search_location` | `WeatherService.search_locations` | `query`（必填，2–80 字地名關鍵字，如「日月潭」）、`limit`（預設 `5`，上限 `5`） | 回傳精簡地點候選清單（`name`、`region`、`country`、`latitude`、`longitude`）；查無結果回傳 `status="empty"`，不捏造座標。 |
| `search_my_catch_logs` | `CatchLogService.list_for_user` | `query`（選填，魚種中英文／別名或釣法關鍵字）、`days_back`（選填，1–365，換算 `caught_from`）、`limit`（預設 `10`，上限 `15`） | 每筆僅回傳 `id`、`caught_at`、`species_name`（依 `ctx.locale`）、`fishing_method`、`length_cm`、`weight_g`、`location`（經緯度，無則 `null`）與截斷至 200 字的 `notes`；不回傳 `user_id` 或照片連結。另附 `returned_count` 與 `has_more`。 |
| `get_nearby_catch_logs` | `CatchLogService.list_map_markers` | `latitude`／`longitude`（選填，預設 `ctx.selected_location`）、`radius_km`（預設 `10.0`，範圍 `0.5`–`50.0`）、`limit`（預設 `15`，上限 `20`） | 由座標與半徑換算經緯度包圍盒呼叫 `CatchMapQuery`（支援跨 180° 經線），再以 Haversine 球面距離過濾。回傳範圍內標記筆數、各魚種統計（次數與最近釣獲日），以及最近 N 筆的 `id`、`caught_at`、`species_name` 與概略距離（公里）。 |
| `get_catch_log_detail` | `CatchLogService.get_for_user` | `log_id`（必填，UUID，通常來自 `get_nearby_catch_logs` 回傳的標記 ID） | 回傳單筆本人魚獲的精簡細節（`id`、`caught_at`、`species_name`、`fishing_method`、`length_cm`、`weight_g`、`location` 與截斷至 400 字的 `notes`）；不含 `user_id` 與照片連結。查無或非本人回傳 `status="empty"`。 |
| `list_official_fish_species` | `SupabaseFishSpeciesRepository.list_active` | `keyword`（選填，依中英文與別名過濾） | 回傳官方啟用魚種的 `name_zh_tw`、`name_en` 與 `alias_zh_tw` 清單，協助模型將口語魚名（如「吳郭魚」）對應到正式名稱後再查詢個人魚獲。 |

- 若使用者在 `get_weather_forecast` 或 `get_nearby_catch_logs` 未提供座標且 `ctx.selected_location` 為空，工具回傳 `status="missing_location"` 的 Observation，引導模型請使用者先選擇釣點位置，不得自行捏造座標。
- `get_weather_forecast` 與首頁天氣共用同一份 `CachedForecastService` 記憶體快取，減少重複請求 Open-Meteo。

## 驗證、逾時與回傳結構

每次呼叫 `ToolExecutor.execute(tool_name, raw_args, ctx)` 皆回傳標準結果物件 `ToolOutput`，內含兩份獨立資料：

1. **`for_llm`（給模型推論用）**：精簡、結構化的 JSON 字典，單一工具回傳大小設有字元上限（預設 8,000 字元），避免單次查詢撐爆上下文視窗。
2. **`for_ui`（型別 `ToolUiTrace`，給協調器與前端「執行軌跡／建議依據」用）**：只包含 `tool_name`、`status`（`ok`／`empty`／`error`／`invalid_args`／`timeout`／`missing_location`）、供雙語呈現的 `i18n_key` 與結構化 `display_data`（如查詢日期、命中筆數、查詢關鍵字），以及 `referenced_catch_log_ids`（實際查到的魚獲 ID 列表）。

### 例外與容錯規則

- **未知工具或參數非法**：查無工具名稱或 Pydantic 驗證失敗時，不拋出 500；回傳 `{"status": "invalid_args", "message": "..."}` 作為 Observation，讓模型於剩餘步數內修正參數。
- **單工具逾時**：每個工具執行逾時上限預設 `8` 秒（以 `asyncio.wait_for` 控制），逾時回傳 `{"status": "timeout", "message": "..."}`。
- **上游服務異常**：捕捉 `WeatherService` 連線失敗、日期超出七天範圍或 Supabase 暫時性錯誤，轉為 `{"status": "error", "error_code": "...", "message": "..."}`，**不把例外堆疊或底層連線細節暴露給模型或前端**。
- **零資料明確標示**：當 `search_my_catch_logs` 或 `get_nearby_catch_logs` 查得 0 筆紀錄時，回傳 `{"status": "empty", "items": [], "note": "使用者目前沒有符合條件的歷史魚獲"}`，強化模型不編造紀錄的約束。

## 實作位置

| 位置 | 職責 |
| --- | --- |
| `backend/app/aiagent/tools/context.py` | 定義 `ToolContext` 與 `SelectedLocation` 型別。 |
| `backend/app/aiagent/tools/registry.py` | `ToolSpec`、`ToolUiTrace`、`ToolOutput`、`ToolRegistry`（輸出 `LLMToolDeclaration` 給 `LLMClient`）與 `ToolExecutor`（參數驗證、逾時、容錯）。 |
| `backend/app/aiagent/tools/weather_tools.py` | `get_weather_forecast`、`search_location` 工具與時段／氣壓趨勢濃縮純函式。 |
| `backend/app/aiagent/tools/catch_log_tools.py` | `search_my_catch_logs`、`get_nearby_catch_logs`、`get_catch_log_detail` 與座標包圍盒／距離計算。 |
| `backend/app/aiagent/tools/species_tools.py` | `list_official_fish_species` 工具。 |

## 完成檢查

- 任何工具的 JSON Schema 中皆不包含 `user_id`；模型傳入多餘欄位 `user_id` 時會被 Pydantic `extra="forbid"` 拒絕。
- 工具層查詢 `catch_logs` 時只回傳 `ctx.user_id` 的已發布紀錄，未發布草稿與其他帳號資料不可見。
- 呼叫 `get_weather_forecast` 時命中既有的 `CachedForecastService` 快取，日期超出七天範圍或 Open-Meteo 異常時回傳結構化錯誤 Observation 而非 500。
- `search_my_catch_logs` 輸出不含 photo signed URL，過長備註會被截斷，0 筆資料明確標示 `empty`。
- 單工具逾時（超過 8 秒）會中止該工具並回傳 `timeout` Observation，不阻塞整個請求。

## 待確認

- 待常用裝備模組完成正式資料表與 CRUD 後，預計於 `backend/app/aiagent/tools/` 新增唯讀工具 `get_my_gear`，沿用相同 `ToolContext` 契約接入。
