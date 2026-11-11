# 官方魚種目錄：功能與 code review 路線

本頁維護目錄選擇、combobox 與遷移細節。產品範圍見
[project-overview.md](project-overview.md)，共用表單規範見 [ui-context.md](ui-context.md)。

## 已確認規則

- 由產品擁有者決定 26 種美國／台灣淡水魚，加上「不確定」共 27 個目錄選項。
- 新增魚獲必填魚種、釣法與釣獲時間；不提供使用者新增魚種。
- 魚種不認識或清單沒有時須主動選「不確定」，不會自動填入；釣法沒有不確定選項。
- 釣獲時間預設為現在，但魚種欄位與釣法選單預設皆為空白提示，直接按儲存不能新增。
- 照片、體長、重量與備註仍選填；釣法保留「其他」，不代表未填或不確定。
- 每種魚有中英文主要名稱，以及 0–1 個中文別名供搜尋；沒有額外英文別名欄位。
- 中文主要名稱保留產品決策，例如曲腰、盾鱧、鱧魚、月鱧；不是分類學命名權威。
- 舊魚獲的文字魚種全部捨棄，不做自動配對；魚獲本體、其他欄位與照片不變。
- 停用項目不能新選；既有關聯能讀取、保留或改其他欄位，不能清空為 null。
- 舊資料原本的 null 保留為「未記錄」，不冒充使用者曾明確選擇「不確定」。
- 同一魚種不按台灣／美國建立兩筆。第一版不依裝置位置限制清單。
- 鱸魚中文顯示名稱為「大嘴黑鱸／小嘴黑鱸」；英文名稱與 UUID 不變。
- 目錄由 migration 維護；不新增管理後台、repository 契約或魚種辨識功能。

## 閱讀順序

1. `frontend/src/fish-species/components/FishSpeciesPicker.tsx`
   - 單一 combobox 同時提供下拉選取與文字篩選，取代彼此分離的搜尋框與 select。
   - 每次開表單載入一次目錄（失敗可重試）；每次輸入僅在前端篩選，不新增搜尋 API。
   - 選取後顯示正式名稱，提交仍為 UUID；修改文字立即取消舊 ID，避免畫面與提交值不一致。
   - 文字即使完全符合名稱也不自動選取；點選結果或方向鍵／Enter 明確選取才算完成。
   - 「不確定」固定在選單底部，不因搜尋無結果而被自動選取。
   - 清空會同時移除文字與 ID；離開欄位或 Escape 只收起選單，不暗中接受結果。
   - 支援方向鍵、Enter、Escape、Tab 及中文輸入法組字；提交中停用整個元件。
   - 搜尋中英文名稱及中文別名；換語言只換標籤，不換 ID。
   - `useFishSpecies` 透過共用 HTTP client 載入、取消與重試目錄，401 交回登入流程。
   - 載入失敗保留表單供重試；沒有魚種選擇時不能儲存。
   - 搜尋沒有符合項目時仍提供「不確定」，由使用者明確選取，不是自由文字。
2. `frontend/src/catch-logs/components/CatchLogForm.tsx`
   - 表單的空選擇只是未完成狀態；原生 required 與 submit 檢查兩層防止空白提交。
   - 驗證成功後 JSON 與 multipart 都必須送 `species_id`、`fishing_method` 和 `caught_at`。
   - `CatchLogDetails` 和列表使用 response 內的 `species`，不用另外抓目錄才能顯示。
3. `backend/app/fish_species/router.py`、`supabase_repository.py`
   - `GET /api/v1/fish-species` 驗證登入後回有效項目，不提供寫入 API。
   - 功能自己管理具體 repository，與 catch logs 共用 Supabase REST client 基礎設施。
   - 目前目錄讀取有 200 筆上限；若將來擴大到全球目錄，需先實作分頁再增加資料。
4. `backend/app/catch_logs/schemas.py`、`service.py`
   - `CatchLogCreate` 的魚種與釣法沒有預設值，不接受省略或 null。
   - PATCH 可省略核心欄位但不能傳 null；讀取模型另允許 legacy null，避免破壞歷史資料。
   - `_validate_species` 拒絕不存在／停用項目；有關聯的編輯先確認魚獲擁有權。
   - 相同歷史 ID 可保留；已發布的同一提交重播不因日後停用而變成失敗。
   - 含照片操作仍由 `CatchLogService` 協調，照片處理和恢復協定不改為另一套流程。
5. `backend/app/catch_logs/supabase_repository.py`
   - PostgREST 用 `species:fish_species(...)` 嵌入關聯，避免列表逐筆查詢魚種。
   - publish RPC 回基礎 row，發布後讀一次 owner-scoped 詳情以取得一致的關聯 response。
   - 此次新增後讀失敗仍走原有補償保護：不能刪除已 COMMIT 的魚獲／照片。
