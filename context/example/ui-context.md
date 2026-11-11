# UI 設計背景

> **Ghost AI 教學參考譯本（繁體中文）**：下列色彩、元件及版面規則屬於 Ghost AI 原專案，尚未採用為 fish-sniper 的 UI 規範；本地既有的 `UI_STYLE.md` 仍保留原內容。
> 來源：[adrianhajdin/ghost-ai — ui-context.md](https://github.com/adrianhajdin/ghost-ai/blob/main/context/ui-context.md) · 分支：`main` · 原始檔 blob SHA：`3d4b99d3758a49bf9d646d39d528b33705803efc` · 翻譯日期：2026-10-30。

## 主題

僅支援深色，不提供淺色模式。視覺語言是一個深色的技術工作空間：接近黑色的背景、具有層次的表面，以及用於互動元素的鮮明強調色。

所有色彩都在 `globals.css` 中定義為 CSS 自訂屬性，並透過 `@theme inline` 對應至 Tailwind token。元件必須使用這些 token，不可寫死十六進位色碼，也不可直接使用 `zinc-*` 這類 Tailwind 色彩類別。

| 用途 | CSS 變數 | 十六進位色碼／數值 |
| --- | --- | --- |
| 頁面背景 | `--bg-base` | `#080809` |
| 表面 | `--bg-surface` | `#111114` |
| 浮起的表面 | `--bg-elevated` | `#18181c` |
| 次要表面 | `--bg-subtle` | `#1e1e23` |
| 預設邊框 | `--border-default` | `#2a2a30` |
| 次要邊框 | `--border-subtle` | `#3a3a42` |
| 主要文字 | `--text-primary` | `#f0f0f4` |
| 次要文字 | `--text-secondary` | `#c0c0cc` |
| 弱化文字 | `--text-muted` | `#808090` |
| 淡化文字 | `--text-faint` | `#505060` |
| 品牌強調色 | `--accent-primary` | `#00c8d4`（青色） |
| 品牌淡色 | `--accent-primary-dim` | `rgba(0, 200, 212, 0.12)` |
| AI 強調色 | `--accent-ai` | `#6457f9`（靛紫色） |
| AI 文字 | `--accent-ai-text` | `#8b82ff` |
| 錯誤 | `--state-error` | `#ff4d4f` |
| 成功 | `--state-success` | `#34d399` |
| 警告 | `--state-warning` | `#fbbf24` |

Tailwind 工具類別名稱對應到這些變數。使用 `bg-base`、`bg-surface`、`text-copy-primary`、`text-copy-muted`、`border-surface-border`、`text-brand`、`bg-accent-dim` 等類別。

## 字型

| 用途 | 字型 | CSS 變數 |
| --- | --- | --- |
| UI 文字 | Geist Sans | `--font-geist-sans` |
| 程式碼／等寬文字 | Geist Mono | `--font-geist-mono` |

兩種字型均透過 `next/font/google` 載入，並以 CSS 變數套用在 `<html>` 元素上。基礎 `body` 使用 Geist Sans，並套用 `antialiased`。

## 圓角

圓角隨表面層次增加：內部元素較小，外層容器較大。

| 情境 | 類別 |
| --- | --- |
| 行內／小型 UI | `rounded-xl` |
| 卡片／面板 | `rounded-2xl` |
| 互動視窗／覆蓋層 | `rounded-3xl` |

## 畫布

### 節點配色

共定義八組配色。每組包含深色節點填色與對比鮮明的文字色，針對深色畫布的可讀性調整。在 `types/canvas.ts` 中定義為 `NODE_COLORS`。

| 節點填色 | 文字顏色 | 特性 |
| --- | --- | --- |
| `#1F1F1F` | `#EDEDED` | 中性深色（預設） |
| `#10233D` | `#52A8FF` | 藍色 |
| `#2E1938` | `#BF7AF0` | 紫色 |
| `#331B00` | `#FF990A` | 橘色 |
| `#3C1618` | `#FF6166` | 紅色 |
| `#3A1726` | `#F75F8F` | 粉紅色 |
| `#0F2E18` | `#62C073` | 綠色 |
| `#062822` | `#0AC7B4` | 藍綠色 |

預設節點填色為 `#1F1F1F`，文字色為 `#EDEDED`。

### 連線樣式

採用帶箭頭標記的 smooth-step 路徑。預設連線色為 `#f8fafc`。線條較細，在視覺上比節點次要。

### 節點形狀

支援六種形狀，在 `types/canvas.ts` 中定義為 `NODE_SHAPES`。複雜形狀（菱形、六角形、圓柱）使用行內 SVG 繪製，不使用 CSS 邊框。

- `rectangle`：預設的通用節點。
- `diamond`：決策／閘道。
- `circle`：事件／端點。
- `pill`：服務／流程。
- `cylinder`：資料庫／儲存。
- `hexagon`：外部系統／邊界。

### 連接控制點

小型白色圓形控制點，預設隱藏，滑鼠停留在節點上時顯示。節點的上、下、左、右四邊都有控制點。

### 畫布背景

使用 React Flow 的 `<Background>` 元件。畫布採用基底背景色。

## 元件庫

以 Tailwind 搭配 shadcn/ui，不另建自訂設計系統。元件位於 `components/ui/`。使用 `shadcn` CLI 新增元件，不要從零自行撰寫。

## 版面模式

- 編輯器工作空間：滿版視窗配置；左側是浮動覆蓋式側邊欄，中央是畫布，右側是滑入式 AI 側邊欄。
- 側邊欄：浮動覆蓋層，採用深色半透明背景與細緻邊框。
- 互動視窗與對話框：置中的覆蓋層、`rounded-3xl` 圓角、深色背景，搭配背景模糊效果。
- 導覽列：位於頂端，採用深色背景與底部邊框。

## 圖示

使用 Lucide React。僅使用描邊式圖示，不使用填滿版本。尺寸：行內圖示用 `h-4 w-4`，按鈕圖示用 `h-5 w-5`，空白狀態的功能圖示用 `h-8 w-8`。
