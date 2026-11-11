# FishSniper 文件入口

這裡記錄產品背景、開發規則與功能規格。先讀總覽，再按任務選讀。
內容基準為 2026-10-30；文件結構與文字於 2026-11-02 整理。

## 開始閱讀

1. [project-overview.md](project-overview.md)：產品目標與目前功能狀態。
2. [ai-workflow-rules.md](ai-workflow-rules.md)：如何開始、實作、驗證與交接。
3. 從下表選擇本次任務需要的文件。

| 任務 | 文件 |
| --- | --- |
| 調整模組、資料流或儲存 | [architecture-context.md](architecture-context.md) |
| 修改程式或測試 | [code-standards.md](code-standards.md) |
| 調整共用視覺、版面或雙語 | [ui-context.md](ui-context.md) |
| 修改天氣功能 | [01-weather.md](feature-specs/01-weather.md) |
| 修改魚獲欄位或魚種 | [02-catch-logs.md](feature-specs/02-catch-logs.md) |
| 修改照片或提交恢復 | [03-photo-submission.md](feature-specs/03-photo-submission.md) |
| 規劃地圖、裝備或 AI | [04-strategy-workspace.md](feature-specs/04-strategy-workspace.md) |
| 探索新版儀表板與導覽 | [版面需求](feature-specs/04-dashboard-layout.md)、[v1／v2／v3 互動探索稿](ui-exploration/README.md) |
| 批量探索首頁配色 | [首頁模板與 12 組配色指南](ui-exploration/design-generate-guide.md) |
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

- [README-GHOST-AI-REFERENCE.md](example/README-GHOST-AI-REFERENCE.md) 與 `example/featur-sspecs/`：教學參考。
- `example/archive/`：FishSniper 歷史 review 與設計紀錄，精確細節須對照目前程式。
- [UI_STYLE.md](UI_STYLE.md)：舊連結入口，導向現行 UI 規範。
- `ui-exploration/`、`*.excalidraw`：探索稿與架構圖。
- `favicon_io/`：圖示素材。

範例與歷史紀錄不作為新增需求或現行指令。
本機操作命令統一見專案根目錄的 [README.md](../README.md#docker-desktop)。
