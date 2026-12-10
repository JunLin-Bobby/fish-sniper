# FishSniper v4 · UI 風格與各頁面元件視覺拆解手冊（方案 B）

這份文件說明最新版 [v4 互動設計稿](index.html) 改採 **方案 B：Clean Dark Mode + Light Glass（簡化版暗黑／亮白輕毛玻璃）** 後的設計邏輯，以及**每個頁面下所有元件的顏色、透明度層次、圓角／直角形狀與風格名稱**。

> **本輪重大更新**：
> 1. **全面移除現代擬物（Skeuomorphism）與柔光浮雕（Neumorphism）**：拿掉所有深內凹陰影（`inset`）、金屬倒角與立體反光條，回到輕盈、易維護的扁平半透明層次。
> 2. **解鎖邊角自由度**：不再強制所有元素用大膠囊，改依結構分為 **貼邊直角外框（`0px`）**、**現代俐落卡片（`14–16px`）**、**技術感微圓角控制項（`8–10px`）** 與 **語意圓點／標籤（`50%` / `999px`）**。
> 3. **維持色系紀律**：全站僅用黑／白／灰／銀／綠／冰青（**嚴格禁用黃、粉、紫、橘、紅**）。

---

## 一、本次 UI 採用的核心風格（白話效果說明）

| UI 風格名稱 | 視覺特徵與 CSS 做法 | 在 v4 裡看起來是什麼效果？ |
| --- | --- | --- |
| **Clean Dark / Light Glassmorphism**<br>（簡化版輕毛玻璃） | 半透明底色 ＋ `backdrop-filter: blur(20px) saturate(135%)` ＋ 極細 `1px` 邊框（**無厚重 3D 陰影或白光金屬邊**） | 卡片像一塊乾淨俐落的半透明磨砂壓克力板，微微透出背後的極光與等深線，不厚重也不單調。 |
| **Flat Translucent Layering**<br>（扁平透明階梯層次） | 不靠擬物凹凸陰影區分區塊，而是直接用 3 階透明度疊層：<br>`底層極光背景 → 半透明卡片 → 內層小格 rgba(255,255,255,0.04)`（Hover 升至 `0.08`） | 類似 Linear、Raycast 或 Apple Weather 的現代極簡手感：乾淨、輕快、Tailwind 極容易實作（如 `bg-white/5`、`hover:bg-white/10`）。 |
| **Subtle Aurora Mesh + Bathymetric Backdrop**<br>（微極光漸層＋水深等高線底紋） | 深暗／冰白基底疊加兩組低強度徑向漸層（`10–15%` 透明度）＋ `4–7%` 透明度曲線等深線 SVG | 解決實心單色過於平淡的問題，但光暈極度克制，不會搶走實拍魚獲照片的焦點。 |
| **True Black OLED Mode**<br>（純黑極簡模式：`oled-crisp`） | `#000000` 純黑基底 ＋ 無投影卡片 ＋ 銳利 `1px` 細框 | 夜間釣魚看手機不刺眼且省電，高對比俐落感。 |
| **Architectural Corner Hierarchy**<br>（建築感邊角層次） | 外圍系統導覽列貼齊螢幕採 `0px` 直角；卡片 `14–16px`；按鈕與輸入框 `8–10px`；僅狀態標籤／圖釘用圓形 | 比「全部元素都做圓膠囊」更有專業工具的銳利感與結構紀律。 |

---

## 二、三套輕玻璃主題色票對照表

