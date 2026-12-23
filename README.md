# FishSniper

## 專案簡介

FishSniper 是一個結合即時淡水氣象預報、私人漁獲紀錄與 GIS 地圖，以及工具調用型 AI 策略代理（Tool-Calling AI Agent）的全端 Web 應用程式。

## 系統整體架構

```mermaid
flowchart TB
  User["User Browser\n(Desktop / Mobile HTTPS)"]

  subgraph CF["Cloudflare Pages · Frontend (React 19 + TypeScript + Vite 8 + Tailwind CSS 4)"]
    UI["Workspaces\n#home · #map · #logs · #gear · #ai · #settings"]
    I18N["i18next Lazy Chunks\nzh-TW / en 動態 import()"]
    SSEClient["Custom SSE Stream Client\nAbortController 中止 + 增量渲染"]
    PhotoClient["Browser Photo Pipeline\nHEIC Web Worker · EXIF / GPS · 提交收據恢復"]
    AuthClient["Google OAuth 2.0 + PKCE\nsessionStorage state + Bearer JWT"]
  end

  subgraph Railway["Railway (Docker Container) · Backend (Python 3.11 + FastAPI + Pydantic v2)"]
    AuthMod["Auth & Users\n/auth/google/exchange · GET/PATCH /api/v1/me"]
    WeatherMod["Weather Service\nCachedForecastService (座標四位快取)"]
    CatchMod["Catch Logs & Photos\nPillow/HEIF 轉檔 · Two-Phase Publish · Lifespan 清理"]
    GearMod["Fishing Gear Module\ngear_rods · gear_reels · gear_lures · gear_setups"]
    SpeciesMod["Fish Species Catalog\n26 種官方淡水魚 + 別名查詢"]
    AgentMod["AI Agent Module (backend/app/aiagent/)\nSSE Router · Orchestrator · 6 Read-Only Tools · Memory & Quota"]
  end

  subgraph Supabase["Supabase · Managed Data & Storage (Backend-Only Secret Key)"]
    PG[("PostgreSQL (PostgREST + RLS + Atomic RPCs)\nusers · fish_species · catch_logs · catch_log_photos · catch_log_submissions\ngear_rods · gear_reels · gear_lures · gear_setups\nai_messages · ai_daily_brief_cache · ai_usage_daily")]
    Bucket[("Private Storage Bucket\ncatch-photos (Signed URL)")]
  end

  subgraph External["External Providers"]
    GoogleAuth["Google OAuth / JWKS"]
    OpenMeteo["Open-Meteo Forecast & Geocoding"]
    Mapbox["Mapbox GL Basemap"]
    Gemini["Google Gemini API (google-genai)"]
  end

  User -->|"HTTPS Static Assets (CDN)"| UI
  UI --> I18N
  UI --> AuthClient
  UI --> PhotoClient
  UI --> SSEClient

  UI -->|"Map Tiles"| Mapbox
  AuthClient -->|"HTTPS · PKCE Code Exchange"| AuthMod
  UI -->|"HTTPS · Bearer JWT"| WeatherMod
  PhotoClient -->|"HTTPS · Multipart + Submission ID"| CatchMod
  UI -->|"HTTPS · Bearer JWT"| GearMod
  UI -->|"HTTPS · Bearer JWT"| SpeciesMod
  SSEClient -->|"HTTPS · POST SSE / GET / DELETE"| AgentMod

  AuthMod --> GoogleAuth
  AuthMod --> PG
  WeatherMod --> OpenMeteo
  CatchMod --> PG
  CatchMod --> Bucket
  GearMod --> PG
  SpeciesMod --> PG

  AgentMod -->|"Read-Only DI"| WeatherMod
  AgentMod -->|"Read-Only DI"| CatchMod
  AgentMod -->|"Read-Only DI"| SpeciesMod
  AgentMod --> PG
  AgentMod --> Gemini
```

## 核心 AI Agent 架構