6. `supabase/migrations/202610270001_fish_species_catalog.sql`
   - 建目錄、固定 seed UUID、明確授權 backend 只讀，client roles 不開放直接讀寫。
   - 新增 nullable FK，舊紀錄自然為 null；不需要更新其餘欄位或刪除魚獲。
   - 更新 `begin_catch_submission` 寫入 `species_id`，保留去重、期限、鎖與照片原子發布。
   - `validate_catch_species` 在資料庫再次驗證新選擇，鎖住目錄列防止驗證／停用競態。
   - 觸發函式用受限的 SECURITY DEFINER、空 search_path 和完整表名，使 backend
     不必取得目錄 UPDATE 權限；撤銷直接執行權限，不接受動態 SQL 或使用者 owner。
   - 已知魚種限制錯誤轉成 `422 {"detail":{"code":"invalid_species"}}`，不把原始 DB 訊息回傳。
   - 最後刪除舊 `species_name`。全份在 transaction 中，失敗時不可把其中片段當作完成。
7. `supabase/migrations/202610270003_require_catch_core_fields.sql`
   - 不改寫第 5、6 份已部署腳本，新增一份 migration。
   - 以 `is_unknown` 標示「不確定」，不是生物學上的另一個魚種；唯一索引限制最多一筆。
   - 資料庫 trigger 保護新 INSERT 及明確更新核心欄位的操作，multipart RPC 同樣受保護。
   - 不直接加 NOT NULL 或替舊紀錄猜釣法：舊 null 可以讀取及刪除，內部 status/cleanup
     更新不被卡住。新寫入必填、明確清空會被拒絕；完整編輯表單必須補齊核心欄位。

## 部署提醒

這是 API request 格式變更，不支援舊版自由文字表單。不要在舊 backend 正在上傳時直接切換。

1. 備份現有資料庫；確認接受舊文字魚種將永久移除，備份之外無法還原。
2. 暫停新寫入，等待正在收檔／處理的提交結束，必要時用既有 cleanup 恢復期限已過的操作。
3. 確認前四份 migration 都已完整套用。不要因為看到物件已存在而重跑舊腳本。
4. 依序套用尚未執行的第 5、6、7 份 migration，再啟用相符的 backend/frontend，重新整理舊分頁。
5. 確認目錄 27 筆（26 種魚＋不確定），照片仍可讀，
   新增不能空白提交；舊紀錄仍可讀，完整編輯需補齊核心欄位。

其中 `202610270002_rename_bass_display_names.sql` 將兩筆鱸魚中文名稱更新為
「大嘴黑鱸／小嘴黑鱸」。這是第 6 份 migration，只改名稱，不清空紀錄或更換魚種 ID。

第 7 份只新增不確定選項及必填防護，不清除或回填舊資料。若前六份已套用，只執行第 7 份；
`supabase/schema.sql` 是先前的遠端匯出快照，部署後須重新匯出，不手動維護第二套結構。

DB 的舊提交收據不清除；重新開啟頁面仍以原 UUID 自動恢復，不儲存草稿或自動重傳照片。
不在 migration 中清空照片 bucket，也不以重新建立整張 catch_logs 的方式升級。
本機測試與啟動 Docker 不會自動修改 hosted Supabase。

## 測試

- Backend：`cd backend && uv run pytest`、`uv run ruff check app tests`。
- Frontend：`cd frontend && npm test`、`npm run build`。
- SQL：可丟棄測試資料庫套用全部 migrations 後執行 `supabase/tests/*.sql`；測試資料會 rollback。
- 必填回歸：空物件、只帶時間、魚種或釣法缺漏/null/空字串、直接清空核心欄位，
  JSON 與 multipart 都須拒絕；主動選不確定加有效釣法則能正常發布及恢復。
- Combobox 回歸：選「不確定」後改輸入「大嘴」，尚未選取前不得提交舊 ID；完整魚名、
  無結果或 Tab 離開都不算自動選取。測試別名／英文、清空、方向鍵與中文組字，
  換語言保持原 ID、載入失敗重試、停用歷史魚種，以及手機觸控／窄螢幕無溢出。
- 升級驗證：在第 4 版放舊魚獲、照片與 ready 收據，再套第 5 版；確認魚種清空，
  但魚獲 ID、時間、尺寸、備註、照片路徑／metadata、收據與恢復結果不變。

## 名稱核對來源

- 美國候選：<https://dnr.wisconsin.gov/topic/Fishing/species>、
  <https://www.ebparks.org/recreation/fishing/facts>、<https://georgiawildlife.com/fishing/identification>。
- 曲腰／翹嘴鮊：<https://fishdb.sinica.edu.tw/taxon/381005-fishdb>。
- 魚虎／小盾鱧：<https://fishdb.sinica.edu.tw/taxon/395665-fishdb>。
- 台灣雷魚／斑鱧：<https://fishdb.sinica.edu.tw/eng/species.php?id=381618>。
- 月鱧／七星鱧：<https://fishdb.sinica.edu.tw/taxon/381617-fishdb>。
- 尼羅口孵非鯽：<https://fishdb.sinica.edu.tw/taxon/381624-fishdb>。

「吳郭魚」依產品決策作為尼羅口孵非鯽的搜尋別名，不表示所有吳郭魚皆為此物種。
學名只供核對，不作本版資料表欄位或使用者辨識碼。
