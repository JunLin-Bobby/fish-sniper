# FishSniper 系統架構

前端負責互動，FastAPI 負責驗證與流程，Supabase 分別儲存資料及圖片。
內容基準：2026-10-30 的架構紀錄。文字整理：2026-11-02。

## 技術堆疊

| 層級 | 技術 | 職責 |
| --- | --- | --- |
| 前端 | React 19、TypeScript、Vite 8、React Router | 單頁應用、表單、定位、照片預覽 |
| UI | Tailwind CSS 4、Recharts、i18next | 樣式、圖表、繁中／英文 |
| 後端 | FastAPI、Pydantic v2、HTTPX、PyJWT | 輸入驗證、身分、業務流程與外部服務 |
| 資料庫 | Supabase PostgreSQL，經 PostgREST／RPC 存取 | 使用者、魚種、魚獲、照片紀錄與提交收據 |
| 圖片 | Supabase private Storage | 處理後的 JPEG，透過短效 signed URL 讀取 |
| 供應商 | Google OAuth／JWKS、Open-Meteo | 登入、天氣與地名搜尋 |
| 開發 | Docker Desktop、Compose、uv、npm | Python 與 Node 開發環境 |
| 部署配置 | Railway 後端、Cloudflare Pages 前端 | 實際線上版本另行確認 |

Python 套件要求 >=3.11，Docker 使用 3.11，CI 使用 3.12；Node 開發容器使用 22。
精確版本以 manifest 與 lockfile 為準。目前不使用 ORM、Redis、獨立任務佇列或通用限流器。

## 系統邊界

```mermaid
flowchart LR
  UI[頁面與元件] --> Hooks[功能 hooks]
  Hooks --> HTTP[功能 API 與共用 HTTP]
  HTTP --> Router[FastAPI router]
  Router --> Logic[service 或 repository]
  Logic --> PG[(PostgreSQL)]
  Logic --> Storage[(Private Storage)]
  Logic --> Provider[Google / Open-Meteo]
```

- Router 決定 HTTP 輸入輸出，受保護路由明確加入身分驗證依賴。
- Service 協調流程，各功能管理自己的 repository。
- 單純查詢可直接使用 repository，例如魚種 API。
- 使用者 API 直接回傳身分依賴已載入的使用者。
- `dependencies.py` 組裝依賴，不是獨立服務；依賴也不會自動保護所有路由。
- Repository 直接注入具體實作；天氣 `ForecastCache` 保留可替換介面。

## 目錄責任

| 位置 | 職責 |
| --- | --- |
| `frontend/src/app/` | App 組裝及登入、callback、dashboard 路由 |
| `frontend/src/dashboard/` | 首頁版面、導覽、跨表單提交狀態 |
| `frontend/src/{auth,users,weather,fish-species,catch-logs}/` | 各功能的元件、hooks、API 與工具 |
| `frontend/src/api/http.ts` | 共用 Bearer、JSON／multipart、取消與等待期限 |
| `frontend/src/{config,i18n}/` | 公開前端設定與語言 |
| `backend/app/main.py` | App、CORS、上傳大小限制、路由及清理生命週期 |
| `backend/app/core/config.py` | 環境變數與 Settings |
| `backend/app/{auth,users,weather,fish_species,catch_logs}/` | 功能自己的路由、模型、依賴與流程 |
| `backend/app/{db,storage}/` | 共用資料庫與 Storage 傳輸，不承接業務流程 |
| `supabase/{migrations,tests}/` | 資料庫版本與 SQL 驗證 |

## 登入與權限

1. 前端產生 PKCE 與 state，暫存於 sessionStorage，導向 Google。
2. Callback 將 code、verifier 與 redirect URI 送到 `POST /auth/google/exchange`。
3. 後端驗證 Google ID token，以 `google_sub` 建立或更新內部使用者。
4. 後端簽發 `sub = users.id` 的 FishSniper JWT；前端存於 localStorage，以 Bearer 傳送。
5. `CurrentUserDependency` 驗證簽章、有效期、issuer 與 UUID，並載入使用者。

`/health` 與 Google exchange 是公開端點；`/api/v1/me`、天氣、魚種、魚獲與照片 API 需驗證。
目前沒有 refresh-token 或 cookie session。FishSniper JWT 不是 Supabase Auth token。

瀏覽器不直接查 Supabase 資料表。後端 service role 可繞過資料列安全政策（RLS），因此每次資料操作仍須限制擁有者。
查不到或不是本人的紀錄，統一回傳 404。

## 儲存模型

| 資料 | 儲存位置 |
| --- | --- |
| 內部 UUID、Google sub、帳號資訊 | `users` |
| 魚種 UUID、中英文名稱、別名、啟用與不確定旗標 | `fish_species` |
| 擁有者、魚種關聯、時間、釣法、尺寸、備註與發布狀態 | `catch_logs` |
| 所屬魚獲、順序、檔案位置、尺寸、EXIF 候選值與處理狀態 | `catch_log_photos` |
| 提交 ID、擁有者、嘗試、期限與結果 | `catch_log_submissions` |
| 圖片內容 | 私人 `catch-photos` bucket |
| 天氣快取 | 各後端程序的記憶體 |
| Token、語言、按帳號區分的提交 UUID | 瀏覽器；照片與表單不持久保存 |
| 按帳號區分的上次地圖中心與縮放 | 瀏覽器 `sessionStorage`，保留於當次分頁 |

一位使用者有多筆魚獲，一筆魚獲有多張照片；魚種可關聯多筆魚獲。
提交收據可先於魚獲建立，也須在清理後保留。精確關聯與約束以 migrations 為準。

## 功能流程

- 天氣的 API、圖表、時區與快取見 [天氣規格](feature-specs/03-weather.md)。
- 魚獲欄位與魚種選單見 [魚獲規格](feature-specs/04-catch-logs.md)。
- `CatchLogService` 協調魚獲、魚種與 `CatchPhotoService`；照片 service 不反向呼叫魚獲 service。
- 照片發布、Storage 補償與清理見 [照片與提交規格](feature-specs/05-photo-submission.md)。

## 本機環境與資料庫版本

- Compose 啟動前端 5173 與後端 8000，瀏覽器呼叫 `localhost:8000`；部署時使用 HTTPS。
- 程式碼使用 bind mount，依賴保存在 `/app/node_modules` 與 `/app/.venv` 的具名 volume。
- 重建 image 後仍須確認依賴 volume 已同步。
- Compose 不含 PostgreSQL／Supabase，後端連到環境變數指定的 Supabase。
- 啟動 Docker 不會套用 migration。

## 不變條件

1. Secret 與簽章金鑰只留後端，受保護 API 必須驗證身分與資源擁有權。
2. 各功能管理自己的資料存取，`db/` 與 `storage/` 只提供共用傳輸。
3. 關聯與提交狀態存於 PostgreSQL，圖片存於私人 Storage，signed URL 不作永久參照。
4. 魚獲與照片全部完成才一起發布；回應遺失不能導致刪除成功資料。
5. 天氣服務與快取解耦，摘要、表格、圖表共用同一份預報。
6. DB 變更新增 migration 並明確授權，匯出快照 `supabase/schema.sql` 不取代版本歷史。
