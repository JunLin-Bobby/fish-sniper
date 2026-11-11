# 01：設計系統

> Ghost AI 教學規格的繁體中文譯本，供參考；以下指示與檢查項目屬於原專案，不是 fish-sniper 的實作要求。
> [原始文件](https://github.com/adrianhajdin/ghost-ai/blob/main/context/feature-specs/01-design-system.md) · 原始檔 blob SHA：`d67e271ebaf405fd882a56b54a40a5e24826564e` · 譯於 2026-10-30

開始前先閱讀 `AGENTS.md`。

我們要加入設計系統與基礎 UI 元件。

安裝並設定 `shadcn/ui`。

加入以下 shadcn 元件：

- Button
- Card
- Dialog
- Input
- Tabs
- Textarea
- ScrollArea

安裝完成後，不要修改自動生成的 `components/ui/*` 檔案。

另外安裝 `lucide-react`。

建立 `lib/utils.ts`，其中包含可重複使用的 `cn()` 輔助函式，用來合併 Tailwind 類別。

確保所有元件符合 `globals.css` 中既有的深色主題。

### 完成後檢查

- 所有元件都能無錯誤地匯入。
- `cn()` 能正確運作。
- 不會出現預設的淺色樣式。
