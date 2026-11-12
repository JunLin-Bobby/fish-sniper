# 03：身分驗證

> Ghost AI 教學規格的繁體中文譯本，供參考；以下指示與檢查項目屬於原專案，不是 fish-sniper 的實作要求。
> [原始文件](https://github.com/adrianhajdin/ghost-ai/blob/main/context/feature-specs/03-auth.md) · 原始檔 blob SHA：`f3a81067d714b778d439093645e878b422c696ee` · 譯於 2026-10-30

Clerk 已安裝並連接完成。將它接入 Next.js 應用程式：provider、身分驗證頁面、重新導向、路由保護與使用者選單。

## 設計

以 `@clerk/ui/themes` 中 Clerk 的 `dark` 主題為基礎。

使用應用程式既有的 CSS 變數覆寫 Clerk 外觀變數，不要寫死色彩。

### 登入與註冊頁面

- 大螢幕：簡單的雙欄版面。
- 左側：精簡標誌、標語及簡短的純文字功能清單。
- 右側：置中的 Clerk 表單。
- 小螢幕：只顯示表單。
- 不使用漸層。
- 不使用過大的主視覺區塊。
- 不使用功能卡片。
- 不使用需要大量捲動的版面。

保持版面簡潔且專業。

## 實作

使用 Clerk 的 `dark` 主題，以 `ClerkProvider` 包住根 layout。

使用 Clerk 元件建立登入與註冊頁面。

在專案根目錄使用 `proxy.ts`，不要使用 `middleware.ts`。

使用既有的登入與註冊環境變數定義公開路由；其他路由預設全部保護。

更新 `/`：

- 已驗證使用者重新導向至 `/editor`。
- 未驗證使用者重新導向至 `/sign-in`。

在編輯器導覽列右側加入 Clerk 內建的 `UserButton`，供使用者進行個人資料設定與登出。

保留 Clerk 預設的使用者選單與個人資料流程，不要重建或大幅自訂 Clerk 的內部實作。

使用既有的 Clerk 環境變數，不要重新命名或創造新的變數。

## 依賴套件

安裝：`@clerk/ui`。

## 完成後檢查

- 根目錄存在 `proxy.ts`。
- 除公開的身分驗證路徑外，所有路由都受到保護。
- 身分驗證頁面使用 CSS 變數，沒有寫死色彩。
- `ClerkProvider` 包住根 layout。
- `npm run build` 通過。
