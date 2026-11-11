# 程式碼規範

> **Ghost AI 教學參考譯本（繁體中文）**：本文件保留 Ghost AI 的技術與規則，供學習與比較；尚未採用為 fish-sniper 的程式碼規範。
> 來源：[adrianhajdin/ghost-ai — code-standards.md](https://github.com/adrianhajdin/ghost-ai/blob/main/context/code-standards.md) · 分支：`main` · 原始檔 blob SHA：`c642042c94cc14b2670b1a9a7469ba075503cb18` · 翻譯日期：2026-10-30。

## 通用原則

- 模組應保持小巧，且只負責單一用途。
- 修正根本原因，不要層層堆疊權宜解法。
- 不要在同一個元件或路由中混合無關的職責。
- 遵守 `architecture-context.md` 定義的系統邊界。

## TypeScript

- 整個專案必須啟用嚴格模式。
- 避免使用 `any`；改用明確的介面或範圍精確的型別。
- 在系統邊界驗證未知的外部輸入，再信任其內容。
- 使用 `interface` 定義物件契約。

## Next.js

- 預設使用 React Server Components。
- 只有元件需要瀏覽器互動、hooks 或即時狀態時，才加入 `"use client"`。
- 路由處理器應專注於單一職責。
- 長時間執行的工作應放在背景任務，不要放在請求處理器中。

## 樣式

- 使用 `globals.css` 定義的 CSS 自訂屬性設計 token，不要直接使用 `zinc-*` 之類的 Tailwind 色彩類別，也不要寫死十六進位色碼。
- 透過對應的 Tailwind 工具類別使用 token，例如 `bg-base`、`text-copy-primary`、`border-surface-border`、`text-brand`。
- 維持圓角級距：小元素使用 `rounded-xl`，卡片使用 `rounded-2xl`，互動視窗使用 `rounded-3xl`。

## API 路由

- 執行任何邏輯前，先驗證並解析請求輸入。
- 進行任何資料修改前，先強制執行身分驗證與專案擁有權檢查。
- 回傳一致、可預期的回應結構。
- 路由處理器保持精簡，將複雜邏輯移至共用模組或背景任務。

## 資料與儲存

- 專案中繼資料與關聯，透過 Prisma 儲存在 PostgreSQL。
- 畫布快照與生成的規格文件存放在 Vercel Blob；Prisma 僅儲存 Blob URL 參照。
- 不要直接把大型生成內容存入資料庫。
- 任務執行紀錄是正式的關聯式資料；核發任何 token 前，都必須先驗證擁有權及 run ID。

## 檔案組織

- `lib/`：共用基礎設施，例如 Prisma client、身分驗證輔助函式與工具函式。
- `trigger/`：所有持久化背景任務與 AI 工作流程。
- `components/`：僅負責 UI 組合，不包含業務邏輯。
- `app/api/`：處理身分驗證、任務觸發與持久化的路由處理器。
- 依檔案承擔的職責命名，不要依使用的技術命名。
