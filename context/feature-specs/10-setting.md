# 設定頁與語系管理

提供集中式的個人設定工作區（`#settings`），取消全站各處的即時中英文切換按鈕，改由設定頁內明確變更、確認儲存並重新載入頁面套用；同時將中英文語系字典改為按需動態載入，預設語言固定為繁體中文（`zh-TW`），並提供個人資訊（唯讀 Email、可編輯使用者名稱）管理。
規劃基準：2026-12-21。導覽與帳號選單沿用 [02 導覽列](02-navbar.md) 與 [06 儀表板版面](06-dashboard-layout.md)，AI 語系連動見 [09-a AI 當日策略](08-ai-agent/09-a-ai-daily-brief.md) 與 [09-b AI 策略聊天室](08-ai-agent/09-b-ai-chat-workspace.md)。本文件狀態為「已實作（前後端單元測試與建置通過）」。

## 目標與狀態

- **已實作**：新增 `#settings` 偏好設定頁作為全站唯一的語言與個人資料設定入口，並移除原有散落於導覽列、彈窗、登入頁與 OAuth 回調頁的 4 處即時語言切換按鈕。
- **第一版範圍**：
  - 設定頁專屬左側導覽列（桌面含「返回主頁」與「帳號設定 → 偏好設定」；手機為頂部子列，底部導覽維持 5 個工作區）。
  - 個人資訊區塊：唯讀不可更改的 `Email` 與可編輯的 `使用者名稱`（透過 `PATCH /api/v1/me` 寫回 `public.users.display_name`）。
  - 語言區塊：對齊個人資訊欄寬的 `介面語言` 下拉選單（`繁體中文 (zh-TW)`／`English (en)`）與「儲存」按鈕，預設固定繁體中文、明確確認重整套用、以及語系字典動態 `import()` 懶載入。
- **後續版本預留**：帳號跨裝置語系偏好同步、外觀主題偏好、預設釣法／常用單位（`cm`/`in`、`g`/`oz`）與通知設定，皆於本設定頁左側導覽與偏好設定區塊向下擴充。

## 使用流程

1. 使用者首次造訪網站（未曾設定語言）時，不論瀏覽器系統語言為何，全站一律以**繁體中文（`zh-TW`）**啟動，且僅載入 `zh-TW` 語系 chunk。
2. 未登入的登入頁、OAuth 回調頁，以及登入後的頂部列、側欄與所有彈窗，均不顯示即時語言切換按鈕。
3. 使用者登入後點擊左下角／右上角的**帳號頭像選單**，選取「**設定**」進入 `#settings`（桌面自動切換為設定專屬左側欄，含「返回主頁」與「偏好設定」）。
4. 在「個人資訊」區塊可檢視唯讀 `Email` 並修改 `使用者名稱`，點擊「儲存」呼叫 `PATCH /api/v1/me` 立即更新並同步帳號顯示名稱。
5. 在「語言」區塊透過 `介面語言` 下拉選單選擇目標語言（此時僅更新表單暫存值，**不即時切換畫面文字**）。
6. 點擊「儲存」開啟確認彈窗（列出 `目前語系 → 目標語系` 並說明將重新整理頁面）；確認後寫入 `localStorage` 並執行 `window.location.reload()`，重載後僅載入目標語言模組，使儀表板、天氣、魚獲與 AI 策略頁以一致語系初始化。
7. 若未變更內容，「儲存」維持停用；若存在未完成的魚獲照片提交，確認彈窗會提醒並停用重整按鈕避免中斷上傳。

---

## 前端規格

### 入口與導覽規則

- **唯一入口位置**：放在既有帳號選單內（[TacticalShell.tsx](../../frontend/src/dashboard/components/TacticalShell.tsx) 的桌面側欄帳號選單與手機頂部頭像選單），位於「登出」上方，點擊切換至 `#settings`。
- **設定頁專屬左側導覽列**：桌面進入 `#settings` 時左側欄切換為設定專用導覽（頂部品牌 + `← 返回主頁` + `帳號設定` 分組與單一 `偏好設定` 項目）；手機（`< 960px`）於設定頁頂部提供 `← 返回主頁` 與 `偏好設定` 子列。
- **不增加底部導覽第 6 顆按鈕**：手機底部導覽列維持現有 5 個主要工作區（`mainDashboardSections`：主選單、地圖、紀錄、裝備、策略），避免 320px–390px 窄螢幕擠壓觸控面積。
- **路由與狀態**：[useDashboardNavigation.ts](../../frontend/src/dashboard/hooks/useDashboardNavigation.ts) 支援 `'settings'` 工作區（`#settings`）。

