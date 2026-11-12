# 09：分享對話框

> Ghost AI 教學規格的繁體中文譯本，供參考；以下指示與檢查項目屬於原專案，不是 fish-sniper 的實作要求。
> [原始文件](https://github.com/adrianhajdin/ghost-ai/blob/main/context/feature-specs/09-share-dialog.md) · 原始檔 blob SHA：`760acca4a0d2c9f676cf40fb5a586a7e564b7498` · 譯於 2026-10-30

在編輯器導覽列加入 `Share`（分享）按鈕，點擊後開啟分享對話框。

擁有者可以：

- 透過 email 邀請協作者。
- 檢視目前的協作者。
- 移除協作者。
- 複製專案連結，並暫時顯示 `Copied!`（已複製）回饋。

協作者可以：

- 僅檢視協作者清單。
- 不可邀請、移除或管理存取權限。

## Clerk 使用者資料

協作者以 email 儲存在資料庫中。

使用 Clerk Backend API 為協作者 email 補充：

- 顯示名稱。
- 頭像圖片。

若某個 email 找不到對應的 Clerk 使用者，退回只顯示該 email。

## 實作

加入所需的 API 邏輯：

- 列出協作者。
- 邀請協作者。
- 移除協作者。

邀請與移除操作必須在伺服器端強制檢查擁有權。

不要新增本地使用者資料表。

## 完成後檢查

- 可從工作空間開啟分享對話框。
- 擁有者可以邀請與移除協作者。
- 協作者只能以唯讀方式存取。
- 有可用資料時，協作者名稱／頭像從 Clerk 載入。
- `npm run build` 通過。
