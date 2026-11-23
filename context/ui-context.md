# FishSniper UI 規範

介面採深色釣魚儀表板，重點是快速讀取天氣、清楚填表與綠色主操作。
現況基準：2026-11-10 完成 v2.2 前端遷移；驗證範圍見 [迭代驗證紀錄](validation/v2.2.md)。

## 樣式來源

- 全域字型、背景與色彩：`frontend/src/index.css`。
- 響應式版面：`frontend/src/dashboard/dashboard.css`。
- Header、帳號選單與外框：`frontend/src/dashboard/components/TacticalShell.tsx`。
- 功能元件放在各功能目錄，目前沒有共用的 `components/ui/` 元件庫。

App 外框只有深色主題；釣魚地圖採 Mapbox Standard 官方 night 樣式，依[地圖規格](feature-specs/05-fishing-map.md#底圖選型與樣式)。字型優先使用本機 Fira Sans，未安裝時與中文回退系統字型，不請求外部字型。
背景保留低強度光暈與網格，面板採深色、細邊框。
常用圓角：外框 `rounded-2xl`、卡片與欄位 `rounded-xl`、按鈕 `rounded-lg`。

## 共用色彩

| Token | 值 | 用途 |
| --- | --- | --- |
| `--fs-bg` | `#020617` | 基底背景 |
| `--fs-ink` | `#f8fafc` | 主要文字 |
| `--fs-muted` | `#A2B1C5` | 次要文字 |
| `--fs-faint` | `#64748b` | 輔助資訊 |
| `--fs-line` | `rgba(255,255,255,0.13)` | 細邊框 |
| `--fs-panel` | `rgba(7,13,25,0.78)` | 面板 |
| `--fs-surface` | `#0B1424` | v2.2 表單、詳情與側面板的實色背景 |
| `--fs-green` | `#3dff8a` | 主操作、焦點與品牌 |
| `--fs-green-soft` | `#9bffd0` | 選取狀態與柔和綠色文字 |
| `--fs-cyan` | `#38d6ff` | 氣壓與冷色資料 |
| `--fs-amber` | `#fbbf24` | 警告 |

登入與工作區共用焦點外框。登入頁使用置中的深色卡片、綠色 FishSniper 標題和白色 Google 登入按鈕。天氣圖示沿用工作區的線條圖示。新增樣式優先重用 token，例如 `bg-(--fs-panel)`、`text-(--fs-muted)`。
現有程式仍混用 Tailwind 色彩與固定色碼，尚未全部集中。
錯誤使用清楚的紅色文字；刪除等操作須有文字說明，不能只靠顏色。

## Dashboard 版面

版面採用 [v2.2 互動稿](ui-exploration/v2.2/README.md)，以 320px 為最窄基線。
導覽使用 960px 斷點及五個工作區，取代原本的頂部四項導覽與首頁錨點。

- [導覽規格](feature-specs/00-navbar.md)：五個工作區、960px 導覽斷點、全域新增、語言與帳號。
- [版面規格](feature-specs/04-dashboard-layout.md)：首頁排列、700px 內容堆疊、480px 全螢幕彈窗、尺寸及動效。
- v2.2 的 HTML／CSS／最終渲染提供視覺依據；功能規則、真實資料及可靠性依 `feature-specs/`，不照搬草稿固定資料。

字型優先使用本機 Fira Sans，再回退系統無襯線與中文字型；目標版面不依賴外部字型請求。

## 功能互動

- 天氣順序、表格與曲線規則見 [天氣規格](feature-specs/01-weather.md)。
- 魚種選單、必填欄位與刪除確認見 [魚獲規格](feature-specs/02-catch-logs.md)。
- 照片入口、時間帶入與提交狀態見 [照片規格](feature-specs/03-photo-submission.md)。
- 釣魚地圖的定位入口、開圖範圍與照片候選選點見 [地圖規格](feature-specs/05-fishing-map.md)。裝備與 AI 的預覽操作依 [版面邊界](feature-specs/04-dashboard-layout.md#其他工作區與本輪邊界) 以標題與功能狀態呈現。

## 雙語

- 產品文案集中在 `frontend/src/i18n/translations.ts`，新增時同時補 `en` 與 `zhTW`。
- 動態值使用插值；日期、數字與魚種名稱依語言顯示。
- 語言只改變顯示，不改變 enum、UUID 或儲存的時間點。
- 首次依瀏覽器語言；手動偏好存 localStorage，並同步文件 `lang`。
- 進度與錯誤使用可理解的文案，不顯示 DB 狀態、attempt ID、例外類別或供應商原始錯誤。

## 可用性與完成檢查

- 欄位有可見標籤，必填與錯誤都有文字說明。
- 操作控制項的觸控範圍至少 44 × 44 CSS px；固定導覽與安全區不得遮住內容及焦點。
- 選單支援方向鍵、Enter、Escape、Tab 與中文輸入法；組字確認不能誤送表單。
- 載入與成功使用適當的 `role="status"`／live region，錯誤使用 `role="alert"`。
- 展開區塊、帳號選單、刪除確認與焦點提示都支援鍵盤操作。
- 優先使用原生 button、details、input；圖示沿用行內 SVG，裝飾圖示對輔助閱讀器隱藏。
- 資料表提供文字或標籤，不只靠圖示與顏色。
- 一般文字與背景對比至少 4.5:1；資料圖形、焦點與選取狀態須清楚可辨，不能只靠顏色。
- 彈窗需有標題、焦點限制與關閉後焦點還原；載入、錯誤與成功狀態不搶走目前工作區焦點。
- 檢查 320px、390px、桌面、斷點兩側、雙語、長文字及錯誤狀態；只允許天氣表格與水域輪播內橫向捲動。