### 移除原有即時語言切換按鈕（全站 4 處）

以下 4 處原有的即時語系切換按鈕均已移除，不再提供未經確認的即時跳切入口：

| 移除位置 | 處理方式 |
| --- | --- |
| `frontend/src/dashboard/components/TacticalShell.tsx` | 移除頂部／側欄的 `language-button` 即時切換按鈕。 |
| `frontend/src/dashboard/components/WorkspaceDialog.tsx` | 移除共用彈窗表頭右側的 `dialog-language` 切換按鈕。 |
| `frontend/src/auth/pages/SignInPage.tsx` | 移除登入頁右上角 `<LanguageSwitcher segmented />`。 |
| `frontend/src/auth/pages/GoogleOAuthCallbackPage.tsx` | 移除 OAuth 回調頁右上角 `<LanguageSwitcher />`。 |

- 並已移除不再被引用的 `frontend/src/i18n/LanguageSwitcher.tsx` 與單體 `frontend/src/i18n/translations.ts`。

### 設定頁版面與儲存確認互動

- **版面層級**：沿用 v4 純黑極簡毛玻璃卡片（`panel-card settings-group-card`），桌面單欄置中上限 `740px`，所有表單列統一採用 `minmax(140px, 220px) minmax(0, 1fr)` 雙欄對齊，使 `Email`、`使用者名稱` 與 `介面語言` 下拉選單的左緣與寬度完全一致；手機（`<= 560px`）折疊為單欄滿寬。
- **個人資訊卡片（`個人資訊`）**：
  - `Email`：唯讀停用輸入欄並附鎖頭圖示（不可修改）。
  - `使用者名稱`：可編輯文字欄（上限 40 字元）；卡片底部右側提供「儲存」按鈕（未修改、空白或儲存中時停用），儲存後呼叫 `PATCH /api/v1/me` 並同步更新帳號選單顯示名稱。
- **語言設定卡片（`語言`）**：
  - 左欄標籤「介面語言」、右欄單一 `<select>` 下拉選單（`繁體中文 (zh-TW)`、`English (en)`，採自訂 SVG 箭頭固定右內距 `12px`），卡片底部右側提供「儲存」按鈕（未修改時停用）。
  - 點擊「儲存」開啟共用 `WorkspaceDialog` 確認彈窗，顯示 `目前語系 → 目標語系` 與重新整理提示；確認後呼叫 `saveLanguagePreference()` 寫入 `localStorage['fishsniper.language']` 並執行 `window.location.reload()`。
  - 若瀏覽器封鎖 `localStorage` 導致無法寫入，於彈窗內顯示明確錯誤提示並阻止重整；若存在未解決的魚獲提交（`submission.unresolved`），提示並停用確認重整按鈕。

### 預設語言與動態懶載入架構（i18n 重構）

- **預設語系改為固定 `zh-TW`**：
  - `readInitialLanguage()` 優先讀取 `localStorage['fishsniper.language']`（僅接受 `'zh-TW'` 或 `'en'`）；若無儲存值、值無效或 `localStorage` 不可用，一律回傳 **`'zh-TW'`**。
- **動態 `import()` 懶載入（首次只載入單一語系）**：
  - 拆分為 `frontend/src/i18n/locales/zh-TW.ts`（匯出 `TranslationSchema`）與 `frontend/src/i18n/locales/en.ts`（以 `TranslationSchema` 維持編譯期鍵名一致）。
  - `frontend/src/i18n/config.ts` 匯出 `initAppI18n(): Promise<AppLanguage>`，透過 Vite 動態 `import()` 只載入目前語系那一份 chunk；`frontend/src/main.tsx` 於掛載 `<App />` 前先 `await initAppI18n()`。

### 前端實作位置