| 主題預設 | 頁面基底漸層（`--bg-canvas-grad`） | 導覽外框（`--surface-chrome`） | 卡片表面（`--glass-panel`） | 內層區塊（`--surface-sub`） | 主操作綠（`--green`） | 輔助冰青（`--cyan`） | 主文字（`--ink`） |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1. 暗夜輕玻璃 (`dark-glass`)**<br>黑主綠輔（預設） | `#060E13 → #03070A → #050C10` ＋ 翠綠 `12%`／冰青 `10%` 徑向極光 | `rgba(6, 13, 18, 0.84)` ＋ `blur(20px)` | `rgba(14, 24, 30, 0.62)` ＋ `blur(20px)` | `rgba(255, 255, 255, 0.04)`（Hover `0.08`） | `#2EE88A`（配 `#03140C` 深字） | `#38D6FF` | `#F2F8F6` |
| **2. 冰湖輕玻璃 (`light-glass`)**<br>白主綠輔 | `#F6FBFA → #E7F2F1 → #EFF7F5` ＋ 薄荷 `15%`／冰青 `13%` 柔光 | `rgba(250, 253, 253, 0.86)` ＋ `blur(20px)` | `rgba(255, 255, 255, 0.76)` ＋ `blur(20px)` | `rgba(11, 62, 72, 0.045)`（Hover `0.08`） | `#0C845C`（配 `#FFFFFF` 白字） | `#0A7490` | `#07222B` |
| **3. 純黑極簡 (`oled-crisp`)**<br>OLED 高對比 | `#000000 → #020506` ＋ 微弱翠綠 `7%` 頂光 | `rgba(4, 7, 9, 0.90)` ＋ `blur(18px)` | `rgba(14, 20, 23, 0.72)` ＋ 無投影 | `rgba(255, 255, 255, 0.045)`（Hover `0.09`） | `#2EE88A`（配 `#000F08` 深字） | `#42D9EC` | `#F7FBFA` |

---

## 三、各頁面與元件完整視覺拆解

---

### 0. 全域外框與導覽系統（Global Shell & Navbar）

#### A. 全域背景底層（`body` ＋ `.ambient-field`）
- **顏色／漸層**：兩組低飽和徑向極光（翠綠＋冰青）疊於深黑藍／冰湖白斜向漸層之上，背景疊一張 `4%–7%` 透明度曲線等深線 SVG。
- **形狀**：滿版無邊界背景。
- **UI 風格**：`Subtle Aurora Mesh + Bathymetric Backdrop`。

#### B. 桌面左側固定導覽列（Desktop Sidebar：`.desktop-sidebar`）
- **外框容器**：
  - **顏色／漸層**：`--surface-chrome` 半透明毛玻璃（`blur(20px)`）＋ 右側 `1px` 極細分隔線（`--border`）。
  - **形狀**：**`0px` 直角**，頂天立地貼齊螢幕左側（寬 `224px`，窄桌面 `192px`），不浪費外緣空間。
  - **UI 風格**：`Flush Frosted Sidebar`。
- **品牌 Logo 框（`.brand-logo-wrap`）**：
  - **顏色**：純白襯底躍魚 Logo ＋ `1px` 亮綠邊框（無重光暈）。
  - **形狀**：`34×34px` 微圓角方形（`border-radius: 9px`）。
  - **UI 風格**：`Clean Brand Mark`。
- **主操作按鈕「`+ 新增魚獲`」（`.btn.primary`）**：
  - **顏色**：純淨高對比實色主綠（`#2EE88A` / `#0C845C`），Hover 切換亮一階（`--green-hover`），**無立體高光條或光暈陰影**。
  - **形狀**：現代微圓角矩形（`border-radius: 10px`），高度 `44px`。
  - **UI 風格**：`Clean Modern Flat CTA`。
- **導覽項目（`.nav-link`）**：
  - **顏色**：未選透明底＋次要字色（`--muted`）；Hover 亮起 `4%` 透明微霧；選中態套用 `13%` 翠綠半透明底（`--green-tint`）＋ `1px` 翠綠細框（`--border-strong`）。
  - **形狀**：微圓角矩形（`border-radius: 10px`）。
  - **UI 風格**：`Flat Translucent Nav Item`。
- **底部工具區（風格鈕 `.style-pill-btn`、帳號鈕 `.avatar-chip`、語言鈕 `.lang-btn`）**：
  - **顏色**：統一使用第一階透明薄層（`--surface-sub`）＋ `1px` 細框（**無內凹陰影**）；頭像圓點為實色主綠。
  - **形狀**：三者皆為 `10px` 微圓角矩形，頭像內部圓徽為 `50%` 正圓。
  - **UI 風格**：`Flat Translucent Utility Controls`。

#### C. 手機頂部導覽列（`.topbar`）與底部五項導覽列（`.bottom-dock`）
- **外框容器**：
  - **顏色**：`--surface-chrome` 半透明毛玻璃 ＋ 單側 `1px` 細分隔線（頂欄底線、底欄頂線）。
  - **形狀**：**`0px` 直角滿寬貼邊**（底部保留 `safe-area-inset-bottom` 安全區），內部 5 個分頁鍵為 `8px` 微圓角。
  - **UI 風格**：`Edge-to-Edge Frosted App Bars`。

