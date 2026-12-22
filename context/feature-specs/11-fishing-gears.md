# 裝備管理與套裝組合（`#gear`）

讓使用者分別維護自己的**釣竿**、**捲線器**與**路亞**單品清單，並將它們組合成可重複使用的**出釣套裝（至少包含釣竿＋捲線器，路亞選配）**；每筆私人魚獲皆可選填綁定一個套裝，自動累積各套裝與單品的實戰釣獲數據。
規劃基準：2026-12-22（二次修訂：拆表方案 B＋釣竿與路亞結構化規格）。互動原型見 [v4 裝備工作台預覽](../ui-exploration/v4/index.html#gear)；魚獲綁定規則同步見 [04 私人魚獲與魚種](04-catch-logs.md)。本文件狀態為「已實作（方案 B 拆表 migration、前後端與單元測試已完成，遠端資料庫待執行 `supabase db push`）」。

## 目標與狀態

- **已修訂（方案 B 拆表＋結構化規格）**：為讓釣竿、捲線器、路亞各自具備精準的強型別欄位（並供未來 AI 戰術分析直接讀取克重、長度與調性），將原單表 `gear_items` 拆分為三張獨立資料表 `gear_rods`、`gear_reels`、`gear_lures`。
- **核心原則（讓介面自己說話）**：畫面移除冗餘教學文字、社群比較百分比、公開開關與多餘輸入提示文字（placeholder），改以零件圖示、型號、品牌、結構化規格摘要、青色釣獲尾數與最常釣獲魚種直接呈現裝備戰力。
- **後續擴充預留**：上線後可於 AI 代理層（[08-c](08-ai-agent/08-c-tools.md)）接入唯讀工具 `get_my_gear_setups`，並於 `#ai` 聊天室浮空五卡附件開放「裝備卡」分頁。

## 領域模型與核心規則

1. **三類獨立裝備表（`gear_rods` / `gear_reels` / `gear_lures`）**：
   - **釣竿（`gear_rods`）**：型號名稱（必填）、品牌（選填）、**柄型（`rod_type`：直柄 `spinning` / 槍柄 `casting`，必填）**、可拋投克重範圍（`lure_weight_min_g` / `lure_weight_max_g`，選填，`0.1–999 g`）、長度（`length_feet` 呎＋`length_inches` 寸，選填；系統自動四捨五入換算整數 `length_cm` 唯讀保存）、Power 調性（`XUL`–`XXH`，含 `UL+`～`MH+` 過渡等級，選填）。
   - **捲線器（`gear_reels`）**：型號名稱（必填）、品牌（選填）、規格（`spec`，選填）。
   - **路亞（`gear_lures`）**：型號名稱（必填）、品牌（選填）；移除自由文字規格，改為**長度（`length_value`＋單位 `cm` 或 `in`，選填）**與**重量（`weight_g`，選填，`0.1–999 g`）**。
   - 每件單品皆為個人私有，可於對應區塊獨立新增、編輯與刪除。
2. **套裝組合（`gear_setups`）**：
   - **必備組成**：每個套裝**至少必須綁定 1 支釣竿（`rod_id`）＋ 1 顆捲線器（`reel_id`）**。
   - **選配組成**：路亞（`lure_id`）為選填，可留空或隨時更換。
   - 類別與跨帳號隔離：三條外鍵分別指向 `gear_rods`、`gear_reels`、`gear_lures` 三張獨立表，從 Schema 層天然杜絕類別錯置，並由 Trigger 驗證三者皆屬同一 `user_id`。
3. **魚獲綁定套裝（`catch_logs.gear_setup_id`）**：
   - 每筆魚獲可選填綁定**一個**本人套裝，也維持允許不綁定（`null`）。
   - 編輯既有魚獲時可自由綁定、更換或解除套裝。
4. **實戰統計自動彙整**：
   - 系統依該帳號已發布的 `catch_logs` 自動計算每個套裝與每件單品的**釣獲尾數（`catch_count`）**與**最常釣到魚種（`top_species`）**。
5. **刪除與參照一致性**：
   - 刪除**套裝**：`catch_logs.gear_setup_id` 自動設為 `NULL`（`ON DELETE SET NULL`），保留完整歷史魚獲紀錄。
   - 刪除**路亞單品**：引用該路亞的套裝自動將 `lure_id` 設為 `NULL`（`ON DELETE SET NULL`），不破壞套裝有效性。
   - 刪除**釣竿／捲線器單品**：若仍被任一套裝引用，後端拒絕刪除並回傳 `409 Conflict`（告知關聯套裝名稱），確保現存套裝永遠滿足「釣竿＋捲線器」不變條件。

---

## 前端規格

### `#gear` 工作區四區塊版面（響應式設計）

頁面以視覺層級明確切分為 **4 個區塊**（不塞入冗長說明段落），手機與桌面皆無水平溢出：

| 順序 | 區塊 | 版面與互動 |
| --- | --- | --- |
| 1 | **套裝（Setups）** | 置頂主力區，右側提供「＋ 組合套裝」主按鈕。桌面（`≥ 1080px`）為 2 欄套裝大卡，手機／平板單欄。每張套裝卡內含 **3 格零件微卡**（釣竿、捲線器、路亞；未選路亞以虛線空槽表示）、右上角編輯入口與底部實戰統計（尾數＋代表魚種）。 |
| 2 | **釣竿（Rods）** | 獨立區塊標題（圖示＋名稱＋件數）與「＋ 新增」按鈕。下方為響應式單品微格磚：手機（`< 720px`）2 欄、平板 3 欄、桌面（`≥ 1200px`）4 欄。 |
| 3 | **捲線器（Reels）** | 同釣竿區塊結構與響應式欄數，獨立管理所有捲線器單品。 |
| 4 | **路亞（Lures）** | 同釣竿區塊結構與響應式欄數，獨立管理所有路亞單品。 |

### 單品微格磚卡片解剖（對齊實戰裝備卡語言）

每張單品卡（釣竿／捲線器／路亞）本身即為單一可點擊編輯入口，不堆疊多餘按鈕：
- **頂列**：對應類別青綠圖示徽章 ＋ 類別標籤（或精簡規格）＋ 右側細箭頭 `›`。
- **主體**：粗體型號名稱（如 `EXPRIDE 265UL+`）與次要品牌名稱（如 `Shimano`）。
- **底列**：青色實戰尾數（如 `3 尾`）與最常釣到魚種（如 `大嘴黑鱸`）；尚無綁定魚獲時顯示低干擾 `0 尾`。

### 彈窗互動流程

1. **新增／編輯單品彈窗（依三類裝備顯示專屬結構化欄位，所有 `<Input>` 不使用多餘 placeholder 提示文字）**：
   - **釣竿彈窗**：
     - `型號名稱 *`（必填，1–80 字）、`品牌`（選填，60 字內）。
     - `柄型 *`（必填，二選一分段切換：`直柄` / `槍柄`）。
     - `長度`（選填）：由 `? ft`（1–30 整數）與 `? in`（0–11 整數）兩欄輸入，右側即時顯示唯讀自動換算整數公分（`Math.round((ft * 12 + in) * 2.54) cm`），不可手動修改 `cm`；填 `ft` 未填 `in` 時 `in` 視為 `0`。
     - `可拋投克重（g）`（選填）：下限～上限兩欄（`0.1` 起跳，隱性上限 `999`，皆填時下限不可大於上限）。
     - `Power`（選填）：標準調性下拉（不指定 / `XUL` / `UL` / `UL+` / `L` / `L+` / `ML` / `ML+` / `M` / `M+` / `MH` / `MH+` / `H` / `XH` / `XXH`）。
   - **捲線器彈窗**：`型號名稱 *`（1–80 字）、`品牌`（60 字內）、`規格`（120 字內）。
   - **路亞彈窗**：
     - `型號名稱 *`（1–80 字）、`品牌`（60 字內）。
     - `長度`（選填）：數值輸入（`> 0`、`<= 999`）搭配單位切換（`cm` / `in`，預設 `cm`），保留原輸入值與單位不強制反算。
     - `重量（g）`（選填）：數值輸入（`0.1–999 g`）。
   - 編輯模式左下提供「刪除」按鈕（若釣竿／捲線器仍被套裝使用，顯示明確提示引導先調整套裝）。
2. **新增／編輯套裝彈窗**：
   - 欄位：套裝名稱（必填，1–60 字）、`釣竿 *`（必選，來自本人釣竿清單）、`捲線器 *`（必選，來自本人捲線器清單）、`路亞`（選填，可選「不指定」或任一本人路亞）。
   - 若使用者尚未建立釣竿或捲線器，彈窗內直接提供快捷引導先新增缺少的單品，防止空白表單卡死。
3. **魚獲表單與詳情連動（對齊 [04](04-catch-logs.md)）**：
   - `CatchLogForm` 釣法與裝備區：原本唯讀「裝備：未記錄」升級為套裝單選下拉（預設「未綁定」，列出所有本人套裝名稱與簡短 `竿 + 捲` 摘要）。
   - `CatchLogDetails` 釣法與裝備區：已綁定時顯示套裝名稱與 `釣竿 / 捲線器 [/ 路亞]`；未綁定維持顯示「未記錄」。
   - `#home` 首頁裝備卡片：顯示主力套裝（或最近使用的套裝）摘要，點擊進入 `#gear`。

### 預計前端實作位置

| 位置 | 職責 |
| --- | --- |
| `frontend/src/gear/api/{gearTypes,gearApi}.ts` | 單品與套裝型別定義與 CRUD API 封裝。 |
| `frontend/src/gear/hooks/useGearInventory.ts` | 管理單品清單、套裝清單、新增／編輯／刪除與 409 衝突提示。 |
| `frontend/src/gear/components/GearWorkspace.tsx` | `#gear` 四區塊版面（套裝＋釣竿＋捲線器＋路亞）。 |
| `frontend/src/gear/components/{GearItemDialog,GearSetupDialog}.tsx` | 單品與套裝新增／編輯／刪除彈窗。 |
| `frontend/src/gear/gear.css` | 套裝三格零件微卡與 2/3/4 欄單品微格磚樣式。 |
| `frontend/src/catch-logs/components/{CatchLogForm,CatchLogDetails}.tsx` | 串接魚獲套裝選單與詳情顯示。 |
| `frontend/src/dashboard/pages/DashboardPage.tsx` | 以 `<GearWorkspace />` 取代 `<PlannedWorkspaces section="gear" />`，並更新首頁裝備卡。 |

---

## 後端規格

### 資料表設計（Supabase Migration — 方案 B 拆表）

採兩階段演進：`202612220001_create_fishing_gears.sql` 建立初版；`202612220002_split_gear_tables.sql` 以 Dev 清洗重建方式將 `gear_items`／`gear_setups` 替換為三張強型別獨立表與新 `gear_setups`，並完整保留既有 `catch_logs` 魚獲紀錄（僅重置測試綁定後重掛外鍵）。

1. **`public.gear_rods`（釣竿）**：
   - `id uuid primary key default gen_random_uuid()`
   - `user_id uuid not null references public.users(id) on delete cascade`
   - `name text not null check (char_length(btrim(name)) between 1 and 80)`
   - `brand text check (brand is null or char_length(btrim(brand)) <= 60)`
   - `rod_type text not null check (rod_type in ('spinning', 'casting'))`
   - `lure_weight_min_g numeric(5,1) check (lure_weight_min_g is null or (lure_weight_min_g >= 0.1 and lure_weight_min_g <= 999))`
   - `lure_weight_max_g numeric(5,1) check (lure_weight_max_g is null or (lure_weight_max_g >= 0.1 and lure_weight_max_g <= 999))`
   - 表級約束 `check (lure_weight_min_g is null or lure_weight_max_g is null or lure_weight_min_g <= lure_weight_max_g)`
   - `length_feet smallint check (length_feet is null or length_feet between 1 and 30)`
   - `length_inches smallint check (length_inches is null or length_inches between 0 and 11)`
   - 表級約束 `check (length_feet is not null or length_inches is null)`
   - `length_cm integer generated always as (case when length_feet is not null then round((length_feet * 12 + coalesce(length_inches, 0)) * 2.54)::integer else null end) stored`
   - `power text check (power is null or power in ('XUL', 'UL', 'UL+', 'L', 'L+', 'ML', 'ML+', 'M', 'M+', 'MH', 'MH+', 'H', 'XH', 'XXH'))`
   - `created_at timestamptz not null default now()`、`updated_at timestamptz not null default now()`（`before update` Trigger）
   - 索引：`(user_id, updated_at desc, id desc)`。
2. **`public.gear_reels`（捲線器）**：
   - `id uuid primary key default gen_random_uuid()`
   - `user_id uuid not null references public.users(id) on delete cascade`
   - `name text not null check (char_length(btrim(name)) between 1 and 80)`
   - `brand text check (brand is null or char_length(btrim(brand)) <= 60)`
   - `spec text check (spec is null or char_length(btrim(spec)) <= 120)`
   - `created_at timestamptz not null default now()`、`updated_at timestamptz not null default now()`（`before update` Trigger）
   - 索引：`(user_id, updated_at desc, id desc)`。
3. **`public.gear_lures`（路亞）**：
   - `id uuid primary key default gen_random_uuid()`
   - `user_id uuid not null references public.users(id) on delete cascade`
   - `name text not null check (char_length(btrim(name)) between 1 and 80)`
   - `brand text check (brand is null or char_length(btrim(brand)) <= 60)`
   - `weight_g numeric(5,1) check (weight_g is null or (weight_g >= 0.1 and weight_g <= 999))`
   - `length_value numeric(6,2) check (length_value is null or (length_value > 0 and length_value <= 999))`
   - `length_unit text check (length_unit is null or length_unit in ('cm', 'in'))`
   - 表級約束 `check ((length_value is null) = (length_unit is null))`
   - `created_at timestamptz not null default now()`、`updated_at timestamptz not null default now()`（`before update` Trigger）
   - 索引：`(user_id, updated_at desc, id desc)`。
4. **`public.gear_setups`（套裝組合）**：
   - `id uuid primary key default gen_random_uuid()`
   - `user_id uuid not null references public.users(id) on delete cascade`
   - `name text not null check (char_length(btrim(name)) between 1 and 60)`
   - 三條外鍵各自指向獨立資料表（天然防止類別錯置，無 PostgREST 多重外鍵歧義）：
     - `rod_id uuid not null constraint gear_setups_rod_id_fkey references public.gear_rods(id) on delete no action`
     - `reel_id uuid not null constraint gear_setups_reel_id_fkey references public.gear_reels(id) on delete no action`
     - `lure_id uuid null constraint gear_setups_lure_id_fkey references public.gear_lures(id) on delete set null`
   - `is_primary boolean not null default false`、`created_at`、`updated_at`
   - 索引：`(user_id, is_primary desc, updated_at desc, id desc)` 與部分唯一索引 `gear_setups_one_primary_per_user_idx on public.gear_setups (user_id) where is_primary = true`。
   - Trigger：`before insert or update of user_id, rod_id, reel_id, lure_id` 驗證三筆參照皆屬於同一 `user_id`（違規時拋出 `check_violation`，訊息 `gear_setups_invalid_item_reference`）。
5. **`public.catch_logs` 與既有 RPC 擴充**：
   - 欄位 `gear_setup_id uuid null constraint catch_logs_gear_setup_id_fkey references public.gear_setups(id) on delete set null`、部分索引 `catch_logs_user_gear_setup_idx`、擁有權 Trigger 與更新 `public.begin_catch_submission(...)`。
6. **安全權限與 Schema 重載**：
   - `gear_rods`、`gear_reels`、`gear_lures`、`gear_setups` 皆啟用 `enable row level security`、`revoke all ... from public, anon, authenticated`、`grant select, insert, update, delete ... to service_role`；結尾 `notify pgrst, 'reload schema'`。

### API 契約（皆須通過 `CurrentUserDependency`）

| 方法與路徑 | 職責與規則 |
| --- | --- |
| `GET /api/v1/gear` | 一次回傳本人 `{ items: { rods, reels, lures }, setups }`，並附帶各套裝與單品由已發布魚獲彙整之 `catch_count` 與 `top_species`；其中 `rods`、`reels`、`lures` 各自帶有專屬結構化欄位。 |
| `POST /api/v1/gear/rods`、`PATCH /api/v1/gear/rods/{id}`、`DELETE /api/v1/gear/rods/{id}` | 釣竿 CRUD（`rod_type` 必填；`lure_weight_min_g`/`max_g`、`length_feet`/`length_inches`、`power` 選填；後端自動回傳 `length_cm`；若被套裝使用刪除回 `409 Conflict`）。 |
| `POST /api/v1/gear/reels`、`PATCH /api/v1/gear/reels/{id}`、`DELETE /api/v1/gear/reels/{id}` | 捲線器 CRUD（`name`、`brand?`、`spec?`；若被套裝使用刪除回 `409 Conflict`）。 |
| `POST /api/v1/gear/lures`、`PATCH /api/v1/gear/lures/{id}`、`DELETE /api/v1/gear/lures/{id}` | 路亞 CRUD（`name`、`brand?`、`weight_g?`、`length_value?`、`length_unit?`；刪除自動解除套裝路亞並回 `204`）。 |
| `POST /api/v1/gear/setups`、`PATCH /api/v1/gear/setups/{id}`、`DELETE /api/v1/gear/setups/{id}` | 套裝 CRUD（`{ name, rod_id, reel_id, lure_id?, is_primary? }`）；驗證三者皆屬本人、`is_primary=true` 互斥切換、刪除保留歷史魚獲。 |
| `POST /api/v1/catch-logs`、`POST /api/v1/catch-logs/with-photos` & `PATCH /api/v1/catch-logs/{id}` | 選填 `gear_setup_id: UUID \| null`，驗證套裝屬於登入本人（否則回 `422`，`code: "invalid_gear_setup"`）；列表與詳情回傳 `gear_setup` 摘要。 |

### 預計後端實作位置

| 位置 | 職責 |
| --- | --- |
| `supabase/migrations/202612220002_split_gear_tables.sql` | 以 Dev 清洗重建建立 `gear_rods`、`gear_reels`、`gear_lures` 與新 `gear_setups`，完整保留 `catch_logs` 並重掛外鍵與 Trigger。 |
| `backend/app/gear/` | `schemas.py`、`supabase_repository.py`、`service.py`、`dependencies.py`、`router.py`。 |
| `backend/app/catch_logs/` | 更新 `GEAR_SETUP_EMBED` 指向 `gear_rods`、`gear_reels`、`gear_lures`。 |
| `backend/tests/gear/` | 三類單品強型別驗證（柄型必填、克重區間、呎寸自動轉 cm、路亞重量／長度單位配對）、409 刪除保護、統計聚合與跨帳號隔離測試。 |

---

## 完成檢查

- 釣竿、捲線器、路亞三個區塊皆可獨立新增、編輯與刪除；套裝區塊可組合任一「釣竿＋捲線器（＋選配路亞）」，缺少釣竿或捲線器時無法建立。
- 刪除被套裝引用的釣竿／捲線器時明確回報衝突不破壞套裝；刪除路亞或套裝時歷史魚獲保留不遺失。
- 魚獲新增與編輯可自由綁定、更換或解除套裝（預設允許不綁定）；綁定變更後，`#gear` 的套裝與單品尾數及最常釣獲魚種同步更新。
- 在 `320、390、720、960、1200、1440、1920px` 與繁中／英文下無水平溢出，畫面精簡無冗餘說明文字。
- `cd backend && .venv/bin/ruff check app tests && .venv/bin/pytest -q` 與 `cd frontend && npm test && npm run build` 全部通過。

## 待確認

- 單品未來是否要開放上傳自訂裝備照片（第一版先用向量類別圖示保持輕量俐落）。
- 是否需要支援「釣線（PE / 碳纖）」作為套裝選填文字規格或第四種單品（目前依規格收斂為釣竿、捲線器、路亞三類）。
