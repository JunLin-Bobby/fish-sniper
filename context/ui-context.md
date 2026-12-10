# FishSniper UI 規範

介面採 **v4 純黑極簡（`oled-crisp`）** 暗色輕毛玻璃風格，重點是高對比、快速讀取天氣、直覺填表與翡翠綠主操作。
現況基準：2026-12-06 完成 v4 純黑極簡前端迭代；驗證範圍見 [v4 迭代驗證紀錄](validation/v4.md)（前版紀錄見 [v2.2 驗證紀錄](validation/v2.2.md)）。

## 樣式來源

- 全域字型、背景與色彩：`frontend/src/index.css`。
- 響應式版面、導覽與 3:4 魚獲卡：`frontend/src/dashboard/dashboard.css`。
- 左側導覽、手機頂部列、帳號選單與外框：`frontend/src/dashboard/components/TacticalShell.tsx`。
- 功能元件放在各功能目錄，shadcn/ui 基礎元件集中在 `frontend/src/components/ui/`，主題色由 `index.css` 對應到 `--fs-*`。
- 共用元件的導入範圍與流程見 [設計系統規格](feature-specs/01-design-system.md)。

App 外框採純黑極簡暗色主題（無擬物內陰影與金屬光澤）；釣魚地圖採 Mapbox Standard 官方 night 樣式，依[地圖規格](feature-specs/07-fishing-map.md#底圖選型與樣式)。字型優先使用本機 Fira Sans，未安裝時與中文回退系統字型，不請求外部字型。
背景以純黑 `#000000` 搭配極低強度左上翡翠光暈與柔和曲線等高線紋理取代舊 48px 網格。
圓角層級：滿版系統殼層（桌面側欄、手機頂底列、`< 480px` 全螢幕彈窗）為 `0px`；玻璃卡片與桌面彈窗為 `16px`（`rounded-2xl`）；3:4 魚獲卡為 `14px`；按鈕、導覽與指標格為 `8–10px`；狀態膠囊與頭像為 `999px`／`50%`。

## 共用色彩（v4 純黑極簡 `oled-crisp`）

配色嚴格維持黑、深岩灰、白、翡翠綠、薄荷綠與冰河青（不使用黃、粉、紫、橙、紅）。

| Token | 值 | 用途 |
| --- | --- | --- |
| `--fs-bg` | `#000000` | 純黑基底背景 |
| `--fs-surface` | `#090e11` | 彈窗與下拉等實色背景 |
| `--fs-chrome` | `rgba(4, 7, 9, 0.90)` | 側欄與手機頂底列霧面殼層 |
| `--fs-panel` | `rgba(14, 20, 23, 0.72)` | 輕毛玻璃卡片面板（搭配 `blur(18px)`） |
| `--fs-glass-strong` | `rgba(10, 15, 18, 0.95)` | 彈窗固定表頭／底列與浮層選單 |
| `--fs-sub` | `rgba(255, 255, 255, 0.045)` | 次層指標格、按鈕、輸入欄與分區底色 |
| `--fs-ink` | `#f7fbfa` | 主要文字 |
| `--fs-muted` | `#98aeb4` | 次要文字 |
| `--fs-faint` | `#677d84` | 輔助資訊 |
| `--fs-line` | `rgba(255, 255, 255, 0.12)` | 1px 細邊框 |
| `--fs-line-control` | `rgba(255, 255, 255, 0.22)` | 控制項邊框 |
| `--fs-green` | `#2ee88a` | 主操作、選中控制項、氣溫曲線與焦點 |
| `--fs-green-soft` | `#9cffd2` | 選取狀態與柔和綠色文字 |
| `--fs-green-tint` | `rgba(46, 232, 138, 0.14)` | 導覽與次要綠底 |
| `--fs-green-line` | `rgba(46, 232, 138, 0.42)` | 強調邊框 |
| `--fs-cyan` | `#42d9ec` | 氣壓曲線、天氣圖示球與冷色資料 |
| `--fs-danger` | `#e2f1f4` | 高對比冰灰警示／刪除文字（搭配 `--fs-danger-bg` 與明確文字確認，不使用紅／橙色） |

登入與工作區共用焦點外框。登入頁使用純黑背景、置中玻璃卡片、品牌水晶鱸魚標誌、綠色 FishSniper 標題和白色 Google 登入按鈕。天氣圖示沿用工作區的線條圖示。新增樣式優先重用 `--fs-*` token。
錯誤與刪除等操作採高對比冰灰警示區塊並提供明確文字說明，不能只靠顏色辨識。

## Dashboard 版面

版面採用 [v4 互動稿](ui-exploration/v4/README.md)（[風格拆解](ui-exploration/v4/STYLE-BREAKDOWN.md)）的純黑極簡樣式與結構，以 320px 為最窄基線。
導覽使用 960px 斷點及五個工作區。

- [導覽規格](feature-specs/02-navbar.md)：五個工作區、224px／192px 左側欄、960px 斷點、全域新增、語言與帳號。
- [版面規格](feature-specs/06-dashboard-layout.md)：首頁 1.3:1／1.65:1 排列、行動端橫向滑動最近魚獲、魚獲紀錄 4/3/2/1 欄直式卡片、480px 全螢幕彈窗、尺寸及動效。
- v4 的 HTML／CSS 提供視覺依據；功能規則、真實資料及可靠性依 `feature-specs/`，不照搬探索稿的示意資料或樣式切換面板。

字型優先使用本機 Fira Sans，再回退系統無襯線與中文字型；目標版面不依賴外部字型請求。

## 功能互動

- 天氣順序、表格與曲線規則見 [天氣規格](feature-specs/03-weather.md)。
- 魚種選單、必填欄位與刪除確認見 [魚獲規格](feature-specs/04-catch-logs.md)。
- 照片入口、時間帶入與提交狀態見 [照片規格](feature-specs/05-photo-submission.md)。
- 釣魚地圖的定位入口、開圖範圍與照片候選選點見 [地圖規格](feature-specs/07-fishing-map.md)。裝備與 AI 的預覽操作依 [版面邊界](feature-specs/06-dashboard-layout.md#其他工作區與本輪邊界) 以標題與功能狀態呈現。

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
- 檢查 320px、390px、桌面、斷點兩側、雙語、長文字及錯誤狀態；只允許天氣 7 日快選列、天氣表格與行動版最近魚獲卡片列內部橫向捲動。
