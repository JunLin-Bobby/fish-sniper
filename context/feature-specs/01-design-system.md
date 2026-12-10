# FishSniper 設計系統

## 目標與狀態

- 目標是讓各工作區重用相同的基礎元件、色彩與互動狀態，減少開發新畫面時重寫樣式。
- 全域色彩與字型由 `frontend/src/index.css` 管理。登入與工作區共用 shadcn/ui 的 `Button`、`Input` 與 `Card` 樣式，彈窗仍由 `WorkspaceDialog` 管理。
- 已在 React、Vite 與 Tailwind CSS 專案導入基礎元件。第一批從 `LocationPicker` 開始，並在魚獲表單與全天逐時表採用共用元件。
- 採用規劃以 `frontend/src` 實際掛載的畫面為準，涵蓋登入、OAuth 回呼、五個工作區及共用彈窗。

## 首批使用流程

1. 從首頁天氣卡開啟地點選擇，或在釣魚地圖略過定位後開啟城市搜尋。
2. 使用共用輸入欄填入地名，按 Enter 或點搜尋按鈕送出。
3. 顯示搜尋中、搜尋結果、無結果或失敗狀態。選擇結果後回到原本的天氣或地圖流程。

## 元件採用順序

各功能規格定義對應位置與驗收。 [shadcn/ui 官方元件目錄](https://ui.shadcn.com/docs/components)

| 階段 | 元件 | 用途與範圍 |
| --- | --- | --- |
| 首批已導入 | `Button`、`Input` | 首頁天氣及地圖手動瀏覽共用的 `LocationPicker` |
| 已擴展 | `Button`、`Input`、`Card`、`Field`、`Label`、`Textarea`、`Native Select`、`Table` | [導覽與登入](02-navbar.md)、[首頁與工作區](06-dashboard-layout.md)、[魚獲搜尋與表單](04-catch-logs.md)、[逐時預報](03-weather.md)、[地圖操作及摘要](07-fishing-map.md) |
| 依流程評估 | `Popover`、`Toggle Group`、`Combobox`、`Collapsible`、`Chart`、`Dialog`、`Aspect Ratio`、`Alert`、`Spinner` | 帳號面板、固定選項、魚種搜尋、趨勢圖、彈窗、照片與提交提示。各自用既有操作流程驗收 |

頁面網格、工作區路由、手機底部導覽、天氣資料、照片處理和 Mapbox 地圖操作仍由現有功能模組負責。共用元件承接控制項的外觀、語意與基本互動。

## 共用規則

- 將 shadcn/ui 匯入的元件放在 `frontend/src/components/ui/`。頁面用元件提供的樣式選項與 `className` 組合版面和狀態。
- 由 `index.css` 將 shadcn 的主色、前景、表面與邊框對應到 v4 純黑極簡（`oled-crisp`）`--fs-*` 變數。卡片採輕毛玻璃（`rounded-2xl`、`backdrop-blur-[18px]`），按鈕採 `10px` 圓角平面層級，輸入控制項採半透明 `--fs-sub` 底色與 1px 細邊框，無擬物內陰影。色彩用途及可及性基準見 [UI 規範](../ui-context.md)。
- 通用圖示按實際需求使用 `lucide-react`。釣獲位置圖釘的外觀與操作見 [釣魚地圖](07-fishing-map.md#ui-與操作規則)。
- 透過排列、分組與視覺層級表達關係，省略重複副標籤與描述。保留表單標籤、錯誤訊息與只有圖示的按鈕所需的可及名稱。 [UI 指導原則](../AGENTS.md#ui-指導原則)
- 地點查詢及選取行為由 `LocationPicker` 負責。資料與授權規則見 [天氣預報](03-weather.md) 和 [釣魚地圖](07-fishing-map.md)。
- 其餘共用元件依實際頁面需求加入。共用彈窗的焦點、響應式版面與操作規則由 [儀表板規格](06-dashboard-layout.md#共用彈窗與回饋) 定義。
- 以現有版面為視覺基準。元件的預設內距、顏色與層級須配合既有設計。新增元件時保留原生表單語意、可及名稱及錯誤對應。

## 實作位置

| 位置 | 用途 |
| --- | --- |
| `frontend/components.json` | 設定 shadcn 產生元件的位置與 CSS 來源 |
| `frontend/src/components/ui/` | 共用按鈕、面板、輸入欄位與表格 |
| `frontend/src/index.css` | 集中管理主題及 shadcn 色彩對應 |
| `frontend/src/lib/utils.ts` | 提供共用 `cn()`，合併元件預設與呼叫端傳入的 Tailwind 類別 |
| `frontend/src/weather/components/LocationPicker.tsx` | 在既有地點搜尋流程使用共用元件 |

## 完成檢查

- 兩個入口都使用相同的共用搜尋控制項。前端建置通過。
- `cn()` 能保留不同用途的類別，並讓呼叫端覆寫衝突的 Tailwind 內距，例如 `px-2` 覆寫預設 `px-4`。
- 在 320px、390px 與桌面寬度下檢查繁中與英文。主操作使用品牌綠，輸入欄使用現有深色與邊框，長文字可換行。
- 搜尋輸入欄有可及名稱。Tab 焦點可辨識，Enter 可送出表單，搜尋中、空結果和失敗狀態皆有回饋。檢查 44 × 44 CSS px 觸控基準。
