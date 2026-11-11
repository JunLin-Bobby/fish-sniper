# 系統架構背景

> **Ghost AI 教學參考譯本（繁體中文）**：下列技術選型、路徑與架構約束屬於 Ghost AI 原專案，不代表 fish-sniper 的現有架構或已採用規則。
> 來源：[adrianhajdin/ghost-ai — architecture-context.md](https://github.com/adrianhajdin/ghost-ai/blob/main/context/architecture-context.md) · 分支：`main` · 原始檔 blob SHA：`1b462bd2c726ea4fdb1443077db7e63cce92aa26` · 翻譯日期：2026-10-30。

## 技術堆疊

| 層級 | 技術 | 職責 |
| --- | --- | --- |
| 框架 | Next.js 16 + TypeScript | 具有伺服器端／用戶端邊界的全端應用程式 |
| UI | Tailwind + shadcn/ui | 元件組合與樣式 |
| 身分驗證 | Clerk | 使用者身分與路由保護 |
| 資料庫 | Prisma + PostgreSQL | 關聯式中繼資料：專案、協作者、規格文件及任務執行紀錄 |
| 畫布 | Liveblocks + React Flow | 即時協作畫布、在線狀態與游標 |
| 背景任務 | Trigger.dev | 可持續執行並具復原能力的 AI 生成工作流程 |
| 產出檔案儲存 | Vercel Blob | 畫布快照與生成的 Markdown 規格文件 |

## 系統邊界

- `app/api`：經身分驗證的請求處理器，負責輸入驗證、擁有權檢查、觸發任務與持久化。
- `trigger`：長時間執行的背景工作，負責 AI 設計生成與規格生成。
- `lib`：共用基礎設施，包含 Prisma client、存取控制輔助函式與工具函式。
- `components`：UI 組合，包含畫布介面、側邊欄、對話框及互動元素。
- `prisma`：資料庫結構與生成的 client 輸出。
- `data`：舊有的本地目錄，不再用於存放新的產出檔案。

## 儲存模型

- **資料庫**：中繼資料、擁有權、關聯與任務執行紀錄。
- **Vercel Blob**：生成的產出檔案；畫布快照位於 `canvas/{projectId}.json`，規格文件位於 `specs/{projectId}/{specId}.md`。
- 專案紀錄、規格紀錄與任務執行紀錄存放在 PostgreSQL。
- 畫布內容與 Markdown 輸出存放在 Vercel Blob，並由該處讀取。
- Blob URL 存放在資料庫欄位（`canvasJsonPath`、`filePath`）中，作為產出檔案的參照。

## 身分驗證與協作模型

- 每個專案只有一位擁有者，以 Clerk user ID 識別。
- 專案可加入其他協作者。
- 只有通過身分驗證的使用者才能存取受保護路由。
- 只有擁有者或協作者可以修改專案資源。
- 必須先驗證專案成員資格，才能核發 Liveblocks room token。

## 起始系統設計範本

- 預先建立的範本以靜態畫布快照形式存放在程式碼庫中。
- 使用者匯入範本時，將範本載入目前使用中的 Liveblocks room。
- 可以在建立畫布時匯入，也可以在編輯器內隨時匯入。
- 範本資料與使用者建立的畫布內容，採用相同的節點／連線結構。
- 範本不需要獨立的資料庫紀錄；匯入時依範本 ID 取得對應內容。

## AI 生成模型

### 設計生成

- 輸入：使用者提示詞、專案背景與目前畫布狀態。
- 執行：透過 Trigger.dev 的持久化背景任務。
- 輸出：結構化的節點與連線更新，寫入共用的 Liveblocks room。

### 規格生成

- 輸入：目前畫布圖結構與專案背景。
- 執行：透過 Trigger.dev 的持久化背景任務。
- 輸出：Markdown 技術規格文件，儲存到檔案系統，並在資料庫中與專案建立關聯。

## 不變條件

1. 請求處理器不執行長時間的 AI 工作；這些工作應由背景任務負責。
2. 中繼資料與大型生成檔案分屬不同儲存層。
3. 每個資料修改邊界都必須強制執行身分驗證與擁有權檢查。
4. 只有需要瀏覽器互動或即時狀態時，才使用用戶端元件。
5. 使用者建立的畫布內容與匯入範本，必須維持一致的資料結構。

---

**譯者註（不屬於原文）**：原文「儲存模型」指定 Vercel Blob，但「規格生成」仍寫檔案系統；`canvasJsonPath` 也與進度紀錄後來改名的 `canvasBlobUrl` 不一致。此處保留原文，方便檢視文件同步問題。