```mermaid
flowchart TB
  subgraph Client["Frontend (React)"]
    HomeBrief["#home AI 當日策略卡\n結構化指標 · 魚種輪播 · 建議依據"]
    AIChat["#ai 戰術對話室\nSSE 串流 · 折疊軌跡 · 魚獲附件"]
  end

  subgraph AIRouter["API & Guard (router.py · quota.py)"]
    AuthRL["JWT 驗證 · RPM / RPD 限流與操作分流"]
  end

  subgraph AgentCore["Agent Core (backend/app/aiagent/)"]
    Orchestrator["Orchestrator\n多輪推論迴圈 · 步數收斂 · SSE 事件流"]
    LLMCore["LLM Core\n供應商抽象 · 串流解析 · 例外轉譯"]
    Tools["Tools\nSchema 驗證 · 注入 ToolContext · 雙軌輸出"]
    Memory["Memory\n四層記憶組裝 · Prompt 模板 · 指紋快取"]
  end

  subgraph Env["Environment (既有系統與外部服務)"]
    WeatherSvc["Weather Service\n(Open-Meteo)"]
    CatchSvc["Catch & Species Service\n(catch_logs · fish_species)"]
    AIDB[("Supabase PostgreSQL\nai_messages · ai_daily_brief_cache · ai_usage_daily")]
    Provider["External LLM API\n(Google Gemini)"]
  end

  HomeBrief --> AuthRL
  AIChat --> AuthRL
  AuthRL -->|"POST SSE 串流推論"| Orchestrator
  AuthRL -->|"GET / DELETE 歷史與快取\n(純讀寫，不經 Orchestrator)"| Memory

  Orchestrator <-->|"WorkingMemory · 快取 · 持久化"| Memory
  Memory <--> AIDB

  Orchestrator <-->|"LLMRequest / LLMStreamEvent"| LLMCore
  LLMCore <--> Provider

  Orchestrator -->|"Tool Calls + ToolContext"| Tools
  Tools -->|"for_llm 摘要 / for_ui 軌跡"| Orchestrator

  Tools -->|"Read-Only DI"| WeatherSvc
  Tools -->|"Read-Only DI"| CatchSvc
```

| 模組層級 | 高階抽象職責 |
| --- | --- |
| **API & Guard (`router.py` / `quota.py`)** | 負責對外入口安全與流量控制：執行 JWT 身分驗證、將純讀寫與串流推論分流，並在進入推論前完成 RPM 限流與原子 RPD 額度檢查。 |
| **Orchestrator (`orchestrator/`)** | 代理控制中樞：協調多輪「推論 → 並行呼叫工具 → 回收觀察結果」迴圈，管控步數上限、強制收斂、重複呼叫去重、逾時與斷線取消，並輸出標準化 SSE 事件流。 |
| **LLM Core (`llm/`)** | 供應商無關的模型通訊抽象層：統一單次模型請求與串流事件格式，封裝底層 SDK 呼叫、分段工具參數組裝、輸出前安全重試與異常語意轉譯。 |
| **Tools (`tools/`)** | 代理與既有系統的唯讀能力邊界：集中宣告工具 Schema 與驗證輸入，強制注入受信任的後端 `ToolContext`（確保多租戶隔離），並輸出給模型推理與前端顯示的雙軌摘要。 |
| **Memory (`memory/`)** | 狀態、知識與快取管理層：整合四層記憶（系統提示詞模板、視窗裁剪後對話上下文、驗權純文字附件、持久化對話紀錄），並透過魚獲版本指紋單向維護當日策略快取一致性。 |

## 部署架構

```mermaid
flowchart TB
  subgraph CICD["Source & CI"]
    GitHub["GitHub Repository\n(main branch)"]
    GHA["GitHub Actions CI\nruff · pytest · tsc · npm test"]
  end

  User["User Browser\n(Desktop / Mobile)"]

  subgraph Edge["Cloudflare Pages"]
    CFPages["Static SPA Bundle\n(Global Edge CDN)"]
  end

  subgraph Compute["Railway"]
    BackendContainer["Backend Docker Container\n(1x Python 3.11 + FastAPI + Uvicorn)"]
  end

  subgraph DataInfra["Supabase"]
    DB[("PostgreSQL DB\n(PostgREST + RLS)")]
    Storage[("Private Object Storage\n(catch-photos)")]
  end

  subgraph ThirdParty["External APIs"]
    Google["Google OAuth 2.0"]
    Weather["Open-Meteo API"]
    Mapbox["Mapbox GL API"]
    Gemini["Google Gemini API"]
  end

  GitHub -.->|"push / PR to main"| GHA
  GitHub -.->|"Auto Build & Deploy"| CFPages
  GitHub -.->|"Auto Docker Build & Deploy"| BackendContainer

  User -->|"HTTPS Static Assets"| CFPages
  User -->|"HTTPS Map Tiles"| Mapbox
  User -->|"HTTPS REST / SSE (Bearer JWT)"| BackendContainer

  BackendContainer -->|"HTTPS PostgREST (Secret Key)"| DB
  BackendContainer -->|"Upload / Signed URL"| Storage
  BackendContainer -->|"OAuth Token Exchange"| Google
  BackendContainer -->|"Forecast & Geocoding"| Weather
  BackendContainer -->|"LLM Streaming API"| Gemini
```
