# FishSniper 文件入口

這裡記錄產品背景、開發規則與功能規格。先讀總覽，再按任務選讀。
內容基準為 2026-10-30；文件結構與文字於 2026-11-02 整理。
2026-12-06 完成 v4 純黑極簡（`oled-crisp`）UI 迭代；實作狀態依專案概覽，實際驗證見 [v4 驗證紀錄](validation/v4.md)（歷史見 [v2.2 驗證紀錄](validation/v2.2.md)）。

## 開始閱讀

1. [project-overview.md](project-overview.md)：產品目標與目前功能狀態。
2. [ai-workflow-rules.md](ai-workflow-rules.md)：如何開始、實作、驗證與交接。
3. 從下表選擇本次任務需要的文件。

| 任務 | 文件 |
| --- | --- |
| 設定環境、套用 migration 或執行測試 | [local-development.md](local-development.md) |
| 調整模組、資料流或儲存 | [architecture-context.md](architecture-context.md) |
| 修改程式或測試 | [code-standards.md](code-standards.md) |
| 調整共用視覺、版面或雙語 | [ui-context.md](ui-context.md) |
| 導入或擴充共用 UI 元件 | [01-design-system.md](feature-specs/01-design-system.md) |
| 修改導覽、全域新增、語言或帳號入口 | [02-navbar.md](feature-specs/02-navbar.md) |
| 修改天氣功能 | [03-weather.md](feature-specs/03-weather.md) |
| 修改魚獲欄位或魚種 | [04-catch-logs.md](feature-specs/04-catch-logs.md) |
| 修改照片或提交恢復 | [05-photo-submission.md](feature-specs/05-photo-submission.md) |
| 修改儀表板或規劃釣魚地圖、裝備與 AI 介面 | [06-dashboard-layout.md](feature-specs/06-dashboard-layout.md) |
| 規劃釣魚地圖、選點與魚獲位置 | [07-fishing-map.md](feature-specs/07-fishing-map.md) |
| 比對本輪 UI 目標 | [v4 互動稿](ui-exploration/v4/README.md)（純黑極簡）；其他版本見 [探索入口](ui-exploration/README.md) |
| 批量探索首頁配色 | [首頁模板與 12 組配色指南](ui-exploration/palette-study/design-generate-guide.md) |
| 新增或改寫文件 | [documentation-standards.md](documentation-standards.md) |

## 維護方式

- 主文件維護全域背景與規則，功能特有的欄位、例外與驗收放 `feature-specs/`。
- 同一條規則只完整寫在一處，其他文件用連結引導。
- 功能狀態維護在 [project-overview.md](project-overview.md)，不另設 FishSniper `progress-tracker.md`。
- 完成檢查是驗收要求；實際測試與部署結果在任務交接時記錄。
- 新需求或實作改變時，更新負責的文件。

若文件與程式不同，先確認預期行為與實際行為的差異。
需求依最新明確產品決策，現況依程式與 migrations，再修正對應文件。

## 範例與歷史

- [README-GHOST-AI-REFERENCE.md](example/README-GHOST-AI-REFERENCE.md) 與 `example/featur-specs/`：教學參考。
- `example/archive/`：FishSniper 歷史 review 與設計紀錄，精確細節須對照目前程式。
- 舊 `UI_STYLE.md` 入口已不存在，共用規則見 [ui-context.md](ui-context.md)。
- `ui-exploration/`、`*.excalidraw`：探索稿與架構圖。
- `favicon_io/`：圖示素材。

範例與歷史紀錄不作為新增需求或現行指令。