| 位置 | 職責 |
| --- | --- |
| `frontend/src/i18n/locales/zh-TW.ts` | 繁體中文字典與基準型別 `TranslationSchema`。 |
| `frontend/src/i18n/locales/en.ts` | 英文字典（與 `TranslationSchema` 編譯期鍵名對齊）。 |
| `frontend/src/i18n/config.ts` | 預設固定 `zh-TW`、`saveLanguagePreference()` 與動態 `import()` 懶載入初始化 `initAppI18n()`。 |
| `frontend/src/main.tsx` | 啟動前等待 `initAppI18n()` 完成再掛載 React App。 |
| `frontend/src/settings/components/SettingsWorkspace.tsx` | `#settings` 偏好設定頁 UI、個人資訊更新、語言選單與確認重整彈窗。 |
| `frontend/src/settings/settings.css` | 偏好設定雙欄表單、下拉選單與確認彈窗樣式。 |
| `frontend/src/users/api/userApi.ts` & `useCurrentUser.ts` | `PATCH /api/v1/me` 呼叫與本地使用者狀態同步。 |
| `frontend/src/dashboard/hooks/useDashboardNavigation.ts` | 區分 5 個主導覽分頁（`mainDashboardSections`）並支援 `'settings'`（`#settings`）。 |
| `frontend/src/dashboard/components/TacticalShell.tsx` | 移除即時語言鈕；帳號選單加入「設定」入口；進入 `#settings` 切換為設定專屬左側欄。 |
| `frontend/src/dashboard/components/WorkspaceDialog.tsx` | 移除彈窗表頭的即時語言切換鈕。 |
| `frontend/src/auth/pages/SignInPage.tsx` & `GoogleOAuthCallbackPage.tsx` | 移除未登入頁的 `<LanguageSwitcher />`。 |
| `frontend/src/dashboard/pages/DashboardPage.tsx` | 掛載 `activeSection === 'settings'` 對應的 `<SettingsWorkspace />`。 |

---

## 後端規格

- **個人顯示名稱更新（`PATCH /api/v1/me`）**：
  - 請求格式（`UpdateCurrentUserRequest`）：僅允許 `{ "display_name": string }`（自動去除頭尾空白，長度 `1–40` 字元，`extra="forbid"` 禁止夾帶 `email` 等不可變更欄位）。
  - 身分驗證與授權：透過 `CurrentUserDependency` 驗證 Bearer token，僅更新該 `current_user.id` 對應的 `public.users.display_name` 與 `updated_at`，回傳 `CurrentUserResponse`。
  - 實作位置：`backend/app/users/schemas.py`、`backend/app/users/supabase_repository.py`、`backend/app/users/router.py`。
- **語言偏好**：第一版僅保存於前端瀏覽器 `localStorage`，既有 API（包含 `/api/v1/ai/daily-brief`、`/api/v1/ai/chat/stream`）原本即由請求參數 `locale` 傳入，重整後自動套用新語系。

---

## 完成檢查

- 全站 4 處原有即時語言切換按鈕（頂部／側欄、彈窗表頭、登入頁、OAuth 回調頁）皆已移除；`LanguageSwitcher.tsx` 與單體 `translations.ts` 已刪除。
- `readInitialLanguage()` 於無儲存值、無效值或儲存受限時皆回傳 `'zh-TW'`；`zh-TW` 與 `en` 字典鍵名完全對齊。
- Vite 建置產物將 `zh-TW` 與 `en` 各自切為獨立 chunk，首次載入繁體中文頁不會下載英文語系檔。
- `PATCH /api/v1/me` 通過 repository 與 router 單元測試（驗證空白、超長與額外欄位拒絕 422）。
- `cd backend && .venv/bin/ruff check app tests && .venv/bin/pytest -q` 與 `cd frontend && npm test && npm run build` 通過。

## 待確認

- 未來是否要在此設定頁納入外觀主題切換（如 `oled-crisp`／`dark-glass`／`light-glass`）或釣魚單位偏好（公制／英制）。
- Google 登入 upsert（`find_or_create_google_user`）是否應在既有帳號已自訂 `display_name` 時避免以 Google 預設名稱覆寫（留待後續認證補強確認）。
