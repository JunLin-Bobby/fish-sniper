# 05：Prisma 資料模型

> Ghost AI 教學規格的繁體中文譯本，供參考；以下指示與檢查項目屬於原專案，不是 fish-sniper 的實作要求。
> [原始文件](https://github.com/adrianhajdin/ghost-ai/blob/main/context/feature-specs/05-prisma.md) · 原始檔 blob SHA：`a1681954c21bdb6c0a299bd87fc0ed0bfa2b2df0` · 譯於 2026-10-30

Prisma 已經安裝。加入專案資料模型、Prisma client 單例及第一個 migration。

## 資料模型

建立 `prisma/models/project.prisma`。

加入 `Project`：

- 對應 Clerk 使用者的擁有者 ID。
- 名稱。
- 可選的說明。
- 狀態列舉：`DRAFT`、`ARCHIVED`。
- `canvasJsonPath`，供未來儲存畫布 Blob 使用。
- 時間戳記。
- 擁有者 ID 與建立日期的索引。

加入 `ProjectCollaborator`：

- 專案關聯，並設定級聯刪除。
- 協作者 email。
- 建立時間戳記。
- 專案／email 的唯一限制。
- email 與專案／日期的索引。

除非 Prisma 要求，否則不要加入額外欄位。

## Prisma Client

建立 `lib/prisma.ts`，作為有快取的單例。

依 `DATABASE_URL` 選擇連線方式：

- 若以 `prisma+postgres://` 開頭，使用 Accelerate。
- 否則直接使用 `@prisma/adapter-pg`。

開發環境將 client 快取在 `global` 上，以支援熱重載。

## Migration

執行 migration 並生成 client。

## 依賴套件

已安裝：

- `prisma`
- `@prisma/client`
- `@prisma/adapter-pg`
- `pg`

## 完成後檢查

- schema 包含兩個模型，且關聯與索引正確。
- `lib/prisma.ts` 匯出一個有快取的 Prisma instance。
- migration 成功執行。
- `npm run build` 通過。
