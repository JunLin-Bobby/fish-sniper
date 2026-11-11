# 魚獲與照片：2C／2D code review 路線

核對日期：2026-10-30。本文件保留既有檔名，但內容已對齊目前程式。
產品規則見 [專案概覽](project-overview.md)，跨模組分工見
[架構文件](architecture-context.md)，照片選取與拍攝時間見
[照片體驗](catch-log-photo-experience.md)，網路期限與狀態協定見
[上傳恢復](catch-log-upload-recovery.md)。本頁專注「需求如何落到 function」。

## 從新增表單到後端

1. `frontend/src/catch-logs/components/CatchLogForm.tsx:submit()`：
   驗證魚種 ID、釣法、含時區的釣獲時間及選填數值，呼叫 `onSubmit(input, files)`。
   時間可能來自第一張照片或手動輸入，後端不得重新覆寫。
   `CatchPhotoPicker` 只負責選檔與預覽，不提前上傳暫存照片。
2. `CatchLogsWorkspace.tsx:save()`：新增委派 dashboard 層的提交 hook，
   防止重複點擊，成功開詳情；既有紀錄編輯走 PATCH。
3. `hooks/useCatchLogSubmission.ts:submit()`：管理 UUID、controller 與狀態，
   不保存表單／File 的重傳快照。正常 POST 等原回應，失聯才自動恢復。
4. `api/catchLogApi.ts:createCatchLogWithPhotos()`：組成 `payload` JSON 字串、
   `submission_id` 和重複的 `photos` 欄位；即使零張照片仍用這個新增流程。
5. `frontend/src/api/http.ts:postForm()`：附上 Bearer 與相同 UUID 的
   `Idempotency-Key` header，Content-Type／boundary 由瀏覽器產生。

請求送到 `POST /api/v1/catch-logs/with-photos`。既有 JSON CRUD 仍可使用，
但 JSON create 不等於此 multipart 提交／恢復協定。

## 先登記提交，再驗證與處理

`backend/app/catch_logs/router.py:create_catch_log_with_photos()`：

- 經 `CurrentUserDependency` 驗證 FishSniper JWT，取得內部 user。
- 驗證 header UUID，產生僅後端使用的 attempt ID。
- 在讀 multipart 前呼叫 `service.register_submission()`，將接收期限寫入 DB。
- 有界解析 multipart，驗證欄位白名單、照片數量、header/body UUID 一致與
  `CatchLogCreate`。完整收件後以 `start_processing()` 設定處理期限。
- 呼叫 `CatchLogService.create_with_photos()`，結束時關閉 multipart 檔案。

`upload_limits.py:CatchUploadLimitMiddleware` 另外限制實際 body bytes，包含 chunked body。
資料驗證失敗可能已有提交收據，但尚未建立魚獲／照片半成品；不能再說「驗證前完全沒有 DB 寫入」。

## 協調者的五個步驟

| 功能 | Function 與責任 |
| --- | --- |
| 驗證所有照片 | `CatchPhotoService.validate_and_prepare()` 有界讀檔，worker thread 執行 `photo_processing.prepare_photo()`；驗證實際格式、bytes、像素及單張影像，擷取必要 metadata |
| 建立隱藏待完成資料 | `build_manifest()` 先安排 Storage 路徑；`SupabaseCatchLogsRepository.begin_submission()` 呼叫 DB RPC，建立 pending 魚獲及照片 manifest，連結早先登記的收據 |
| 上傳全部照片 | `CatchPhotoService.upload_all()` 逐張呼叫 `SupabaseStorageClient.upload()`，成功後由照片 repository 的 `mark_uploaded()` 標記 uploaded |
| 一起發布 | `SupabaseCatchLogsRepository.publish_submission()` 呼叫 `publish_catch_submission()`；在同一 DB transaction 將魚獲、照片、收據標為 ready，再讀 owner-scoped 詳情 |
| 失敗與清理 | service 的 `_compensate_failed_submission()`／`fail_attempt()` 配合 DB 狀態取得清理資格；刪檔失敗保留 manifest，供 `recover_pending()` 重試 |

`create_with_photos()` 亦驗證官方魚種並計算內容 fingerprint。相同 owner／submission
以 DB lock 和狀態協調，server attempt 防止重複請求接管正在執行的操作。
已成功的重播不因魚種後來停用而變成失敗。

「隱藏待完成資料」是後端一致性機制，不是使用者草稿功能。
正常列表、詳情與修改只操作本人 ready 紀錄。

## 交易範圍與不能破壞的條件

PostgreSQL RPC 能讓父子資料與收據一起 COMMIT／rollback，Storage HTTP 上傳不在交易內。
發布前必須再次驗證期限、owner、父子狀態及照片是否全數 uploaded。

發布回應遺失時，資料可能已 COMMIT。清理必須先取得資料庫授予的資格；
已 ready 的魚獲不能被失敗補償刪掉。取消的操作保留 manifest 至少五分鐘，
再清一次可能晚到的 Storage 檔案。詳細鎖定與過期規則統一維護在上傳恢復文件。

App lifespan 中的 `recovery.py:retry_cleanup()` 預設每 60 秒執行。
`recover_pending()` 先結束過期收據，再處理魚獲與單張照片清理。
工作狀態存在 DB，程序停止時暫停、重啟後繼續，也可手動執行：

```sh
docker compose -f docker-compose-dev.yaml exec backend uv run python -m app.catch_logs.cleanup
```

## 儲存後如何讀取與刪除

- `useCatchPhotos → fetchCatchPhotos → GET /{log_id}/photos`：
  `CatchLogService.list_photos()` 先檢查 owner，
  `CatchPhotoService.list_ready()` 簽發短效 URL；DB 不保存 signed URL。
- `CatchPhotoGallery` 顯示及刪除照片；URL 接近到期時重新取得。
  取得 signed URL 的人可在有效期內讀取，因此不可當成適合公開貼出的連結。
- `PhotoMetadataSuggestion` 可讓使用者主動套用具時區的拍攝時間。
  GPS 只提示候選資訊，不建立釣點。
- `CatchLogService.delete_for_user()` 先記錄 deleting 意圖，再清檔與移除資料；
  單張刪除由 `CatchPhotoService.delete_photo()` 協調。
- SQL cascade 不清 Storage。未來若加入帳號刪除，也須整合檔案清理。

後端產物為方向校正、長邊最多 2048px、去除嵌入 EXIF 的 JPEG，透明背景轉白色。
DB 只存最小候選 metadata；原圖不保留。既有紀錄目前只能改文字或刪照片，不能新增／替換照片。

## Review 與部署檢查

- 修改此流程時，連同 `202610220001_catch_log_photos.sql`、
  `202610260001_submission_recovery.sql` 及後續魚種 migrations 一起閱讀。
  升級只套尚未執行的 migration，不重新執行舊 CREATE 腳本。
- 驗證零張／兩張、無效照片、第二張上傳失敗、發布回應遺失、清理失敗後重試、
  跨帳號、過期與晚到工作、重複 submission 及核心欄位驗證。
- 後端 API 測試使用 HTTP doubles；SQL transaction／grants 需在隔離 PostgreSQL 驗證。
  前端 mock API 驗證不能證明真實 Supabase Storage 或 iPhone 解碼已通過。
- 現行等待與重試規則只查上傳恢復文件；舊版 15 秒提交、原快照與手動「確認結果」已移除，
  不再作為本頁的實作指引。
