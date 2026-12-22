# FishSniper 程式碼規範

修改時沿用現有架構與工具，讓輸入、權限及資料狀態可驗證。
內容基準：2026-10-30；2026-11-02 核對工具設定並整理文字。

## 通用原則

- 模組依 [架構分工](architecture-context.md) 放置，先重用既有程式。
- 流程需要協調時用 service；單純查詢可直接使用資料存取層（repository）。
- 不替每個 repository 另建介面、基底類別或單行轉接函式。
- 新增或修改的具名函式、方法與 React 元件，要有簡短用途說明。
- Python 用 docstring；TypeScript 與 SQL function 使用相鄰註解，說明原因或限制。
- 註解與文件以繁中為主，識別字用英文；不為翻譯重排無關程式。
- 程式註解採用簡明技術英語（ASD-STE100）核心寫作原則：
  - **主動語態與具體主詞**：寫清楚哪個模組呼叫哪個函式、處理什麼資料、回傳什麼結果。
  - **一句一件事**：使用短句，不把多個動作壓縮成抽象名詞或口語比喻。
  - **一詞一義**：同一概念全程使用相同名稱（如 `ToolRegistry`、`LLMRequest`）。
  - **貼近定義處的區塊註解**：檔頭維持單行摘要；在每個 `class`、`Protocol`、`BaseModel` 或工廠函式上方加上 `# ===` 區塊註解，列出用途、依賴的其他模組，以及 `function_name: 職責`，不只重複類別名稱。

## Python 與 FastAPI

- 使用現有型別註記與 Pydantic v2。
- 後端先驗證請求，檢查額外欄位、UUID、時區、有限數值與選項是否合法。
- 建立、PATCH、讀取模型分開；PATCH 保留「未傳」與 `null` 的差別。
- 使用 `model_fields_set` 或 `exclude_unset` 判斷部分更新。
- 新增必填限制時，仍須允許讀取舊資料的歷史空值。
- Router 負責 HTTP 與依賴；service 負責流程；repository 負責 PostgREST 操作。
- `dependencies.py` 組裝設定與依賴，service 不自行讀環境變數或建立連線。
- I/O 使用既有非同步 HTTP client；圖片解碼等 CPU 工作交給 worker thread。
- 使用現有例外類別，在 API 邊界轉成明確 HTTP 結果，不能吞錯後回報成功。

Ruff 設定見 `backend/pyproject.toml`：行長 100、`E/F/I` 規則、目標 `py311`。

## TypeScript 與 React

- 延續函式元件、hooks 與依功能分組的目錄，純轉換與狀態判斷放 `lib/`。
- 沿用現有 `type`／`interface` 慣例，避免新增 `any`。
- 外部未知資料先驗證或縮小型別；`getJson<T>()` 與型別斷言不等於執行期驗證。
- API 請求共用 `src/api/http.ts`，集中處理 Bearer、等待期限與錯誤。
- 區分取消、網路失敗、前端逾時與 HTTP 錯誤；停止等待不等於後端回滾。
- Hook 處理卸載、帳號／地點切換、舊回應晚到與 StrictMode。
- 離開時清理 timer、事件監聽、object URL、worker 與 controller。
- 可計算的狀態直接衍生，避免多個 effect 互相覆寫表單值。
- Import 沿用 `.ts`／`.tsx` 副檔名，型別使用 `import type`。

目前未啟用 TypeScript `strict`，沒有 ESLint／Prettier script 或瀏覽器 E2E CI。
建置使用 `tsc && vite build`，測試使用 Node 內建 runner。工具升級另作可驗證的改動。

## API 與私人資料

- 受保護路由明確使用 `CurrentUserDependency`，前端驗證不能代替後端檢查。
- 擁有者由後端決定，不接受前端指定 `user_id` 或系統狀態。
- 查詢、更新或 RPC 同時限制使用者與資源 ID，不能只依賴 UI、UUID 或 RLS。
- 使用固定的 PostgREST 資料表、欄位及受驗證參數，不拼接使用者 SQL。
- 回應沿用現有 schema 與錯誤碼；204 不解析 JSON，multipart 不手寫 boundary。
- 修改照片流程時，遵守 [照片與提交規格](feature-specs/05-photo-submission.md)。
- Log 只記錄安全的供應商名稱、狀態碼與錯誤類型。
- 不記錄 token、secret、原始照片、EXIF、signed URL、Storage path 或敏感供應商回應。
- `VITE_*` 會進入前端產物，不能放 secret；設定範例只用佔位值。

## Migration 與依賴

- DB 變更新增 `supabase/migrations/<timestamp>_<description>.sql`，不回寫已套用的腳本。
- 同步受影響的測試與文件；資料表與函式明確設定 grants、RLS、約束及索引。
- `supabase/schema.sql` 是匯出快照，不手動維護第二套 DDL，也不靠重設遠端 DB 解決版本差異。
- npm 依賴同步 `package-lock.json`；Python 依賴同步 `uv.lock`。
- 不手改 lockfile 版本，也不盲目執行 `npm audit fix --force`。
- 圖片函式庫變更時維護 `frontend/public/third-party-notices.txt` 與 `frontend/public/licenses/`。
- 不修改 `node_modules` 作為修復。同步依賴請見 [更新容器依賴](local-development.md#更新容器依賴)。

## UI 與驗證

- 共用視覺及雙語規則見 [UI 規範](ui-context.md)。
- 按風險驗證欄位、擁有權、發布／清理競態、時區、取消與逾時。
- 單元測試使用固定測試資料與模擬服務，不使用私人照片或正式帳號資料。
- SQL 測試只在可丟棄資料庫執行；HTTP 模擬不能驗證真實交易或 Storage 部署。
- UI 修改檢查手機、桌面、雙語、鍵盤與中文輸入法。
- 文件修改核對事實與引用；測試結果及限制依 [協作流程](ai-workflow-rules.md) 交接。
