# 本機開發與測試

## 環境設定

- 依 [後端範例](../backend/.env.example) 與 [前端範例](../frontend/.env.example) 建立各自的 `.env`，填入 Google OAuth、Supabase 與 JWT 設定。Supabase 密鑰和 JWT 簽章金鑰只放在後端。
- 釣魚地圖的 Mapbox 公開權杖與樣式設定見 [釣魚地圖規格](feature-specs/05-fishing-map.md#底圖選型與樣式)。

## 資料庫 migration

新環境依檔名順序套用 [supabase/migrations](../supabase/migrations) 的所有 migration。既有環境依相同順序套用尚未執行的 migration。

- 套用魚種目錄 migration 前先備份資料庫。該 migration 會移除原本的自由文字魚種名稱。 [魚種目錄遷移紀錄](example/archive/fish-species-catalog.md)
- 部署讀取魚獲座標的後端前，先套用 [魚獲位置 migration](../supabase/migrations/202611160001_add_catch_log_location.sql)。
- Docker 開發環境會連到 `backend/.env` 指定的 Supabase。啟動容器時須另外處理 migration。

## Docker Desktop

在專案根目錄啟動開發環境。

```bash
docker compose -f docker-compose-dev.yaml up --build
```

前端位於 `http://localhost:5173`，後端健康檢查位於 `http://localhost:8000/health`。Vite 與 Uvicorn 會在本機程式碼變更時重新載入。

## 驗證

用正在執行的容器檢查掛載的程式碼。

```bash
docker compose -f docker-compose-dev.yaml exec -T backend uv run ruff check .
docker compose -f docker-compose-dev.yaml exec -T backend uv run pytest
docker compose -f docker-compose-dev.yaml exec -T frontend npm test
docker compose -f docker-compose-dev.yaml exec -T frontend npm run build
```

也可從目前程式碼重建測試容器。

```bash
docker compose -f docker-compose-dev.yaml --profile test run --rm --build backend-lint
docker compose -f docker-compose-dev.yaml --profile test run --rm --build backend-test
docker compose -f docker-compose-dev.yaml --profile test run --rm --build frontend-build
docker compose -f docker-compose-dev.yaml run --rm --no-deps --build frontend npm test
```

資料庫驗證請使用拋棄式 PostgreSQL。先依測試檔準備 Supabase 角色，再套用全部 migration，最後執行 [SQL 測試](../supabase/tests)。

## 更新容器依賴

更新依賴後，重建映像並同步對應的具名 volume。

```bash
docker compose -f docker-compose-dev.yaml stop frontend
docker compose -f docker-compose-dev.yaml build frontend
docker compose -f docker-compose-dev.yaml run --rm --no-deps frontend npm ci
docker compose -f docker-compose-dev.yaml up -d frontend
```

```bash
docker compose -f docker-compose-dev.yaml stop backend
docker compose -f docker-compose-dev.yaml build backend
docker compose -f docker-compose-dev.yaml run --rm --no-deps backend uv sync --frozen --all-groups
docker compose -f docker-compose-dev.yaml up -d backend
```

停止開發環境使用 `docker compose -f docker-compose-dev.yaml down`。要重建依賴 volume 時才加 `--volumes`。

## 直接執行

從專案根目錄開兩個終端機，分別執行以下命令。

```bash
cd backend && uv sync --all-groups && uv run uvicorn app.main:app --reload
```

```bash
cd frontend && npm ci && npm run dev
```

在 `backend/` 執行 `uv run ruff check .` 與 `uv run pytest`，在 `frontend/` 執行 `npm test` 與 `npm run build`。前端使用與 CI 相同的 Node 22。
