# 08：編輯器工作空間外框

> Ghost AI 教學規格的繁體中文譯本，供參考；以下指示與檢查項目屬於原專案，不是 fish-sniper 的實作要求。
> [原始文件](https://github.com/adrianhajdin/ghost-ai/blob/main/context/feature-specs/08-editor-workspace-shell.md) · 原始檔 blob SHA：`1f314540cd97290df78e36c8d953dff69d5daf83` · 譯於 2026-10-30

建立 `/editor/[roomId]` 工作空間外框，並在伺服器端檢查存取權限。此階段不加入畫布邏輯。

## 存取權限

`/editor/[roomId]` 必須是伺服器元件。

呈現之前：

- 未驗證使用者重新導向至 `/sign-in`。
- 沒有專案存取權的使用者看到 `AccessDenied`。
- 不存在的專案也顯示 `AccessDenied`。

建立 `components/editor/access-denied.tsx`，包含：

- 置中版面。
- 鎖頭圖示。
- 簡短訊息。
- 返回 `/editor` 的連結。

## 存取權限輔助函式

建立 `lib/project-access.ts`，提供以下輔助函式：

- 取得目前 Clerk 身分：`userId` 與主要 email。
- 依擁有者或協作者身分檢查專案存取權。

## 版面

建立填滿視窗的工作空間版面，包含：

- 顯示專案名稱的頂端導覽列。
- 導覽列操作：分享按鈕與 AI 側邊欄切換按鈕。
- 左側既有的 `ProjectSidebar`。
- 在側邊欄醒目標示目前的 room。
- 中央畫布預留區，採深色背景並顯示置中訊息。
- 右側側邊欄預留區，供未來的 AI 聊天使用。

畫布區域應填滿剩餘空間。

## 範圍

暫時不要加入真正的畫布邏輯、Liveblocks、AI 聊天或分享行為。

## 完成後檢查

- `/editor/[roomId]` 成功建置。
- 存取權限輔助函式存在於頁面元件之外。
- 不存在或未授權的專案使用 `AccessDenied`。
- 工作空間版面能帶入目前專案的背景資訊並呈現。
- 沒有 TypeScript 錯誤。