#### D. 風格切換選單（`.style-popover`）與帳號選單（`.account-menu`）
- **顏色**：高密度毛玻璃（`--glass-strong` ＋ `blur(24px)`）＋ `1px` 亮綠外框 ＋ 柔和浮層投影。
- **形狀**：面板 `14px` 圓角、單項列 `10px` 圓角、色票預覽塊 `7px` 微圓角方塊。
- **UI 風格**：`Clean Glass Popover`。

---

### 1. 登入頁（Login Screen）

- **中央登入卡（`.login-card.surface-card`）**：`--glass-panel` 輕毛玻璃 ＋ `16px` 圓角。
- **Logo 徽章（`.login-logo`）**：`84×84px`，`18px` 圓角方徽＋ `1px` 綠框。
- **Google 登入鈕（`.google-btn`）**：純白底＋深墨青字＋ `10px` 圓角（`Clean Flat Button`）。
- **語言切換分段器（`.segmented`）**：`10px` 圓角透明底軌＋ `7px` 實色主綠選中塊。

---

### 2. 首頁總覽（`#home` Overview）

#### A. 天氣卡片（`.weather-deck.surface-card`）
- **外層卡片**：輕毛玻璃（`--glass-panel`）＋ `1px` 細框 ＋ `16px` 圓角（`Clean Glass Bento Card`）。
- **地點按鈕（`.location-pill`）**：`--surface-sub` 透明薄層＋冰青定位針＋ `10px` 圓角。
- **7 日預報快切列（`.day-chip`）**：`8px` 微圓角小標籤，選中態轉 `13%` 翠綠透明底＋綠框。
- **氣溫大字（`.degrees`）**：`60px` 純淨實色主文字（`--ink`）等寬數字（移除誇張金屬文字漸層，閱讀更銳利）。
- **迷你天氣儀表盒（`.weather-dial`）**：`10px` 透明薄層盒內放一顆淡青半透明圓球（`--cyan-soft` ＋ `1px` 冰青框）與翠綠迷你折線。
- **三格環境數據（`.metric-well`：降雨／風速／氣壓）**：`10px` 圓角、`--surface-sub` 扁平半透明層＋ `1px` 細框（**完全移除擬物深內凹陰影**）。

#### B. AI 當日策略卡（`.brief-card.surface-card`）
- **外層卡片**：右上角疊一道極輕微的翠綠光暈於毛玻璃上，右下角為 `9%` 透明度極簡線條浮水印，`16px` 圓角（`Ambient Glass Card`）。
- **策略標籤（`.pill`）**：唯一保留 `999px` 全圓角膠囊的語意徽章。
- **柔綠行動鈕（`.btn.soft-green`）**：`10px` 圓角、`--green-tint` 半透明綠底＋綠框。

#### C. 最近實拍魚獲（`.portrait-catch-strip` → `.portrait-card`）
- **版型**：電腦端 3 欄並排直立卡；手機端橫向滑動故事卡（`scroll-snap`）。
- **卡片外觀**：固定手機適配 **直立 `3:4` 比例**，`14px` 俐落圓角外框；上方浮動 `999px` 暗色毛玻璃釣法膠囊；底部為 `10px` 微圓角暗色毛玻璃資訊條（`rgba(4,12,16,0.72)` ＋ `blur(14px)`），搭配 `#82FFC4` 薄荷綠體長數字。
- **UI 風格**：`Crisp Portrait Media Card + Frosted Caption Overlay`。

#### D. 常去水域卡（`.mini-waters-card`）與裝備摘要卡（`.gear-snapshot-card`）
- **水域項目列（`.water-row-btn`）**：`10px` 圓角透明薄層橫列＋ `7px` 微圓角水域縮圖＋ `999px` 計數膠囊。
- **裝備展示窗（`.gear-art-well`）與規格標籤（`.gear-spec-pills`）**：`10px` 透明薄層展示窗（無內凹陰影）＋ `6px` 俐落微圓角規格小塊。

---

### 3. 釣魚地圖頁（`#map` Fishing Map）

