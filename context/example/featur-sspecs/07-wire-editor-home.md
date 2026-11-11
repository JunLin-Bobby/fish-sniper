# 07：接上編輯器首頁

> Ghost AI 教學規格的繁體中文譯本，供參考；以下指示與檢查項目屬於原專案，不是 fish-sniper 的實作要求。
> [原始文件](https://github.com/adrianhajdin/ghost-ai/blob/main/context/feature-specs/07-wire-editor-home.md) · 原始檔 blob SHA：`6df4e5934ca583c8cd2cae39f13f4cf93de86e87` · 譯於 2026-10-30

將編輯器首頁的側邊欄與對話框接上真正的專案 API。

### 取得資料

編輯器首頁是伺服器元件。

在伺服器端使用既有的專案資料輔助函式，取得自己擁有的專案與共享專案，並將兩份清單傳給側邊欄。

初次載入時不使用用戶端資料請求。

### `Use Project Actions`

在 `hooks/` 中建立 hook，管理對話框狀態與專案資料修改。

**建立**

- 管理建立對話框的狀態。
- 管理專案名稱輸入。
- 生成簡短的唯一後綴。
- 將名稱轉成 slug，以建立 room ID。
- 呼叫 `POST /api/projects`。
- 導向新的工作空間。

專案 ID 與 Liveblocks room ID 應保持一致。

**重新命名**

- 儲存目標專案 id 與目前名稱。
- 呼叫 `PATCH /api/projects/[id]`。
- 成功後重新整理。

**刪除**

- 儲存目標專案。
- 呼叫 `DELETE /api/projects/[id]`。
- 若刪除目前使用中的工作空間，重新導向至 `/editor`。
- 否則重新整理。

### 接線

將 hook 接到側邊欄與對話框。

- 建立對話框顯示 room ID 預覽。
- 重新命名對話框預填目前名稱。
- 刪除對話框顯示專案名稱。

### 完成後檢查

- 側邊欄使用真實專案資料。
- 建立後會導向工作空間。
- 重新命名能正確更新。
- 刪除後能正確重新整理或重新導向。
- `npm run build` 通過。
