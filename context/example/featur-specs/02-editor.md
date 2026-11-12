# 02：編輯器介面框架

> Ghost AI 教學規格的繁體中文譯本，供參考；以下指示與檢查項目屬於原專案，不是 fish-sniper 的實作要求。
> [原始文件](https://github.com/adrianhajdin/ghost-ai/blob/main/context/feature-specs/02-editor.md) · 原始檔 blob SHA：`aad307ff573d386bda8fae82aeb9f98b6d5d1c07` · 譯於 2026-10-30

我們需要包圍每個編輯器畫面的基礎介面元件：頂端導覽列與左側側邊欄外框。之後的每個章節都會重用並擴充它們。

### 編輯器導覽列

建立 `components/editor/editor-navbar.tsx`。

需求：

- 固定高度的頂端導覽列。
- 分為左、中、右三個區域。
- 左側區域包含側邊欄切換按鈕。
- 根據側邊欄狀態使用 `PanelLeftOpen`／`PanelLeftClose` 圖示。
- 右側區域暫時留空。
- 深色背景搭配細緻的底部邊框。

### 專案側邊欄

建立 `components/editor/project-sidebar.tsx`。

需求：

- 側邊欄應浮在編輯器畫布上方。
- 開啟時不應推動頁面內容。
- 從左側滑入。
- 接收 `isOpen` 與 `onClose` props。
- 標頭包含 `Projects`（專案）標題及關閉按鈕。
- 使用 shadcn `Tabs`：
  - `My Projects`（我的專案）。
  - `Shared`（共享專案）。
- 兩個分頁都顯示空白狀態的預留內容。
- 底部放置全寬的 `New Project`（新增專案）按鈕，附 `Plus` 圖示。

### 對話框模式

對話框樣式使用 `globals.css` 中既有的色彩 token。

支援：

- 標題。
- 說明文字。
- 底部操作按鈕。

暫時不要建立實際的對話框。

### 完成後檢查

- 新元件編譯時沒有 TypeScript 錯誤。
- 沒有 lint 錯誤。
- 對話框模式已準備好供後續使用。
