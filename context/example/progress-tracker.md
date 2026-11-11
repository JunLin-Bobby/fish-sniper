# 開發進度追蹤

> **Ghost AI 教學參考譯本（繁體中文）**：以下階段、功能完成狀態、測試結果與版本，均為 Ghost AI 原文的歷史紀錄，並非 fish-sniper 的開發進度，也不表示本次已執行這些測試。下文要求更新文件的語句是原文翻譯。
> 來源：[adrianhajdin/ghost-ai — progress-tracker.md](https://github.com/adrianhajdin/ghost-ai/blob/main/context/progress-tracker.md) · 分支：`main` · 原始檔 blob SHA：`2031b6a2a904557e400bbcee28ac869dc4790f00` · 翻譯日期：2026-10-30。

當目前階段、進行中的功能或實作狀態改變時，更新本文件。

## 目前階段

- 功能 28（規格持久化與下載）：已完成。

## 目前目標

- 功能 29（待定）。

## 已完成

- **功能 01：設計系統**：已安裝 shadcn/ui 並完成 Tailwind v4 設定；在 `globals.css` 建立僅支援深色主題的 token；將 Button／Card／Dialog／Input／Tabs／Textarea／ScrollArea 元件加入 `components/ui/`；安裝 lucide-react；在 `lib/utils.ts` 建立 `cn()` 輔助函式。TypeScript 編譯無誤。

- **功能 02：編輯器周邊介面**：將 EditorNavbar（固定頂端導覽列，含 PanelLeftOpen／PanelLeftClose 切換）與 ProjectSidebar（固定覆蓋層、由左側滑入、Projects 標題與關閉按鈕、具有空白狀態的 My Projects／Shared 分頁、New Project 按鈕）加入 `components/editor/`。透過既有的 `components/ui/dialog.tsx` 確認對話框模式已就緒。TypeScript 與 ESLint 檢查無誤。

- **功能 03：身分驗證**：已安裝 `@clerk/ui`。ClerkProvider 包住根 layout，使用 `@clerk/ui/themes` 的深色主題，並以 CSS token 覆寫外觀變數，沒有寫死色彩。專案根目錄的 `proxy.ts` 使用 `clerkMiddleware` 與 `createRouteMatcher` 保護所有路由，僅排除 `/sign-in` 與 `/sign-up`（由 `NEXT_PUBLIC_CLERK_SIGN_IN_URL`／`NEXT_PUBLIC_CLERK_SIGN_UP_URL` 環境變數取得）。登入與註冊頁使用簡潔的雙欄配置：左欄放置標誌、標語及功能清單，行動裝置上隱藏；右欄放置置中的 Clerk 表單。`app/page.tsx` 將已驗證使用者重新導向 `/editor`，未驗證者導向 `/sign-in`。在 EditorNavbar 右側加入 UserButton。建立 `app/editor/page.tsx` 外框並管理側邊欄狀態。

- **功能 04：專案對話框**：`hooks/use-project-dialogs.ts` 管理對話框、表單、載入狀態與模擬專案資料（在本地狀態中執行 CRUD）。`components/editor/project-dialogs.tsx` 呈現建立（名稱與即時 slug 預覽）、重新命名（預填、自動聚焦、Enter 送出）及刪除（破壞性操作確認）對話框。ProjectSidebar 更新為專案清單，僅自己擁有的專案在滑鼠停留時顯示重新命名／刪除操作，共享專案不顯示這些操作，另加入行動裝置背景遮罩。`app/editor/page.tsx` 更新為置中首頁（標題、說明、New Project 按鈕），並接上建立對話框。TypeScript 與 ESLint 檢查無誤。

- **功能 05：Prisma 設定**：`prisma/models/project.prisma` 新增 Project（`ownerId`、`name`、可選的 `description`、狀態列舉 `DRAFT/ARCHIVED`、可選的 `canvasJsonPath`、時間戳記，以及 `ownerId`、`createdAt` 索引）和 ProjectCollaborator（`projectId` 級聯刪除、`email`、`createdAt`、專案／email 唯一限制，以及 email、專案／日期索引）。`lib/prisma.ts` 匯出使用 `@prisma/adapter-pg` 的快取 PrismaClient 單例。已將 migration `20260428095100_init` 套用至代管的 Prisma Postgres 資料庫。Client 生成至 `app/generated/prisma`。建置無誤。

- **功能 06：專案 API**：建立 `app/api/projects/route.ts`（GET 依 `ownerId` 列出專案，以 `createdAt` 遞減排序；POST 建立專案，預設名稱為 `"Untitled Project"`）與 `app/api/projects/[projectId]/route.ts`（PATCH 重新命名、DELETE 刪除）。透過 Clerk `auth()` 驗證；未登入回傳 401，非擁有者執行修改回傳 403，專案不存在回傳 404。建置無誤。

- **功能 07：接上編輯器首頁**：`app/editor/page.tsx` 改為伺服器元件，透過 `lib/projects.ts` 的 `getProjectsForUser()` 取得自己擁有的專案（依 `ownerId`）與共享專案（透過 ProjectCollaborator email 查詢）。EditorHomeClient（`components/editor/editor-home-client.tsx`）成為新的用戶端外框，接收序列化後的 ProjectRow 陣列。`hooks/use-project-actions.ts` 取代模擬 hook：建立時產生 `roomId`（slugify 加後綴），以自訂 `id` 欄位 POST 至 `/api/projects`，再導向 `/editor/[id]`；重新命名時發出 PATCH 並呼叫 `router.refresh()`；刪除時發出 DELETE，若刪除目前工作空間則導向 `/editor`，否則重新整理。POST API 更新為接受可選的 `id`。ProjectSidebar 分別接收 `ownedProjects`／`sharedProjects`，專案項目連至 `/editor/[id]`。ProjectDialogs 改用 useProjectActions 型別，slug 改名為 `roomId`。建置無誤。

- **功能 08：編輯器工作空間外框**：新增 `app/editor/[roomId]/page.tsx` 伺服器元件，使用 Next.js 16 非同步 params；未登入使用者導向 `/sign-in`，room 不存在或未獲授權則呈現 `components/editor/access-denied.tsx`。`lib/project-access.ts` 集中處理目前 Clerk 身分查詢（`userId` 與主要 email），以及依擁有者／協作者判斷專案存取權。`components/editor/editor-workspace-client.tsx` 呈現受保護的工作空間外框，包含專案導覽列、側邊欄目前 room 的醒目標示、畫布預留區及可切換的右側 AI 預留區。`components/editor/editor-navbar.tsx` 支援專案標題與分享／AI 操作；`components/editor/project-sidebar.tsx` 自動開啟目前 room 對應的分頁。`npm run lint` 與 `npm run build` 皆通過。

- **功能 09：分享對話框**：`app/api/projects/[projectId]/collaborators/route.ts` 新增協作者清單、邀請及移除端點；所有存取都需驗證身分，修改操作限擁有者。`lib/project-collaborators.ts` 以 Clerk Backend 使用者資料補足已儲存的協作者 email（顯示名稱與頭像），不新增本地使用者資料表，並將協作者 email 統一轉為小寫，確保儲存及共享專案查詢一致。`components/editor/project-share-dialog.tsx` 與 `hooks/use-project-share.ts` 新增從工作空間導覽列開啟的分享視窗，包含擁有者專用的邀請／移除／複製連結控制，以及協作者唯讀模式。`components/editor/editor-navbar.tsx` 與 `components/editor/editor-workspace-client.tsx` 將 Share 按鈕接入工作空間。`npm run lint` 與 `npm run build` 皆通過。

- **功能 10：Liveblocks 設定**：`liveblocks.config.ts` 更新 Presence（`cursor: {x,y}|null`、`isThinking: boolean`）與 UserMeta（`id`、`info: {name, avatar, color}`）。`lib/liveblocks.ts` 匯出延遲初始化且有快取的 Liveblocks Node client（`getLiveblocks()`），以及將使用者 ID 確定性對應至十色調色盤的 `getUserColor(userId)` 輔助函式。`app/api/liveblocks-auth/route.ts` 為 POST 端點，要求 Clerk 身分驗證，使用既有的 `userHasProjectAccess` 檢查專案存取權，透過 `getOrCreateRoom` 確保 room 存在（預設私有），並回傳具有完整存取權的 session token，以及由 Clerk 取得的姓名／頭像／顏色。已安裝 `@liveblocks/node`。`npm run build` 通過。

- **功能 11：基礎畫布**：`liveblocks.config.ts` 的 Storage 更新為 `{ nodes: LiveMap<string, LiveblocksNode<CanvasNode>>; edges: LiveMap<string, LiveblocksEdge<CanvasEdge>> }`。`types/canvas.ts` 定義 CanvasNodeData（`label`、`color`、`shape`）及具型別的 CanvasNode／CanvasEdge。`components/editor/canvas/canvas-room.tsx` 包裝 LiveblocksProvider、RoomProvider（initialPresence 為 `cursor:null/isThinking:false`，initialStorage 使用空的 node／edge map）及 ClientSideSuspense。`components/editor/canvas/canvas-editor.tsx` 使用 `useLiveblocksFlow` 並設定 `suspense:true`，呈現 ReactFlow，包含 `ConnectionMode.Loose`、`fitView`、點狀 Background 與 MiniMap。EditorWorkspaceClient 現在接收 `roomId` prop，並以 CanvasRoom 取代舊預留區。`npm run build` 通過。

- **功能 12：形狀面板**：`types/canvas.ts` 擴充 NODE_SHAPES（六種形狀）、NODE_COLORS（八組配色）、SHAPE_DEFAULTS（各形狀的寬高）。`canvas-node.tsx` 將 canvasNode 型別呈現為帶邊框的矩形，含置中標籤與四個連接控制點。`shape-panel.tsx` 為畫布底部中央的浮動膠囊形工具列，包含六個可拖曳形狀按鈕；拖曳資料為 JSON，包含形狀名稱與預設尺寸。`canvas-room.tsx` 以 ReactFlowProvider 包住 CanvasEditor，讓 `canvas-editor.tsx` 能使用 `useReactFlow`。`canvas-editor.tsx` 註冊 canvasNode，使用 `useReactFlow` 的 `screenToFlowPosition`，在放下時以 `useMutation` 將新節點寫入 Liveblocks storage，並在 ReactFlow 中呈現 ShapePanel。`npm run build` 通過。

- **功能 13：節點形狀繪製**：`canvas-node.tsx` 以各形狀專屬的繪製方式取代預留畫面：rectangle／pill／circle 使用 CSS `border-radius`；diamond／hexagon／cylinder 使用行內 SVG（polygon／ellipse），設定 `preserveAspectRatio="none"`，讓形狀隨節點尺寸縮放。一般狀態的邊框較淡（rgba 255,255,255,0.1），選取時較亮（rgba 255,255,255,0.35）。在節點根 div 加入 `group/node` 類別，控制滑鼠停留時顯示連接點。`shape-panel.tsx` 新增固定定位的拖曳預覽：對畫面外的 1px 元素呼叫 `setDragImage`，隱藏瀏覽器預設拖曳圖；`onDrag` 追蹤游標位置（略過結束時的 0,0 事件），`onDragEnd` 清除覆蓋層。`npm run build` 通過且無誤。

- **功能 14：節點縮放與行內標籤編輯**：`canvas-node.tsx` 加入來自 `@xyflow/react` 的 NodeResizer，選取時顯示，包含淡白色控制點（8px 圓形、`rgba(255,255,255,0.55)`）、虛線外框，並設定 `minWidth=60`、`minHeight=40`。行內標籤編輯：雙擊開啟覆蓋在節點上的 textarea（`nodrag nopan`、`absolute inset-0`、透明、`text-center`）；編輯時以 `visibility:hidden` 隱藏 label span 以維持版面；失焦或按 Escape 時，透過 `useMutation` 將新標籤寫入 `storage.get("flow").get("nodes").get(id)` 的 data LiveObject；textarea 在 mouseDown／pointerDown 呼叫 `stopPropagation`，避免觸發畫布拖曳或平移。`npm run build` 通過且無誤。

- **功能 15：節點色彩工具列**：CanvasNodeData 新增 `textColor?: string`。來自 `@xyflow/react` 的 NodeToolbar 在選取節點上方呈現浮動膠囊形工具列，包含 NODE_COLORS 的八個色票。每個 ColorSwatch 為 20px 圓形，附 `nodrag/nopan`；目前色票有彩色邊框（`pair.text`），滑鼠停留時顯示小範圍陰影光暈（`0 0 5px 2px`，33% 不透明度）。點擊色票執行 `updateNodeColor` mutation，同時設定 Liveblocks storage 中的 `color` 與 `textColor`。節點內所有文字（標籤與編輯覆蓋層）使用 `data.textColor ?? DEFAULT_TEXT`。`canvas-editor.tsx` 更新為建立節點時傳入 `textColor`。`npm run build` 通過且無誤。

- **功能 16：連線行為**：新增 CanvasEdgeData 介面（`label?: string`），CanvasEdge 更新為使用該介面。所有節點連接點改為 `type="source"`，讓任何連接點都能發起連線（`ConnectionMode.Loose` 允許任意端點相連）。建立 `canvas-edge.tsx`：以 `getSmoothStepPath` 產生直角轉折路徑，BaseEdge 支援淡／亮描邊轉換，以不可見的 20px 寬路徑方便滑鼠停留與點擊，並在路徑中點使用 EdgeLabelRenderer。雙擊連線或標籤開始行內編輯；自動調整寬度的輸入框於失焦／Enter／Escape 時以 `useMutation` 儲存。已儲存標籤顯示為膠囊形徽章；已選取但沒有標籤的連線顯示淡色提示。`canvas-editor.tsx` 使用自訂 `onConnect`，透過 `onEdgesChange` 建立帶有 ArrowClosed `markerEnd` 的 canvasEdge；設定 `connectionLineStyle` 與 `connectionLineType=SmoothStep`，維持預覽一致。`npm run build` 通過且無誤。

- **功能 17：畫布操作體驗**：移除 MiniMap。新增 `components/editor/canvas/canvas-controls.tsx`，為左下角浮動膠囊形工具列，提供縮小／符合視窗／放大（透過 `useReactFlow`）、細分隔線與復原／重做（透過 `@liveblocks/react` 的 `useUndo/useRedo/useCanUndo/useCanRedo`）；停用按鈕以 `opacity-30` 淡化。建立 `hooks/useKeyboardShortcuts.ts`，接收 ReactFlow instance 與 undo／redo 處理函式，監聽 window keydown，略過 INPUT／TEXTAREA／contentEditable 目標；支援 `+/=` 放大、`-` 縮小、`Cmd/Ctrl+Z` 復原、`Cmd/Ctrl+Shift+Z` 重做、`Cmd/Ctrl+Y` 重做。`npm run build` 通過且無誤。

- **功能 18：起始範本**：`components/editor/starter-templates.ts` 定義 CanvasTemplate 介面與 CANVAS_TEMPLATES 陣列，含三個範本（微服務架構、CI/CD Pipeline、事件驅動系統），使用共用畫布型別及 NODE_COLORS 調色盤。`components/editor/starter-templates-modal.tsx` 呈現三欄卡片網格 Dialog；每張卡片含輕量 SVG 預覽（依範圍縮放，連線以線條、節點以形狀顯示）、範本名稱／說明與 Import 按鈕。`canvas-editor.tsx` 接收 `pendingTemplate/onTemplateImported` props；由 `pendingTemplate` 觸發的 `useEffect` 透過 `onNodesChange/onEdgesChange` 清除目前節點／連線，再加入範本內容並呼叫 `fitView`。`canvas-room.tsx` 傳遞新增 props。`editor-workspace-client.tsx` 管理 `templatesOpen` 與 `pendingTemplate` 狀態、呈現 StarterTemplatesModal，並將 `onOpenTemplates` 傳給 EditorNavbar。`editor-navbar.tsx` 新增 LayoutTemplate 按鈕，在工作空間模式中與 Share／AI 並列。`npm run build` 通過且無誤。

- **功能 19：在線頭像與即時游標**：`liveblocks.config.ts` 的 Presence 型別更新（`isThinking` 改為 `thinking`）；`canvas-room.tsx` 的 initialPresence 同步更新。`components/editor/canvas/collaborator-avatars.tsx` 在畫布右上角呈現覆蓋層：從 `useOthers` 取得協作者並排除目前 Clerk 使用者，最多顯示五個頭像（照片，或以姓名縮寫替代、外環、重疊排列、`+N` 超額徽章）、僅有協作者時才顯示的分隔線，以及 Clerk UserButton。`components/editor/canvas/presence-cursors.tsx` 使用 `useOthers`、`useReactFlow` 的 `flowToScreenPosition` 與 `useViewport`（回應平移／縮放）呈現其他參與者的即時游標；每個游標為帶姓名徽章的彩色 SVG 指標。`canvas-editor.tsx` 接上 `useMyPresence`，在 `onMouseMove` 廣播游標位置（`screenToFlowPosition`），於 `onMouseLeave` 清除；在畫布容器內呈現 PresenceCursors 與 CollaboratorAvatars。編輯器首頁導覽列維持不變。`npm run build` 通過且無誤。

- **功能 20：AI 側邊欄外框**：建立獨立元件 `components/editor/ai-sidebar.tsx`，保留 `editor-workspace-client.tsx` 既有的浮動滑入行為（固定定位、`inset-y-3 right-3`、translate-x 動畫）。標頭包含 Bot 圖示、`"AI Workspace"` 標題、`"Collaborate with Ghost AI"` 副標與 X 關閉按鈕。兩個分頁（base-ui Tabs）為 AI Architect 與 Specs，使用 `data-active:bg-accent-ai` 顯示作用中樣式。AI Architect 分頁：可捲動空白狀態，含機器人圖示、說明及三個起始提示詞標籤（`bg-bg-subtle/text-accent-ai-text` 膠囊形）；對話串將使用者訊息靠右（`bg-accent-primary-dim`、`border-accent-primary/50`），助理訊息靠左（`bg-bg-elevated`、`border-border-subtle`）；textarea 自動調整高度（72px–160px），Enter 送出、Shift+Enter 換行；Send 按鈕使用 `bg-accent-ai`。Specs 分頁：Generate Spec 按鈕（`bg-accent-ai`）、靜態示範規格卡片（`bg-bg-elevated`、`border-border-subtle`），含 FileText 圖示、標題、摘要及停用的 Download 按鈕。`editor-workspace-client.tsx` 改為匯入 AiSidebar，移除行內 aside 與未使用的 imports。`npm run build` 通過且無誤。

- **功能 21：畫布自動儲存**：已安裝 `@vercel/blob`。`prisma/models/project.prisma` 將 `canvasJsonPath` 改名為 `canvasBlobUrl`；已套用 migration 並重新生成 Prisma client。`app/api/projects/[projectId]/canvas/route.ts`：GET 從 Prisma 取得專案的 `canvasBlobUrl`，再由 Vercel Blob 取得並回傳畫布 JSON；PUT 將畫布 JSON 上傳至 Vercel Blob（`canvas/{projectId}.json`，不加隨機後綴），並將回傳 URL 存入專案紀錄。`hooks/use-canvas-autosave.ts` 監看 nodes／edges，略過初次掛載的 render，使用 2 秒 debounce，PUT 至畫布路由，追蹤 saving／saved／error 狀態。`canvas-editor.tsx` 接收 `projectId` prop；掛載時若 Liveblocks room 為空則載入已儲存畫布（若 room 已有節點或連線則略過）；接上 useCanvasAutosave，呈現 SaveStatusIndicator（底部中央浮動膠囊形，idle 時隱藏）。`canvas-room.tsx` 與 `editor-workspace-client.tsx` 傳遞 `projectId`。`npm run build` 通過且無誤。

- **功能 22：Trigger.dev 整合**：已安裝 `@trigger.dev/sdk ^4.4.4`。根目錄的 `trigger.config.ts` 從 `TRIGGER_PROJECT_REF` 環境變數取得 project ref，設定 `dirs ["./trigger"]`、`maxDuration 300s`，以及帶退避機制的三次嘗試。`trigger/generate-design.ts` 為持久化任務骨架（id 為 `"generate-design"`），接收 `projectId/roomId/prompt/userId` payload，Claude API 呼叫與 Liveblocks storage 寫入保留為 TODO。`trigger/generate-spec.ts` 為持久化任務骨架（id 為 `"generate-spec"`），接收 `projectId/specId/userId/canvasJson`，Claude API 呼叫、Vercel Blob 上傳與 Prisma 規格紀錄更新保留為 TODO。不需要 webhook 路由處理器（v3+ 在 Trigger.dev 雲端 worker 上執行；透過 `task.trigger()` 搭配 `TRIGGER_SECRET_KEY` 觸發任務）。`npm run build` 通過且無誤。

- **功能 22：設計 Agent API**：新增 TaskRun Prisma 模型並完成 migration（`runId` 唯一、`projectId`、`userId`、`createdAt`；建立 `runId` 與 `userId+projectId` 索引）。`trigger/design-agent.ts` 建立最小任務（id 為 `"design-agent"`），接收 `prompt` 與 `roomId`，記錄並原樣回傳輸入。`app/api/ai/design/route.ts` 的 POST 接收 `prompt/roomId/projectId`，透過 `tasks.trigger()` 觸發 design-agent，建立 TaskRun 紀錄並回傳 `runId`。`app/api/ai/design/token/route.ts` 的 POST 接收 `runId`，依 TaskRun 驗證擁有權，產生僅限該次執行的 Trigger.dev public token。`npm run build` 通過且無誤。

- **功能 24：AI 在線狀態**：將 LiveblocksProvider 與 RoomProvider 提升至 `editor-workspace-client.tsx`，讓側邊欄能直接存取 room。AiSidebar 以 `useFeedMessages("ai-status-feed")` 取得共享狀態橫幅，以 `useCreateFeedMessage` 在送出時寫入狀態，以 `useUpdateMyPresence` 切換 `thinking`，並直接使用 `useEventListener` 驅動基於廣播事件的對話串。AiStatusFeedMessageSchema 定義於 `types/tasks.ts`，feed 訊息顯示前先驗證。當 `other.presence.thinking` 為 true 時，PresenceCursors 在徽章中顯示 Loader2 旋轉圖示。`npm run build` 通過。

- **功能 23：設計 Agent 邏輯**：`trigger/design-agent.ts` 已完整實作：使用 Gemini（透過 `@ai-sdk/google` 的 `createGoogleGenerativeAI`、`generateText` 及 `Output.object` 呼叫 `gemini-2.0-flash`），依使用者提示詞產生結構化畫布操作（新增／移動／縮放／更新／刪除節點，以及新增／刪除連線）；使用 Liveblocks Node SDK 的 `setPresence` 向所有協作者顯示 AI 思考狀態；以 `broadcastEvent` 推送 start／thinking／complete／error 狀態訊息；以 `mutateStorage` 搭配 `LiveObject.from`，經由既有協作儲存套用修改；在 finally 區塊清除 AI 在線狀態。`liveblocks.config.ts` 將 RoomEvent 定義為 ai-status 事件。`canvas-editor.tsx` 透過 `useEventListener` 將 broadcastEvent 狀態上傳至 `onAiStatus` callback prop。`canvas-room.tsx` 與 `editor-workspace-client.tsx` 將 `onAiStatus` callback 從工作空間傳至畫布。`ai-sidebar.tsx` 在送出時呼叫 `POST /api/ai/design`，透過 `aiStatusMessage` prop 將 AI 狀態串流到對話串，任務執行時顯示 Loader2，生成期間停用輸入。`npm run build` 通過且無誤。

- **功能 25：側邊欄聊天 Feed**：`types/tasks.ts` 新增 ChatFeedMessageSchema（`sender`、`role`、`content`、`timestamp`）。`liveblocks.config.ts` 的 FeedMessageData 在既有 ai-status-feed 欄位之外新增聊天欄位（`sender`、`role`、`content`、`timestamp`）。`ai-sidebar.tsx` 掛載時在 `"ai-status-feed"` 之外建立 `CHAT_FEED_ID "ai-chat"` feed；以 `useFeedMessages("ai-chat")` 訂閱聊天訊息，呈現前用 ChatFeedMessageSchema 驗證；在 AI Architect 與 Specs 之間加入 Chat 分頁；依序顯示訊息、發送者姓名、格式化時間與內容；目前使用者訊息靠右（accent-primary 樣式），其他人靠左（bg-elevated 樣式）；成功送出後清空輸入，失敗時顯示錯誤橫幅，有新訊息時自動捲動到底部。`npm run build` 通過且無誤。

- **功能 26：設計 Agent 前端**：`ai-sidebar.tsx` 已串接完整流程：送出時將使用者訊息加入 ai-chat feed，呼叫 `POST /api/ai/design` 取得 `runId`，再呼叫 `POST /api/ai/design/token` 取得 `publicToken`；以 `useRealtimeRun(runId, { accessToken: publicToken })` 即時追蹤執行；當任務進入終止狀態（COMPLETED／FAILED 等），將最終 AI 訊息加入 ai-chat feed 並重設載入狀態；`useEventListener` 在執行期間更新本地 `statusText`；僅在 `isLoading` 時於輸入框上方顯示精簡狀態列。AI Architect 分頁改為呈現 ai-chat 的 `validatedChatMessages`，不再使用本地狀態；使用者訊息泡泡採 `#62C073` 綠色，AI 泡泡採深色背景搭配 accent-ai-text；Chat 分頁也使用相同的 `validatedChatMessages` 與樣式。`types/tasks.ts` 的 ChatFeedMessageSchema role 更新為 `enum(["user","assistant"])`，`liveblocks.config.ts` 的 FeedMessageData role 更新為 `"user" | "assistant"`。`npm run build` 通過且無誤。

- **功能 27：規格生成流程**：`app/api/ai/spec/route.ts` 的 POST 接收 `roomId/chatHistory/nodes/edges`，經 Clerk 驗證，以 `getAccessibleProject` 從 `roomId` 解析 `projectId`（不接受用戶端提供的 `projectId`），觸發 generate-spec 任務、建立 TaskRun 紀錄並回傳 `runId`。`app/api/ai/spec/token/route.ts` 的 POST 接收 `runId`，驗證 TaskRun 擁有權，核發限定該次執行、有效期一小時的 Trigger.dev public token。`trigger/generate-spec.ts` 為 schemaTask（id 為 `"generate-spec"`），使用 Zod 驗證 payload（`projectId/roomId/chatHistory/nodes/edges`）；透過 `@ai-sdk/google` 的 `generateText` 呼叫 Gemini `gemini-2.0-flash`，依畫布背景與聊天歷史產生結構化 Markdown 規格文件；在 run metadata 追蹤 `status/specLength`；以純 Markdown 字串回傳 `{ spec }`。`npm run build` 通過且無誤。

- **功能 29：規格 UI 整合**：`GET /api/projects/[projectId]/specs` 列出專案規格；`GET /api/projects/[projectId]/specs/[specId]` 以 `text/markdown` 回傳規格內容供預覽，而非作為附件。`ai-sidebar.tsx` 的 Specs 分頁在側邊欄開啟時取得規格清單，呈現可點擊的精簡清單（檔名／createdAt），每項附下載按鈕；預覽 Dialog（base-ui）透過 react-markdown 以深色樣式呈現內容；下載時建立暫時的 anchor 連至下載端點，由瀏覽器處理檔案。已安裝 `react-markdown ^10.1.0`。建置無誤。

- **功能 28：規格持久化與下載**：新增 ProjectSpec Prisma 模型（`id`、`projectId`、`filePath`、`createdAt`；與 Project 建立關聯並支援級聯刪除；建立 `projectId` 索引），套用 migration 並重新生成 client。`trigger/generate-spec.ts` 更新為將生成的 Markdown 上傳至 Vercel Blob（`specs/{projectId}/{timestamp}.md`，私有存取），並建立 ProjectSpec 紀錄，在回傳 `spec` 時一併回傳 `specId`。`app/api/projects/[projectId]/specs/[specId]/download/route.ts` 的 GET 驗證使用者，透過 `userHasProjectAccess` 確認專案存取權，確認規格屬於該專案，從 Vercel Blob 取得檔案並以 Markdown 附件串流回傳（`Content-Disposition: attachment`）。錯誤情況回傳 401／403／404。`npm run build` 通過且無誤。

## 進行中

- 無。

## 接下來

- 待定。

## 待釐清問題

- 目前沒有。

## 架構決策

- 使用 shadcn/ui 搭配 Tailwind v4（透過 `globals.css` 中的 `@theme inline` 以 CSS 設定 token，不使用 `tailwind.config.js`）。
- 僅支援深色主題：所有 shadcn `:root` 變數直接設定為深色值，不透過 `.dark` 類別切換。
- shadcn 安裝後，不修改自動生成的 `components/ui/*` 檔案。
- Next.js 16 使用 `proxy.ts`，而非 `middleware.ts`；API 相同，改名是為了反映其用途。

## 工作階段筆記

- 使用 Next.js 16.2.4、React 19 與 Tailwind CSS v4。
- 使用 shadcn 4.5.0，會自動偵測 Tailwind v4。
- 已將 `lucide-react ^1.11.0` 安裝為直接依賴。
- 已安裝 `@clerk/nextjs ^7.2.7` 與 `@clerk/ui ^1.6.7`。
- 在既有 `@liveblocks/client`、`@liveblocks/react`、`@liveblocks/react-flow`、`@liveblocks/react-ui` 之外，安裝 `@liveblocks/node`。Liveblocks client 採延遲初始化（`getLiveblocks()`），避免建置時出現金鑰驗證錯誤。
- 已安裝 `@vercel/blob ^2.3.3`。在 `.env.local` 設定 `BLOB_READ_WRITE_TOKEN`。
- 已安裝 `@trigger.dev/sdk ^4.4.4`。`trigger.config.ts` 從 `TRIGGER_PROJECT_REF` 環境變數讀取 project ref。若要從伺服器程式觸發任務，必須在 `.env.local` 設定 `TRIGGER_SECRET_KEY`。本地開發執行 `npx trigger.dev@latest dev`，部署使用 `npx trigger.dev@latest deploy`。
- Prisma 7.8.0：生成的 client 放在 `app/generated/prisma/`；從 `@/app/generated/prisma/client` 匯入 PrismaClient（v7 沒有 `index.ts`）。建構子一律需要 `{ adapter }` 參數。所有連線使用 `@prisma/adapter-pg`。
- `prisma.config.ts` 使用 `schema: "prisma/"`（多檔案 schema），並透過 dotenv 從 `.env` 讀取 `DATABASE_URL`。

---

**譯者註（不屬於原文）**：以上保留原始紀錄的順序與內容，沒有替原專案修正進度。原文有兩筆「功能 22」，功能 24 排在 23 之前，29 排在 28 之前；「目前目標」仍將 29 標成待定，但「已完成」已有功能 29。這些差異可作為學習維護進度文件時的對照。