- **地圖主畫布（`.map-stage`）**：`16px` 圓角外框裁切等高線水域底圖。
- **左上水域標籤（`.water-badge-overlay`）**：`8px` 微圓角暗色毛玻璃方標籤（固定左上不與圖釘重疊）。
- **魚獲編號圖釘（`.map-pin`）**：`40×40px` 正圓（`50%`），未選為深底冰青框，選中態轉實色主綠＋白框＋微光圈。
- **右上縮放鈕（`.map-floating-tools`）**：`10px` 微圓角毛玻璃方鈕（`44×44px`）。
- **底部署名條（`.map-attribution-pill`）**：**`0px` 直角滿寬貼底條**（高 `40px`、`rgba(5,13,18,0.90)` ＋ 頂部 `1px` 細線），簡潔俐落。
- **定位迷霧遮罩（`.map-fog-overlay` ＋ `.map-fog-card`）**：`blur(16px)` 霧面層 ＋ `16px` 圓角高密度毛玻璃卡片。
- **右側／下方檢視欄（`.map-inspector`）**：`16px` 毛玻璃卡片內含 `12px` 圓角 `3:4` 魚獲照 ＋ 三格扁平透明數據塊（`8px` 圓角）。

---

### 4. 魚獲紀錄頁（`#logs` Catch Journal）

- **分段篩選器（`.segmented`）**：`10px` 透明底軌 ＋ `7px` 實色主綠滑塊。
- **搜尋框（`.search-capsule`）**：`10px` 微圓角透明薄層框，聚焦時邊框變亮綠。
- **魚獲相簿網格（`.journal-gallery`）**：電腦 4 欄／筆電 3 欄／手機 2 欄，統一使用 `14px` 圓角的 `3:4` 直立實拍卡。

---

### 5. 裝備組合頁（`#gear` Gear Bench）

- **裝備卡片（`.gear-card`）**：`16px` 圓角輕毛玻璃卡 ＋ `10px` SVG 展示窗 ＋ `2×2` 扁平透明規格格（`8px` 圓角）＋ `10px` 柔綠按鈕。
- **新增裝備卡（`.add-gear-card`）**：`16px` 圓角透明薄層 ＋ `1px` 翠綠虛線框。

---

### 6. AI 策略室頁（`#ai` AI Strategy Studio）

- **對話卡片（`.chat-card`）**：`16px` 圓角毛玻璃卡；AI 氣泡 `14px` 圓角（左下角 `4px` 微尖角）、使用者翠綠氣泡（右下角 `4px` 微尖角）；快速提問鈕為 `8px` 微圓角；底部輸入框 `10px` 圓角＋ `10px` 主綠送出方鈕。
- **參考資料機架（`.context-rack`）**：`10px` 圓角透明薄層列 ＋ 扁平極簡 `999px` 撥桿開關（`.switch-input`，無陰影）。

---

### 7. 共用彈窗系統（Dialogs & Mobile Fullscreen Sheets）

- **彈窗容器（`dialog` / `.catch-portrait-dialog`）**：
  - **電腦版（`≥ 480px`）**：`16px` 俐落圓角置中實底卡片（魚獲專用 `420px` 寬），搭配 `blur(8px)` 深色遮罩。
  - **手機版（`< 480px`）**：**`0px` 直角原生滿版全螢幕（`100% × 100dvh`）**，表頭與底列黏附並保留安全區，最大化手機填表與看圖空間。
- **魚獲詳情與表單內部元件**：
  - **`3:4` 照片舞台（`.portrait-stage`）**：`12px` 圓角直立相框；右上 `−` 與右側 `+` 鈕為 `10px` 圓角方鈕（`44×44px`），右下「完整原圖」為 `8px` 暗毛玻璃鈕。
  - **分區卡片（`.zone-card`）**：`12px` 圓角，交錯使用 `--glass-panel` 與 `--surface-sub` 兩階透明度自然分區。
  - **表單輸入與 26 種官方魚種 Combobox**：`8px` 圓角透明輸入框 ＋ `10px` 圓角毛玻璃下拉選單（選項 `6px` 圓角）。
  - **警示與刪除按鈕（`.btn.caution` / `.btn.caution-solid`）**：`10px` 圓角、高對比石墨／冰銀底色 ＋ 三角警告圖示與明確文字（無紅／橘／粉）。
  - **逐時天氣彈窗**：`10px` 圓角捲動表格 ＋ 翠綠氣溫線與冰青氣壓線雙折線圖。
