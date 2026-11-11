# FishSniper UI 規範

介面採深色釣魚儀表板，重點是快速讀取天氣、清楚填表與綠色主操作。
內容基準：2026-10-30 的前端實作。文字整理：2026-11-02。

## 樣式來源

- 全域字型、背景與色彩：`frontend/src/index.css`。
- 響應式版面：`frontend/src/dashboard/dashboard.css`。
- Header、帳號選單與外框：`frontend/src/dashboard/components/TacticalShell.tsx`。
- 功能元件放在各功能目錄，目前沒有共用的 `components/ui/` 元件庫。

只有深色主題。字型使用 Fira Sans，中文或載入失敗時退回系統字型。
背景保留低強度光暈與網格，面板採深色、細邊框。
常用圓角：外框 `rounded-2xl`、卡片與欄位 `rounded-xl`、按鈕 `rounded-lg`。

## 共用色彩

| Token | 值 | 用途 |
| --- | --- | --- |
| `--fs-bg` | `#020617` | 基底背景 |
| `--fs-ink` | `#f8fafc` | 主要文字 |
| `--fs-muted` | `#94a3b8` | 次要文字 |
| `--fs-faint` | `#64748b` | 輔助資訊 |
| `--fs-line` | `rgba(255,255,255,0.13)` | 細邊框 |
| `--fs-panel` | `rgba(7,13,25,0.78)` | 面板 |
| `--fs-green` | `#3dff8a` | 主操作、焦點與品牌 |
| `--fs-green-soft` | `#9bffd0` | 選取狀態與柔和綠色文字 |
| `--fs-cyan` | `#38d6ff` | 氣壓與冷色資料 |
| `--fs-amber` | `#fbbf24` | 警告 |

新增樣式優先重用 token，例如 `bg-(--fs-panel)`、`text-(--fs-muted)`。
現有程式仍混用 Tailwind 色彩與固定色碼，尚未全部集中。
錯誤使用清楚的紅色文字；刪除等操作須有文字說明，不能只靠顏色。

## Dashboard 版面

最大寬度 1,440px，最窄以 320px 為基線，桌面斷點為 1,024px。

| 區域 | 桌面 | 手機 |
| --- | --- | --- |
| Header | 黏附頂端，含品牌、導覽、語言與帳號 | 一般頂部 Header，含品牌、語言與帳號 |
| 常用導覽 | Header 內：概覽／釣點／策略／紀錄 | 固定底部四個入口，預留安全區與內容底距 |
| 地點與日期 | 內容頂部，全寬 | 內容頂部 |
| 主要內容 | 左：摘要 → 天氣 → 地圖；右：策略，欄比約 1.85:1 | 摘要 → 策略 → 天氣 → 地圖 |
| 魚獲 | 下方跨兩欄 | 地圖下方 |

導覽連到同一首頁的區塊。動態量測 Header 高度，跳轉時不遮住標題。
摘要缺少資料時，其餘區塊仍可正常顯示。
探索 HTML、舊報告頁與 Excalidraw 的視覺設定不取代目前產品規範。

## 功能互動

- 天氣順序、表格與曲線規則見 [天氣規格](feature-specs/01-weather.md)。
- 魚種選單、必填欄位與刪除確認見 [魚獲規格](feature-specs/02-catch-logs.md)。
- 照片入口、時間帶入與提交狀態見 [照片規格](feature-specs/03-photo-submission.md)。
- 地圖與 AI 預覽須標示未提供，相關操作停用，規則見 [策略工作空間](feature-specs/04-strategy-workspace.md)。

## 雙語

- 產品文案集中在 `frontend/src/i18n/translations.ts`，新增時同時補 `en` 與 `zhTW`。
- 動態值使用插值；日期、數字與魚種名稱依語言顯示。
- 語言只改變顯示，不改變 enum、UUID 或儲存的時間點。
- 首次依瀏覽器語言；手動偏好存 localStorage，並同步文件 `lang`。
- 進度與錯誤使用可理解的文案，不顯示 DB 狀態、attempt ID、例外類別或供應商原始錯誤。

## 可用性與完成檢查

- 欄位有可見標籤，必填與錯誤都有文字說明。
- 控制項可點高度至少約 44px，底部導覽目前為 48px。
- 選單支援方向鍵、Enter、Escape、Tab 與中文輸入法；組字確認不能誤送表單。
- 載入與成功使用適當的 `role="status"`／live region，錯誤使用 `role="alert"`。
- 展開區塊、帳號選單、刪除確認與焦點提示都支援鍵盤操作。
- 優先使用原生 button、details、input；圖示沿用行內 SVG，裝飾圖示對輔助閱讀器隱藏。
- 資料表提供文字或標籤，不只靠圖示與顏色。
- 檢查 320px、390px、桌面、雙語、長文字與錯誤狀態；只允許表格內橫向捲動。
