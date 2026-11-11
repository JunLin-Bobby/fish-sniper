# 照片優先表單：預覽與拍攝時間

本文件維護照片 metadata／預覽的詳細行為及 code review 路線。整張表單的版面見
[ui-context.md](ui-context.md)，上傳後的儲存與清理見
[2C／2D review](catch-logs-phase-2cd-review.md)。

## 行為規則

- 新增魚獲先顯示照片入口，照片仍選填、最多兩張、每張 20 MiB；不自動打開檔案對話框。
- 畫面排列第一張是預設時間來源，不依解碼完成先後決定，也不挑兩張中最早時間。
- 日期時間與明確時區都有效時，自動帶入釣獲時間；欄位以裝置時區顯示。
- 任一日期／時間欄位經手動編輯後，使用者輸入優先，不再因選取／刪除照片而覆蓋。
- 未手動編輯時，移除第一張改用新第一張；全部移除則回到表單開啟時的預設時間。
- 第一張沒有時間、缺時區、損壞或讀取失敗，保留預設時間並提示確認，不偷用第二張。
- 不以檔案 lastModified、檔名或上傳時間冒充拍攝時間，不將缺少時區猜成 UTC／本機時區。
- 編輯現有魚獲不自動重算時間；既有照片詳情的手動套用功能不變。

## 閱讀順序

1. `frontend/src/catch-logs/components/CatchLogForm.tsx`
   - 照片置頂，日期時間由「手動輸入 → 第一張有效拍攝時間 → 開表單預設」依序決定。
   - 不用 effect 回填日期欄位，避免解析晚到覆蓋使用者。自動時間直接提交原始 instant，
     不經裝置本地字串 round trip，因此夏令時間回撥的重複小時不改變實際時間點。
   - 只在尚無手動時間、第一張時間仍讀取中時短暫停用儲存；原有必填驗證不變。
2. `hooks/usePhotoCaptureTime.ts`、`lib/photoCaptureTime.ts`
   - ExifReader 4.52.0 按需載入，依 metadata 範圍讀取原始 File，只解析 EXIF
     DateTimeOriginal／OffsetTimeOriginal，不讀取 GPS、XMP 或其他候選日期。
   - 缺時區或不合法日期不套用；最多讀取五秒，逾時不讓表單永遠不能儲存。
   - 結果綁定 File 身分，換圖／卸載後的舊結果不影響畫面；不建立草稿或持久化照片。
3. `components/CatchPhotoPicker.tsx`、`hooks/usePhotoPreview.ts`
   - 有準備中、可顯示、預覽失敗三種顯示，第一張標明預設時間來源。
   - 預覽與 EXIF 讀取分開，HEIC 轉圖較慢不阻擋已確定時間的正常提交。
4. `lib/photoPreview.ts`、`workers/heicPreview.worker.ts`
   - 原生解碼優先，失敗才檢查 HEIF signature 並載入 heic-to 1.6.7 的背景解碼。
   - HEIC 逐張處理，worker 產生最長邊 1024px JPEG 預覽；支援背景解碼需要 Web Worker、
     Blob worker、OffscreenCanvas／ImageBitmap。CSP 若啟用，須允許本機 worker 與 blob worker。
   - 原生測試最多五秒、單張 HEIC 轉圖最多三十秒；僅限制本機預覽，不是上傳 timeout。
   - 移除／離開時取消工作、終止 worker、釋放 object URL；原檔不送第三方、不覆寫。
   - 60MP guard 在 decoder 回傳 bitmap 後執行，並非解碼前的硬性記憶體上限。
     Worker 避免阻塞主畫面，但大型圖片仍可能耗記憶體，不能保證所有裝置都能預覽。
5. 上傳 API／backend／Supabase
   - 沿用原始 File[] 與現有 multipart、提交識別碼及恢復流程，不提前上傳暫存圖。
   - 後端照舊驗證原圖、擷取必要 metadata、縮圖並儲存去除 EXIF 的 JPEG。
   - 後端不重新覆蓋 caught_at，否則使用者的手動修改會失效。本次不需要 DB migration。

## 套件與部署

- 依賴與 lockfile 一起提交；安裝新依賴後重新啟動 Vite。Docker 前端須重新 build。
- 開發用 compose 的 node_modules 是具名 volume，只 rebuild image 不會更新舊 volume。
  從專案根目錄依序執行（不刪除 volume）：

  ```sh
  docker compose -f docker-compose-dev.yaml stop frontend
  docker compose -f docker-compose-dev.yaml build frontend
  docker compose -f docker-compose-dev.yaml run --rm --no-deps frontend npm ci
  docker compose -f docker-compose-dev.yaml up -d frontend
  ```

  若 frontend 已在執行，也可 `exec frontend npm ci` 後 `restart frontend`。
- EXIF reader 與 HEIC worker 分開按需載入，不將 HEIC 解碼器放入首頁主 bundle。
- heic-to 的 worker 約 3.2 MB（未壓縮 build artifact），正式託管應啟用 gzip／Brotli。
- 這次新增套件為 MPL-2.0／LGPL-3.0 授權，不是全部 MIT。
  公開 notices、原始碼來源與 license 副本位於 `frontend/public/third-party-notices.txt`、
  `frontend/public/licenses/`；發布或改動 decoder 時須一併維護相關來源與 notices。

## 驗證

- `cd frontend && npm test`、`npm run build`。
- 合成 fixtures 與生成腳本在 `frontend/tests/fixtures/`，無 GPS 或使用者資料。
- 自動測試真實 JPEG／HEIC／PNG metadata、缺時區、無資訊、日期進位、格式偵測及 DST。
- 瀏覽器驗證：上方照片入口；兩張預覽；先第一張、刪除後改第二張；手動修改不覆蓋；
  第一張無資訊不偷用第二張；原始 HEIC bytes 送出；移除全圖回預設；壞圖不無限等待；
  換圖／關閉後忽略晚到結果；台灣與洛杉磯時區；320／390／1280px；production worker。
- 合成 HEIC 與桌面瀏覽器測試不等於所有 iPhone 拍攝格式皆已實機驗證。
- 安裝檢查發現的 Vite／source-map-js 漏洞已透過依賴與 lockfile 更新修正；
  2026-10-29 執行 `npm audit` 為 0 個漏洞。正式站只提供 build 產物，不公開開發伺服器。
