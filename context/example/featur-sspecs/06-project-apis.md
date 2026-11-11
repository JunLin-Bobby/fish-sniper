# 06：專案 API

> Ghost AI 教學規格的繁體中文譯本，供參考；以下指示與檢查項目屬於原專案，不是 fish-sniper 的實作要求。
> [原始文件](https://github.com/adrianhajdin/ghost-ai/blob/main/context/feature-specs/06-project-apis.md) · 原始檔 blob SHA：`b7c6d168663095cec77cf2624e21c2d1db6425e6` · 譯於 2026-10-30

資料庫 schema 已準備好。此階段只建立後端專案 API 路由。

## 路由

建立以下 REST 端點：

- `GET /api/projects`：列出目前使用者的專案。
- `POST /api/projects`：建立專案。
- `PATCH /api/projects/[projectId]`：重新命名專案。
- `DELETE /api/projects/[projectId]`：刪除專案。

## 規則

使用已驗證的 Clerk 使用者 ID 作為 `ownerId`。

建立時：

- 未提供專案名稱時，預設為 `Untitled Project`。
- 使用 schema 現有的 ID 策略，不要加入循序 ID。

安全性：

- 未經身分驗證的請求回傳 `401`。
- 只有專案擁有者可以重新命名或刪除。
- 非擁有者執行修改時回傳 `403`。

本階段只處理後端，暫時不要接入 UI。

## 完成後檢查

- 列表／建立／重新命名／刪除路由均已建立。
- 重新命名與刪除會強制檢查擁有權。
- 正確處理 `401` 與 `403` 回應。
- `npm run build` 通過。
