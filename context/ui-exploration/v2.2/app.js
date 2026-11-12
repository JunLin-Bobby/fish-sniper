/* v2.2 互動探索。所有資料只在本頁記憶體存在；不呼叫 API、不追蹤、不持久保存。 */
'use strict';

const state = {
  language: new URLSearchParams(location.search).get('lang')==='en'?'en':'zh', view: 'home', empty: false, water: 0, pin: 'c1', zoom: 1,
  logFilter: 'all', query: '', gear: 'g1', date: '2026-11-02',
  context: { weather: true, logs: true, map: true, gear: true }, messages: [],
};
const words = {
  zh: {
    home:'今日總覽', map:'釣魚地圖', logs:'魚獲野帳', gear:'裝備組合', ai:'AI 戰情室',
    homeShort:'總覽',mapShort:'地圖',logsShort:'野帳',gearShort:'裝備',aiShort:'戰情室',
    workspace:'個人工作台', prototype:'互動概念稿', private:'僅自己可見', demo:'示意資料',
    newAccount:'新帳號預覽',newShort:'新帳號', record:'記錄魚獲',sampleUser:'示意釣手',personal:'私人釣魚空間',
    noteTitle:'經驗，是最好的釣具。',noteText:'每次留下的紀錄，都讓下一次出釣更有依據。',
    greeting:'每一趟，都更懂這片水。',greetingSub:'出發前看看條件，回來後留下經驗。',
    morning:'MONDAY, NOVEMBER 02', today:'今天', adviceLabel:'今日策略 · AI 建議示意',
    adviceTitle:'先沿岸邊找結構，<br>把節奏慢下來。',
    adviceText:'今天多雲、微風。試著從草邊與倒木開始，以你熟悉的軟蟲釣組，小範圍仔細搜索。',
    adviceEmptyTitle:'你的第一趟，<br>從認識水域開始。',
    adviceEmptyText:'先選一片水、看看天氣，再一起討論適合的釣法。記下魚獲後，策略才能逐步參考你的經驗。',
    discuss:'帶著這個方向聊聊', basis:'建議依據', evidence:'參考：天氣、3 筆示意魚獲與常用裝備',
    noEvidence:'尚無個人紀錄 · 此處僅示意初次引導',
    overcast:'多雲時晴', forecast:'預報示意', rain:'降雨機率', wind:'東北風',pressure:'氣壓',
    hourly:'逐時預報',weatherSource:'Open-Meteo · 非即時資料',
    watersTitle:'熟悉的水，新的發現。',watersSub:'YOUR WATERS', allWaters:'釣魚地圖',
    prev:'上一片水域',next:'下一片水域',lastVisit:'最近記錄',records:'筆魚獲',
    recent:'最近留下的經驗',recentSub:'FIELD JOURNAL',allLogs:'全部紀錄',
    insightTitle:'不是別人的熱點。<br>是你累積的路線。',
    insightText:'把魚獲留在地圖上，回顧不同位置、時間與裝備。讓經驗慢慢連成自己的釣魚地圖。',
    explore:'探索我的水域', footer:'版面探索 A / FIELDWORK',footerNote:'所有內容皆為示意 · 不連線、不儲存 · 重新整理後重設',
    logsTitle:'把每一次，留給下一次。',logsSub:'一筆魚獲，一段屬於你的釣魚經驗。',all:'全部魚獲',recentFilter:'近 7 天',
    search:'搜尋魚種、釣法或水域',illustration:'魚獲插畫 · 非照片',location:'水域',method:'釣法',size:'尺寸',caughtAt:'釣獲時間',
    mapTitle:'你的經驗，在這裡交會。',mapSub:'一枚圖釘，就是一筆自己的魚獲。不公開釣點。',
    schematic:'構圖示意地圖 · 非真實地理位置',mapNote:'選擇圖釘查看魚獲；不是公共釣點或 AI 預測熱點。',
    mapSelected:'選取的魚獲',showCatch:'查看完整紀錄',zoomIn:'放大',zoomOut:'縮小',resetMap:'重設視野',
    gearTitle:'熟悉你的裝備，再出發。',gearSub:'整理常用組合，記魚獲時可選填；也能帶進戰術討論。',
    newGear:'新增組合',edit:'編輯',useGear:'帶入戰情室',rod:'釣竿',reel:'捲線器',line:'釣線',lure:'餌／釣組',
    gearAddTitle:'準備下一組搭配',gearAddText:'先從你最常使用的那一組開始。',gearSample:'組合欄位為探索提案，尚未定案。',
    aiTitle:'把經驗攤開，一起想下一步。',aiSub:'天氣、魚獲、水域、裝備，放在同一場策略討論裡。',
    chatTitle:'本次出釣討論',mockAi:'互動示意 · 未串接 AI',context:'這次討論參考',
    contextText:'你決定這次帶哪些資料。僅使用自己的紀錄。',contextWeather:'當日天氣',contextLogs:'我的魚獲',
    contextMap:'水域紀錄',contextGear:'裝備組合',contextCaution:'示意回覆不是即時分析，也不保證漁獲或出釣安全。正式版需呈現資料時間與缺漏。',
    hello:'先說說，你今天想怎麼釣？',helloText:'想去熟悉的岸邊，還是試試新的位置？告訴我目標魚種與可用時間，我們一起把範圍縮小。',
    ask1:'只有一小時，怎麼安排？',ask2:'這組裝備適合什麼釣法？',ask3:'回顧我最近的魚獲',
    chatPlaceholder:'例如：下午只有一小時，想試試岸邊的草區⋯',send:'送出',chatHint:'示意對話，不會送到模型。請勿填入私人資訊。',
    noRecords:'還沒有魚獲紀錄',noRecordsText:'從第一筆開始。照片不是必填，魚種不確定也可以如實記錄。',firstCatch:'記下第一筆魚獲',
    noWaters:'釣魚地圖，從第一筆魚獲開始。',noWatersText:'記錄魚獲並確認水域後，在這裡回顧自己的足跡。',
    noMatches:'找不到符合的紀錄',noMatchesText:'試試其他魚種、釣法或水域名稱。',
    newTitle:'留下這次魚獲',editTitle:'編輯魚獲紀錄',formSubtitle:'探索表單 · 僅暫存在此頁，不會上傳',
    photos:'先留一張照片',photosHint:'選填，最多 2 張 JPEG／PNG。此草稿不轉換 HEIC 或讀取 EXIF。',
    species:'魚種',selectSpecies:'選擇魚種',unknown:'不確定',selectMethod:'選擇釣法',
    date:'日期',time:'時間',optional:'選填',chooseWater:'暫不填寫',chooseGear:'不綁定裝備',
    notes:'這次的觀察',notesPlaceholder:'例如：草邊慢收，咬口出現在停頓時。',
    formLocationNote:'選擇這次釣行的水域。',
    formDisclaimer:'這是流程預覽，儲存只會更新本頁示意紀錄。重新整理會還原。',
    save:'儲存示意紀錄',cancel:'取消',close:'關閉',saved:'已更新本頁示意紀錄，沒有上傳。',
    delete:'刪除',deleteTitle:'刪除這筆示意紀錄？',deleteText:'這次操作只影響本頁；重新整理後會還原。',
    confirmDelete:'確認刪除',deleted:'已從本頁移除示意紀錄。',details:'魚獲紀錄',
    noteDefault:'草邊搜尋，停頓時出現咬口。下次可比較同一時段的不同釣組。',
    gearName:'組合名稱',gearSaved:'裝備組合已更新於本頁。',gearRequired:'名稱與釣法為此草稿必填項目；正式規則待確認。',
    photoError:'此草稿僅預覽最多 2 張 JPEG／PNG；每張最多 10 MB。',
    weatherTitle:'看清今天的條件',weatherHint:'固定的預報示意；日期切換只示範互動，不代表真實預報。',
    temperature:'氣溫',windSpeed:'風速 m/s',showCharts:'展開氣溫與氣壓趨勢',
    selectLocation:'選擇示意水域',locationHint:'定位與地名搜尋正式版才會連接服務；本稿只選擇示意地點。',
    basisTitle:'這個方向，從哪裡來？',basisText:'以下內容僅示範正式版的資料依據呈現，不是模型推論。',
    basisWeather:'天氣：多雲，24°C，東北風 2.4 m/s；2026-11-02 預報示意。',
    basisLogs:'魚獲：3 筆示意紀錄，呈現草邊與結構區的釣獲經驗。樣本很少，不代表成功率。',
    basisGear:'裝備：輕量軟蟲組合。正式版只應參考已登錄的裝備。',
    emptyChat:'目前沒有個人紀錄可以回顧。我們仍可以先聊目標魚種、釣法與可用裝備，不會假裝已分析你的經驗。',
    sourceOff:'未勾選個人資料，以下只示範一般性討論。',
    mockResponse:'示意回覆：如果只有一小時，可以先挑一小段有遮蔽物的岸邊，用熟悉的釣組仔細搜尋，再依現場水況調整。這不是模型生成的實際策略。',
    mockGear:'示意回覆：可以從這組裝備的竿調、線材和餌重開始討論。正式版會檢查你的裝備資料，不會憑空推薦你沒有的裝備。',
    mockReview:'示意回覆：可以把近期魚獲按水域、釣法與時間並排回顧。少量紀錄只能作為線索，不應直接換算成咬況或成功率。',
    activeContext:'本次勾選',noData:'尚無資料',notSet:'未填寫',gearUntitled:'我的裝備組合',
  },
  en: {
    home:'Overview',map:'Fishing map',logs:'Catch journal',gear:'Gear setups',ai:'Strategy room',
    homeShort:'Today',mapShort:'Map',logsShort:'Journal',gearShort:'Gear',aiShort:'Strategy',
    workspace:'YOUR WORKSPACE',prototype:'Interactive concept',private:'Only you',demo:'Sample data',newAccount:'Preview new account',newShort:'New',
    record:'Log a catch',sampleUser:'Sample angler',personal:'Your private fieldbook',
    noteTitle:'Experience is your best tackle.',noteText:'Every observation gives your next trip a little more direction.',
    greeting:'Every trip, a little wiser.',greetingSub:'Read the conditions. Leave a record. Find your own way.',morning:'MONDAY, NOVEMBER 02',today:'Today',
    adviceLabel:'TODAY’S DIRECTION · AI CONCEPT',adviceTitle:'Find the cover.<br>Slow things down.',
    adviceText:'Cloud cover. A light breeze. Start at the weed edge and fallen timber with your familiar soft-plastic setup.',
    adviceEmptyTitle:'Your first trip.<br>A fresh perspective.',adviceEmptyText:'Pick a stretch of water, check the conditions, and talk through a plan. Your own records will give future advice more context.',
    discuss:'Talk through the plan',basis:'Why this direction?',evidence:'Context: weather, 3 sample catches & your gear',noEvidence:'No personal records yet · onboarding concept',
    overcast:'Partly cloudy',forecast:'Sample forecast',rain:'Rain chance',wind:'NE wind',pressure:'Pressure',hourly:'Hourly forecast',weatherSource:'Open-Meteo · sample only',
    watersTitle:'Familiar waters. Fresh eyes.',watersSub:'YOUR WATERS',allWaters:'Fishing map',prev:'Previous water',next:'Next water',lastVisit:'Last recorded',records:'catches',
    recent:'The stories you bring back',recentSub:'FIELD JOURNAL',allLogs:'All catches',insightTitle:'Not someone else’s spot.<br>Your own experience.',
    insightText:'Place catches on your map. Revisit the location, timing, and tackle. Build a picture that belongs only to you.',explore:'Explore my waters',
    footer:'LAYOUT STUDY A / FIELDWORK',footerNote:'Sample content · no network or storage · reload to reset',
    logsTitle:'Leave a note for next time.',logsSub:'One catch. One observation. A little more to work with.',all:'All catches',recentFilter:'Last 7 days',search:'Search species, method or water',
    illustration:'ILLUSTRATION · NOT A PHOTO',location:'Water',method:'Method',size:'Length',caughtAt:'Caught at',
    mapTitle:'Where experience takes shape.',mapSub:'Every pin is one of your catches. Your spots stay private.',schematic:'Schematic layout only · not a geographic map',
    mapNote:'Select a pin to revisit a catch. These are not public spots or AI-predicted hotspots.',mapSelected:'SELECTED CATCH',showCatch:'View catch',zoomIn:'Zoom in',zoomOut:'Zoom out',resetMap:'Reset view',
    gearTitle:'Know your setup. Find your rhythm.',gearSub:'Keep familiar combinations ready. Optionally link them to a catch or bring them into a discussion.',newGear:'New setup',edit:'Edit',useGear:'Discuss this setup',
    rod:'Rod',reel:'Reel',line:'Line',lure:'Lure / rig',gearAddTitle:'Make room for your next setup',gearAddText:'Start with the combination you reach for most.',gearSample:'Setup fields are a design proposal, not a finalized schema.',
    aiTitle:'Put your experience on the table.',aiSub:'Weather, catches, locations and tackle. One focused conversation.',chatTitle:'Plan this trip',mockAi:'Interactive sample · no AI connected',
    context:'Context for this conversation',contextText:'Choose what to bring in. Only your own records.',contextWeather:'Weather',contextLogs:'My catches',contextMap:'Fishing map',contextGear:'My setup',
    contextCaution:'Sample replies are not live analysis or guarantees of catches or safety. The real product must show data freshness and gaps.',
    hello:'What kind of trip do you have in mind?',helloText:'A familiar bank or somewhere new? Tell me your target species and how much time you have. We can narrow it down together.',
    ask1:'I have one hour. Where do I start?',ask2:'What can I do with this setup?',ask3:'Review my recent catches',chatPlaceholder:'For example: one hour this afternoon, fishing the weed edge…',send:'Send',chatHint:'Scripted demo only. Nothing is sent to a model. Do not enter private information.',
    noRecords:'A blank page. A good beginning.',noRecordsText:'Start with one catch. A photo is optional, and “Not sure” is a valid species choice.',firstCatch:'Record your first catch',
    noWaters:'Your first catch starts the map.',noWatersText:'Record a catch and confirm a location to build a map of your own experience.',noMatches:'No matching catches',noMatchesText:'Try another species, method, or location.',
    newTitle:'Keep this catch',editTitle:'Edit your catch',formSubtitle:'Form concept · kept in this page only, never uploaded',photos:'Start with a photo',photosHint:'Optional. Up to 2 JPEG / PNG files. No HEIC conversion or EXIF reading in this study.',
    species:'Species',selectSpecies:'Choose a species',unknown:'Not sure',selectMethod:'Choose a method',date:'Date',time:'Time',optional:'optional',chooseWater:'Leave location blank',chooseGear:'No linked setup',
    notes:'What did you notice?',notesPlaceholder:'For example: slow retrieve near the weed edge; bite on the pause.',formLocationNote:'Choose the water for this trip.',
    formDisclaimer:'This preview only updates in-page sample records. Reloading resets your changes.',save:'Save sample',cancel:'Cancel',close:'Close',saved:'Sample updated in this page. Nothing was uploaded.',
    delete:'Delete',deleteTitle:'Delete this sample catch?',deleteText:'This only changes the current page. Reloading restores the original samples.',confirmDelete:'Delete sample',deleted:'Sample removed from this page.',details:'Catch details',
    noteDefault:'Worked the weed edge; bite on the pause. Compare rigs at a similar time on the next trip.',gearName:'Setup name',gearSaved:'Setup updated in this page.',gearRequired:'Name and method are required for this prototype. Production rules are not finalized.',
    photoError:'This prototype previews up to 2 JPEG / PNG images, each no larger than 10 MB.',weatherTitle:'Read today’s conditions',weatherHint:'Fixed sample forecast. Date selection demonstrates interaction, not a live forecast.',
    temperature:'Temperature',windSpeed:'Wind m/s',showCharts:'Show temperature & pressure trends',selectLocation:'Choose sample water',locationHint:'Location search and geolocation are not connected. Choose a sample location for this preview.',
    basisTitle:'Where does the direction come from?',basisText:'This demonstrates how supporting context might be displayed. It is not model reasoning.',basisWeather:'Weather: partly cloudy, 24°C, NE wind 2.4 m/s. Sample forecast for November 2, 2026.',
    basisLogs:'Catches: 3 sample records around cover and weed edges. This small sample does not imply a success rate.',basisGear:'Gear: a light soft-plastic setup. The real product should only reference equipment you actually own.',
    emptyChat:'There are no personal records to review yet. We can still discuss target species, methods, and available tackle without pretending to analyze your history.',
    sourceOff:'No personal context selected. This is a generic conversation example.',mockResponse:'Scripted example: with one hour, start on a short stretch with cover and work a familiar rig carefully. Adjust to actual conditions. This is not a model-generated strategy.',
    mockGear:'Scripted example: start with rod action, line, and lure weight. The real product would check your actual setup instead of inventing equipment you do not own.',
    mockReview:'Scripted example: compare recent catches by water, method, and time. A few records are clues, not a reliable bite forecast or probability of success.',activeContext:'Selected context',noData:'No records yet',notSet:'Not recorded',gearUntitled:'My fishing setup',
  },
};
const waters = [
  {zh:'青潭湖 · 北岸',en:'Qingtan Lake · North bank',kind:['湖泊 · 草邊','Lake · weed edge'],colors:['#667958','#bcc9a5','#799c95'],count:1,date:'10.30'},
  {zh:'青潭溪 · 石灘',en:'Qingtan Creek · Gravel bar',kind:['溪流 · 緩流','Creek · slow current'],colors:['#8b8d6d','#d7d7b8','#83a6a0'],count:1,date:'10.27'},
  {zh:'松林埤 · 倒木區',en:'Pine Pond · Fallen timber',kind:['埤塘 · 結構','Pond · cover'],colors:['#3d6050','#a4b38e','#789f91'],count:1,date:'10.20'},
];
const species = {bass:['大嘴黑鱸','Largemouth bass'],snakehead:['線鱧','Striped snakehead'],tilapia:['尼羅口孵非鯽','Nile tilapia'],unknown:['不確定','Not sure']};
const methods = {lure:['路亞','Lure fishing'],bottom:['沉底','Bottom fishing'],pole:['手竿','Pole fishing'],fly:['飛蠅','Fly fishing'],front:['前打','Front-drag fishing'],other:['其他','Other']};
let catches = [
  {id:'c1',species:'bass',method:'lure',water:0,size:'34',date:'2026-10-30',time:'06:42',gear:'g1',notes:'',photos:['assets/fishing.webp'],x:41,y:39},
  {id:'c2',species:'snakehead',method:'lure',water:1,size:'42',date:'2026-10-27',time:'16:18',gear:'g2',notes:'',photos:['assets/creek.webp'],x:58,y:58},
  {id:'c3',species:'tilapia',method:'pole',water:2,size:'28',date:'2026-10-20',time:'07:05',gear:'',notes:'',photos:['assets/pond.webp'],x:68,y:28},
];
let gears = [
  {id:'g1',name:['草邊輕量組','Weed-edge finesse'],method:'lure',rod:'6′6″ ML / Fast',reel:'2500 spinning',line:'PE #0.8 + 8 lb leader',lure:'3″ soft plastic / Texas rig'},
  {id:'g2',name:['結構搜索組','Cover search'],method:'lure',rod:'7′0″ MH / Fast',reel:'150 baitcaster',line:'PE #2.0 + 16 lb leader',lure:'3/8 oz jig / creature bait'},
];
const icons = {
  home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  map:'m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2Zm6-2v16m6-14v16',
  logs:'M5 3h14v18H5ZM8 7h8M8 11h8M8 15h5',
  gear:'M5 8h14l2 12H3Zm4 0V4h6v4M3 12h18m-9-2v4',
  ai:'m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4',
  fish:'M3 12c5-8 12-8 16 0-4 8-11 8-16 0Zm0 0L1 7v10Zm10-4 2-4M13 16l2 4m1-9h.1',
  plus:'M12 5v14M5 12h14',arrow:'M5 12h14m-5-5 5 5-5 5',left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',
  lock:'M6 11h12v10H6Zm3 0V7a3 3 0 0 1 6 0v4m-3 5v2',pin:'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  sun:'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  cloud:'M7 18h11a4 4 0 0 0 0-8 6 6 0 0 0-11-1 4.5 4.5 0 0 0 0 9',
  search:'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 6 6',close:'m6 6 12 12M6 18 18 6',
  camera:'M3 7h4l2-3h6l2 3h4v14H3ZM12 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  leaf:'M4 20C2 7 10 3 21 3c0 12-5 18-13 15m-4 2L16 8',send:'m3 3 19 9-19 9 4-9Zm4 9h15',
  minus:'M5 12h14',reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',check:'m5 12 4 4L19 6',
};
let toastTimer;
let dialogFocus;
let lastRenderedView = null;
let photoDraft = [];
let catchPositionDraft = null;
let positionPicker = null;
const ownedUrls = new Set();

// 依目前語言取得文案，讓整份獨立草稿共用同一套切換狀態。
function t(key){return words[state.language][key] ?? key;}
// 選取中英文的示意名稱。
function localized(value){return Array.isArray(value) ? value[state.language === 'zh' ? 0 : 1] : value;}
// 對動態文字作 HTML escaping，避免表單輸入成為標記。
function escapeHtml(value){return String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
// 產生本稿內建線條圖示，不載入第三方資源。
function icon(name){return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name] || icons.fish}"/></svg>`;}
// 將示意魚種與釣法轉成顯示名稱。
function nameOf(group,key){return localized(group[key] || ['', '']);}
// 新帳號模式不顯示既有示意紀錄；使用者新增的示意紀錄仍可使用。
function visibleCatches(){return catches.filter(record => !state.empty || record.id.startsWith('local-')).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));}
// 新帳號模式保留新增裝備，但不顯示預設示意裝備。
function visibleGears(){return gears.filter(record => !state.empty || record.id.startsWith('local-'));}
// 回傳選定水域的雙語名稱；地點皆為虛構構圖資料。
function waterName(index){return index === '' || !waters[Number(index)] ? t('notSet') : waters[Number(index)][state.language === 'zh' ? 'zh':'en'];}
// 避免在畫面將缺失裝備顯示成無效識別碼。
function gearName(id){const gear=visibleGears().find(item=>item.id===id);return gear ? localized(gear.name) : t('chooseGear');}
// 產生可鍵盤操作的功能導覽。
function navigation(mobile=false){return ['home','map','logs','gear','ai'].map(view=>`<a href="#${view}" class="nav-link" ${state.view===view?'aria-current="page"':''}>${icon(view)}<span>${t(view+(mobile?'Short':''))}</span></a>`).join('');}
// 用純 SVG 描繪虛構地景，僅用於設計稿，不對應任何真實地點。
function landscape(index=0,hero=false){
  const c=waters[index].colors;
  return `<svg viewBox="0 0 600 260" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${t('schematic')}"><rect width="600" height="260" fill="${hero?'#264b3c':c[0]}"/><g fill="none" stroke="${hero?'#719073':'#dce1c2'}" opacity=".28" stroke-width="1"><path d="M-30 75C90-90 210 125 330 30S520 15 650 80"/><path d="M-20 90C95-75 210 145 335 46S525 35 655 95"/><path d="M-15 108C110-54 220 162 345 65S540 55 665 112"/><path d="M-10 128C125-32 230 184 355 86S545 75 675 132"/><path d="M-10 148C125-12 230 204 355 106S545 95 675 152"/><path d="M-50 240C100 100 210 300 390 200S540 195 650 240"/><path d="M-50 223C100 83 210 283 390 183S540 178 650 223"/><path d="M-50 206C100 66 210 266 390 166S540 161 650 206"/></g><path d="M360-25C440 55 225 95 280 170s110 55 70 120" fill="none" stroke="${hero?'#86a294':c[1]}" stroke-width="${index===1?40:100}"/><path d="M360-25C440 55 225 95 280 170s110 55 70 120" fill="none" stroke="${hero?'#547d70':c[2]}" stroke-width="${index===1?30:84}"/><g fill="${hero?'#b3c3a1':c[1]}" opacity=".45"><circle cx="470" cy="65" r="25"/><circle cx="500" cy="90" r="33"/><circle cx="452" cy="105" r="28"/><circle cx="145" cy="191" r="34"/><circle cx="113" cy="205" r="25"/></g><g stroke="#eef0d5" stroke-width="1" opacity=".35"><path d="M275 135h40m-32 7h22m30-76h32m-22 9h28M352 215h42"/></g></svg>`;
}
// 提供魚獲插畫占位；它不是使用者照片，也不是物種鑑定圖。
function fishArt(){return `<svg class="fish-drawing" viewBox="0 0 220 110" role="img" aria-label="${t('illustration')}"><g fill="none" stroke="currentColor" stroke-width="1.4"><path d="M30 55C65 10 148 20 182 53c-33 38-114 42-152 2Z" fill="currentColor" fill-opacity=".06"/><path d="m33 54-21-22 3 45ZM83 30l26-18 30 18M90 79l26 16 15-15M146 35c-12 12-13 28 1 38M42 55h94M65 40l9 10m8-16 9 11m7-11 9 11m8-8 9 11M67 68l10-8m9 15 10-12m8 12 10-12M121 52l-19 19 28-7"/><circle cx="163" cy="48" r="3" fill="currentColor"/><path d="m178 55 10 2M36 94h145m-145-3v6m36-6v6m36-6v6m36-6v6m36-6v6" opacity=".3"/></g></svg>`;}
// 裝備插畫僅呈現釣組概念，不模擬真實商品照片。
function gearArt(){return `<svg viewBox="0 0 450 120" role="img" aria-label="${t('gear')}"><path d="M48 91 399 23" stroke="var(--muted)" stroke-width="3"/><path d="m48 91 62-12" stroke="var(--map-road)" stroke-width="10" stroke-linecap="round"/><path d="m118 77 5 13m-4 5 15-3m-6 0 5 10m4-27 245-47" fill="none" stroke="var(--muted)"/><circle cx="123" cy="90" r="12" fill="var(--mint)" stroke="var(--muted)"/><circle cx="123" cy="90" r="6" fill="none" stroke="var(--muted)"/><path d="M381 26v54q0 18-10 10" stroke="var(--muted)" fill="none"/><ellipse cx="380" cy="82" rx="4" ry="10" fill="var(--orange)"/><path d="M192 64v-9m65-4v-9m60-2v-9m48-1v-9" stroke="var(--muted)"/></svg>`;}
// 建立所有頁面的共用殼層；保留現有 dialog，避免正在開啟時換掉它。
function render(){
  document.documentElement.lang=state.language==='zh'?'zh-Hant':'en';
  document.title=`FishSniper · ${t(state.view)} · v2.2`;
  const pageChanged = lastRenderedView !== state.view;
  lastRenderedView = state.view;
  const brand = `<a class="brand" href="#home"><span class="brand-mark" aria-hidden="true">FS</span>FishSniper</a>`;
  document.getElementById('app').innerHTML=`
    <aside class="desktop-sidebar">
      <div class="sidebar-inner">
        ${brand}
        <button class="btn primary sidebar-create" data-action="new-catch">${icon('plus')}<span>${t('record')}</span></button>
        <nav class="desktop-nav" aria-label="${t('workspace')}">${navigation()}</nav>
        <div class="sidebar-account">
          <span class="avatar" aria-label="${t('sampleUser')}">B</span>
          <button class="lang" data-action="language" aria-label="${state.language==='zh'?'Switch to English':'切換為繁體中文'}">${state.language==='zh'?'EN':'中文'}</button>
        </div>
      </div>
    </aside>
    <div class="workspace-shell">
      <header class="topbar"><div class="header-inner">
        ${brand}
        <div class="top-actions"><button class="lang" data-action="language" aria-label="${state.language==='zh'?'Switch to English':'切換為繁體中文'}">${state.language==='zh'?'EN':'中文'}</button>
        <button class="btn primary" data-action="new-catch" aria-label="${t('record')}">${icon('plus')}<span>${t('record')}</span></button>
        <span class="avatar" aria-label="${t('sampleUser')}">B</span></div>
      </div></header>
      <main id="main" tabindex="-1"><div class="page${pageChanged ? ' page-enter' : ''}">${renderPage()}</div>
        <footer class="footer"><a class="footer-brand" href="#home">FishSniper</a>
        <div class="footer-controls"><label class="scenario"><input type="checkbox" id="empty-toggle" ${state.empty?'checked':''}>${t('newAccount')}</label><a href="assets/README.md">${localized(['照片來源','Photo credits'])}</a></div>
        <p>${t('footerNote')}</p></footer></main>
    </div>
    <nav class="bottom-nav" aria-label="${t('workspace')}">${navigation(true)}</nav>`;
  requestAnimationFrame(updateWaterControls);
}
// 根據選定工作區呈現內容，不需要另開瀏覽器分頁。
function renderPage(){return ({home:homePage,map:mapPage,logs:logsPage,gear:gearPage,ai:aiPage})[state.view]();}
// 產生共用頁首與可選的次要操作。
function heading(title,subtitle,kicker,action=''){return `<div class="page-heading"><h1>${t(title)}</h1>${action}</div>`;}
// 首頁將主要決策、即時條件及回顧入口分層，而不是放入全部完整功能。
function homePage() {
  const list = visibleCatches();
  const gear = visibleGears()[0];
  return `<h1 class="sr-only">${t('home')}</h1>
    <section class="departure" aria-label="${localized(['出發前看看','Before you head out'])}">
      ${weatherCard()}
      <article class="trip-brief">
        <div class="brief-copy">
          <div class="brief-head"><h2>${localized(['當日建議','Daily brief'])}</h2><span class="pill">${icon('ai')}${localized(['AI 示意','AI preview'])}</span></div>
          <h3>${t(list.length ? 'adviceTitle' : 'adviceEmptyTitle')}</h3>
          <p class="brief-body">${t(list.length ? 'adviceText' : 'adviceEmptyText')}</p>
          <div class="brief-actions"><button class="btn lime" data-action="discuss-advice">${t('discuss')}${icon('arrow')}</button><button class="text-link" data-action="basis">${t('basis')}</button></div>
        </div>
        <svg class="shoreline" viewBox="0 0 260 260" aria-hidden="true"><g fill="none" stroke="currentColor"><path d="M290 10C120 20 230 110 80 140S40 240-10 270"/><path d="M290 25C135 30 240 120 95 155S55 255 5 285"/><path d="M290 40C150 40 250 130 110 170S70 270 20 300"/><path d="M290 55C165 50 260 140 125 185S85 285 35 315"/><path d="M290 70C180 60 270 150 140 200S100 300 50 330"/></g></svg>
      </article>
    </section>
    <section class="water-section">
      <div class="section-head"><h2>${t('watersTitle')}</h2><div class="row"><a href="#map" class="text-link">${t('allWaters')}${icon('arrow')}</a><div class="arrow-controls"><button class="btn icon-only" data-action="water-prev" aria-label="${t('prev')}" aria-controls="water-strip">${icon('left')}</button><button class="btn icon-only" data-action="water-next" aria-label="${t('next')}" aria-controls="water-strip">${icon('right')}</button></div></div></div>
      ${list.some(record => record.water !== '') ? `<div class="water-strip" id="water-strip">${waters.map(waterCard).join('')}</div>` : emptyPanel('noWaters','noWatersText')}
    </section>
    <div class="home-records">
      <section class="recent-section panel">
        <div class="section-head"><h2>${t('recent')}</h2><a href="#logs" class="text-link">${t('allLogs')}${icon('arrow')}</a></div>
        ${list.length ? `<div class="journal-preview">${list.slice(0,3).map(journalCard).join('')}</div>` : emptyPanel('noRecords','noRecordsText')}
      </section>
      <section class="gear-callout panel">
        <div class="section-head"><h2>${t('gear')}</h2>${icon('gear')}</div>
        ${gear ? `<div class="gear-mini-art">${gearArt()}</div><h3>${escapeHtml(localized(gear.name))}</h3><dl class="gear-mini-spec"><div><dt>${t('rod')}</dt><dd>${escapeHtml(gear.rod)}</dd></div><div><dt>${t('lure')}</dt><dd>${escapeHtml(gear.lure)}</dd></div></dl>` : `<p class="muted">${t('noData')}</p>`}
        <a class="text-link" href="#gear">${localized(['查看裝備','View gear'])}${icon('arrow')}</a>
      </section>
    </div>`;
}
// 天氣縮成摘要，詳細逐時資料由彈窗承接。
function weatherCard(){return `<aside class="weather"><div class="weather-head"><h2>${localized(['今日天氣','Today’s weather'])}</h2><span class="weather-meta"><time datetime="2026-11-02">${localized(['11 月 2 日・週一','Mon, Nov 2'])}</time><span class="weather-demo">${t('forecast')}</span></span></div><button class="location-button" data-action="location">${icon('pin')}${waterName(state.water)}<span class="location-chevron">⌄</span></button><div class="weather-now"><div><strong class="degrees">24<sup>°</sup></strong><p>${t('overcast')} <span>21–26°C</span></p></div><div class="weather-symbol">${icon('sun')}<span>${icon('cloud')}</span></div></div><div class="weather-stats"><div><small>${t('rain')}</small><strong>20<span>%</span></strong></div><div><small>${t('wind')}</small><strong>2.4<span>m/s</span></strong></div><div><small>${t('pressure')}</small><strong>1014<span>hPa</span></strong></div></div><button class="text-link weather-more" data-action="weather">${t('hourly')}${icon('arrow')}</button></aside>`;}
// 顯示有紀錄的水域，卡片會直接開啟該區域的地圖示意。
function waterCard(water, index) {
  const records = visibleCatches().filter(record => Number(record.water) === index && record.water !== '');
  if (!records.length) return '';
  return `<button class="water-card" data-action="open-water" data-id="${index}">
    <div class="water-art"><img src="assets/${['lake','creek','pond'][index]}.webp" alt="${localized(['水域攝影示意','Illustrative water photograph'])}" width="1000" height="667" loading="lazy"></div>
    <div class="water-info"><h3>${waterName(index)}</h3><span class="water-type">${localized(water.kind)}</span><div class="water-meta"><span>${records.length} ${state.language === 'en' && records.length === 1 ? 'catch' : t('records')}</span><time datetime="${records[0].date}">${records[0].date.slice(5).replace('-','.')}</time></div></div>
    <span class="water-open">${icon('arrow')}</span>
  </button>`;
}
// 共用插畫或本機照片的呈現，照片不會離開瀏覽器。
function catchImage(record){return record.photos.length?`<img src="${escapeHtml(record.photos[0])}" alt="${escapeHtml(record.id.startsWith('local-')?nameOf(species,record.species):localized(['釣行攝影示意','Illustrative outing photograph']))}" width="1000" height="667" loading="lazy">`:fishArt();}
// 首頁最近紀錄採輕量列，不與主要建議競爭視覺焦點。
function recentRow(record){return `<button class="recent-row" data-action="catch-detail" data-id="${record.id}"><div class="recent-art">${catchImage(record)}</div><div><h3>${nameOf(species,record.species)}${record.size?` <span class="muted mono">${escapeHtml(record.size)} cm</span>`:''}</h3><p>${waterLabel(record.water)} · ${nameOf(methods,record.method)}</p></div><span class="date mono">${record.date.slice(5).replace('-','.')}</span>${icon('right')}</button>`;}
// 空帳號與空搜尋都有具體下一步，不顯示虛假的分析結果。
function emptyPanel(title,description,button=true){return `<div class="empty">${icon('leaf')}<h2>${t(title)}</h2><p>${t(description)}</p>${button?`<button class="btn green" data-action="new-catch">${icon('plus')}${t('firstCatch')}</button>`:''}</div>`;}
// 魚獲列表獨立為可搜尋工作區，避免首頁無限增長。
function logsPage(){return `${heading('logsTitle','logsSub','CATCH JOURNAL')}<div class="toolbar"><div class="segmented"><button data-action="filter" data-id="all" aria-pressed="${state.logFilter==='all'}">${t('all')}</button><button data-action="filter" data-id="recent" aria-pressed="${state.logFilter==='recent'}">${t('recentFilter')}</button></div><label class="search">${icon('search')}<input id="catch-search" type="search" value="${escapeHtml(state.query)}" placeholder="${t('search')}" aria-label="${t('search')}"></label></div><div id="catch-results" class="catch-grid" aria-live="polite">${catchResults()}</div>`;}
// 篩選以固定示意今日為基準；輸入更新列表時不重建輸入框。
function catchResults(){
  let list=visibleCatches();
  if(!list.length)return emptyPanel('noRecords','noRecordsText');
  if(state.logFilter==='recent')list=list.filter(record=>record.date>='2026-10-27'&&record.date<='2026-11-02');
  const q=state.query.toLocaleLowerCase().trim();
  list=list.filter(record=>[...species[record.species],...methods[record.method],waterLabel(record.water)].join(' ').toLocaleLowerCase().includes(q));
  return list.length?list.map(record=>`<button class="catch-card" data-action="catch-detail" data-id="${record.id}"><div class="catch-image">${catchImage(record)}<span class="pill">${nameOf(methods,record.method)}</span>${record.photos.length?'':`<span class="illustration-label">${t('illustration')}</span>`}</div><div class="catch-info"><div class="row spread wrap"><h3>${nameOf(species,record.species)}</h3><span class="mono">${record.size?`${escapeHtml(record.size)} <small>cm</small>`:'—'}</span></div><p>${waterLabel(record.water)}</p><div class="catch-meta"><span class="mono">${escapeHtml(record.date)} / ${escapeHtml(record.time)}</span><span class="row">${icon('lock')}${t('private')}</span></div></div></button>`).join(''):emptyPanel('noMatches','noMatchesText',false);
}
// 底圖的水域標籤來自示意資料，沒有魚獲時也會顯示。
function waterLabel(index) {
  const water = waters[index];
  return water ? localized([water.zh, water.en]).split(' · ')[0] : t('notSet');
}

// 從魚獲紀錄讀取已確認的位置。
function catchPosition(record) {
  if (!waters[record.water] || !Number.isFinite(record.x) || !Number.isFinite(record.y)) return null;
  return {water:Number(record.water), x:record.x, y:record.y};
}

// 重用本機地形示意，依水域切換湖泊、溪流與埤塘的輪廓。
function mapArt(water) {
  const shapes = [
    'M195 192C235 97 420 105 487 159S536 291 465 350 292 411 224 344 154 264 195 192Z',
    'M358-30C520 45 258 120 374 210S222 323 325 396 391 502 300 630L413 630C500 500 466 412 397 360S489 270 450 208 351 145 470 71L480-30Z',
    'M169 290C155 200 247 126 384 147S518 231 501 304 431 422 324 407 186 385 169 290Z',
  ];
  const contours = Array.from({length:15}, (_, i) => {
    const y = i * 43 - 24;
    return `<path d="M-20 ${y}C180 ${y - 50} 252 ${y + 48} 420 ${y - 6}S602 ${y - 54} 720 ${y - 18}"/>`;
  }).join('');
  return `<svg class="map-drawing" viewBox="0 0 700 580" preserveAspectRatio="none" aria-hidden="true">
    <rect width="700" height="580" fill="var(--map-land)"/>
    <g fill="none" stroke="var(--map-contour)" opacity=".72">${contours}</g>
    <path d="M20 530Q175 434 146 339T205 89L282 9M710 464Q539 455 544 327T597 126L690 67" fill="none" stroke="var(--map-road)" stroke-width="4" stroke-dasharray="8 6"/>
    <path d="${shapes[water]}" fill="#174a54" stroke="var(--map-shore)" stroke-width="14"/>
    <path d="${shapes[water]}" fill="none" stroke="#42878b" stroke-width="2"/>
  </svg><span class="demo-water-label">${escapeHtml(waterLabel(water))}</span>`;
}

// 地圖標記直接來自有位置的魚獲紀錄。
function mapPage() {
  const list = visibleCatches().filter(record => catchPosition(record)?.water === state.water);
  const selected = list.find(record => record.id === state.pin) ?? list[0];
  state.pin = selected?.id ?? null;
  const catchPins = list.map((record, i) => `<button class="map-pin" data-action="pin" data-id="${record.id}"
    style="left:${record.x}%;top:${record.y}%" aria-label="${escapeHtml(nameOf(species,record.species))}, ${record.date}"
    aria-pressed="${record.id === selected?.id}">${String(i + 1).padStart(2,'0')}</button>`).join('');
  return `${heading('mapTitle','mapSub','PERSONAL ATLAS')}
    <div class="toolbar">
      <div class="segmented">${waters.map((_,i) => `<button data-action="map-water" data-id="${i}" aria-pressed="${state.water === i}">${waterLabel(i)}</button>`).join('')}</div>
    </div>
    <div class="map-workspace">
      <div class="map-canvas">
        <div class="map-scene" id="map-scene" style="transform:scale(${state.zoom})">${mapArt(state.water)}${catchPins}</div>
        <div class="map-tools">
          <button class="btn icon-only" data-action="zoom-in" aria-label="${t('zoomIn')}">${icon('plus')}</button>
          <button class="btn icon-only" data-action="zoom-out" aria-label="${t('zoomOut')}">${icon('minus')}</button>
          <button class="btn icon-only" data-action="zoom-reset" aria-label="${t('resetMap')}">${icon('reset')}</button>
        </div>
        <div class="map-caption">${t('schematic')}</div>
      </div>
      <aside class="map-detail">
        ${selected ? mapDetail(selected)
          : `<h2>${escapeHtml(waterLabel(state.water))}</h2><p>${t('mapBlank')}</p>`}
      </aside>
    </div>`;
}

// 地圖選擇與魚獲詳情共用同一筆示意資料。
function mapDetail(record){return `<div class="eyebrow muted">${t('mapSelected')}</div><div class="catch-image">${catchImage(record)}${record.photos.length?'':`<span class="illustration-label">${t('illustration')}</span>`}</div><h2>${nameOf(species,record.species)}</h2>${recordDetails(record)}<p>${escapeHtml(record.notes)||t('noteDefault')}</p><button class="btn green" data-action="catch-detail" data-id="${record.id}">${t('showCatch')}${icon('arrow')}</button>`;}
// 共用魚獲的描述欄位，沒有值時明確顯示未填寫。
function recordDetails(record){return `<dl class="detail-kv"><div><dt>${t('size')}</dt><dd>${record.size?`${escapeHtml(record.size)} cm`:'—'}</dd></div><div><dt>${t('method')}</dt><dd>${nameOf(methods,record.method)}</dd></div><div><dt>${t('date')}</dt><dd class="mono">${escapeHtml(record.date)}</dd></div><div><dt>${t('time')}</dt><dd class="mono">${escapeHtml(record.time)}</dd></div></dl>`;}
// 裝備以「組合」作為探索單位，新增與編輯只改本頁狀態。
function gearPage(){return `${heading('gearTitle','gearSub','THE TACKLE ROOM',`<button class="btn" data-action="new-gear">${icon('plus')}${t('newGear')}</button>`)}<div class="gear-grid">${visibleGears().map(gear=>`<article class="gear-card panel"><div class="row spread"><span class="pill">${nameOf(methods,gear.method)}</span><button class="text-link" data-action="edit-gear" data-id="${gear.id}">${t('edit')}${icon('arrow')}</button></div><div class="gear-art">${gearArt()}</div><h2>${escapeHtml(localized(gear.name))}</h2><p>${t('private')} · ${t('demo')}</p><div class="gear-items">${['rod','reel','line','lure'].map(key=>`<div><span>${t(key)}</span><strong>${escapeHtml(gear[key])||'—'}</strong></div>`).join('')}</div><div class="row wrap"><button class="btn green" data-action="discuss-gear" data-id="${gear.id}">${icon('ai')}${t('useGear')}</button><span class="muted"><small>${visibleCatches().filter(record=>record.gear===gear.id).length} ${t('records')}</small></span></div></article>`).join('')}<button class="add-gear" data-action="new-gear">${icon('plus')}<h3>${t('gearAddTitle')}</h3><p>${t('gearAddText')}</p></button></div>`;}
// AI 工作區展示參考資料與對話的關係；沒有模型呼叫或假裝即時分析。
function aiPage(){return `${heading('aiTitle','aiSub','STRATEGY ROOM')}<div class="ai-workspace"><section class="conversation"><div class="conversation-head row spread"><span class="row"><span class="ai-dot"></span>${t('chatTitle')}</span><small class="muted">${t('mockAi')}</small></div><div class="messages" id="messages" aria-live="polite"><div class="message"><h3>${t('hello')}</h3><p>${t(visibleCatches().length?'helloText':'emptyChat')}</p></div>${state.messages.map(messageHtml).join('')}</div><div class="prompt-options">${['ask1','ask2','ask3'].map(key=>`<button data-action="prompt" data-id="${key}">${t(key)}</button>`).join('')}</div><form class="composer" id="chat-form"><div class="composer-row"><textarea id="chat-input" name="message" rows="2" maxlength="1000" required aria-label="${t('chatPlaceholder')}" placeholder="${t('chatPlaceholder')}"></textarea><button type="submit" class="btn green" aria-label="${t('send')}">${icon('send')}<span>${t('send')}</span></button></div><small>${t('chatHint')}</small></form></section><aside class="context-panel panel"><h3>${t('context')}</h3><p>${t('contextText')}</p><div class="context-list">${['weather','logs','map','gear'].map(key=>contextItem(key)).join('')}</div></aside></div>`;}
// 資料勾選只是本機互動提案，不代表已決定正式 AI 工具權限模型。
function contextItem(key){const labels={weather:'contextWeather',logs:'contextLogs',map:'contextMap',gear:'contextGear'};const text={weather:`${waterName(state.water)} · 24°C`,logs:`${visibleCatches().length} ${t('records')}`,map:visibleCatches().some(record=>record.water!=='')?waterName(state.water):t('noData'),gear:gearName(state.gear)};return `<div class="context-item"><label><input type="checkbox" data-context="${key}" ${state.context[key]?'checked':''}>${t(labels[key])}</label><p>${escapeHtml(text[key])}</p></div>`;}
// 所有自訂訊息均以純文字顯示，避免注入 DOM。
function messageHtml(message){return `<div class="message ${message.role==='user'?'user':'agent'}"><p>${message.key?t(message.key):escapeHtml(message.text)}</p>${message.sources?`<div class="source-chips"><span class="pill">${t('demo')}</span>${message.sources.map(key=>`<span class="pill">${t({weather:'contextWeather',logs:'contextLogs',map:'contextMap',gear:'contextGear'}[key])}</span>`).join('')}</div>`:''}</div>`;}
// 載入示意對話；回覆採固定文案，不發送使用者輸入。
function sendMessage(text,kind='ask1'){
  if(!text.trim())return;
  state.messages.push({role:'user',text:text.trim()});
  const sources=Object.keys(state.context).filter(key=>state.context[key]);
  const reply=!sources.length?'sourceOff':!visibleCatches().length?'emptyChat':kind==='ask2'?'mockGear':kind==='ask3'?'mockReview':'mockResponse';
  state.messages.push({role:'agent',key:reply,sources});
  render();
  const messages=document.getElementById('messages');messages.scrollTop=messages.scrollHeight;
  document.getElementById('chat-input').focus({preventScroll:true});
}
// 切換工作區時同步網址 fragment，支援瀏覽器上一頁與直接開啟。
function navigate(view){if(location.hash===`#${view}`){state.view=view;render();window.scrollTo(0,0);}else location.hash=view;}
// 桌面與手機各有一組控制項，焦點回到目前可見的入口。
function focusVisibleControl(selector) {
  const control = [...document.querySelectorAll(selector)].find(element => element.getClientRects().length);
  control?.focus({ preventScroll: true });
}
// 短暫通知只說明本頁的示意操作，不聲稱上傳成功。
function toast(message){const target=document.getElementById('toast');clearTimeout(toastTimer);target.textContent=message;target.classList.add('show');toastTimer=setTimeout(()=>target.classList.remove('show'),3500);}
// 使用原生 dialog 的焦點圈與 Escape 行為，關閉後回到觸發控制項。
function openDialog(title,body,footer='',subtitle='',{catchDetail=false,headerActions=''}={}){
  const dialog=document.getElementById('editor');
  if(!dialog.open)dialogFocus=document.activeElement;
  dialog.classList.toggle('catch-detail-dialog',catchDetail);
  dialog.innerHTML=`<div class="dialog-head"><div><h2 id="dialog-title">${title}</h2>${subtitle?`<small>${subtitle}</small>`:''}</div>${headerActions}<button class="btn ghost icon-only" data-action="close" aria-label="${t('close')}">${icon('close')}</button></div>${body}${footer?`<div class="dialog-footer">${footer}</div>`:''}`;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;dialog.querySelector('[data-action=close]').focus({preventScroll:true});
}
// 不保存跨頁草稿；釋放未被魚獲引用的本機照片 URL。
function releaseUnusedPhotos(){const used=new Set(catches.flatMap(record=>record.photos));for(const url of ownedUrls){if(!used.has(url)){URL.revokeObjectURL(url);ownedUrls.delete(url);}}photoDraft=[];}
// 產生表單 select 選項；所有使用者輸入都需 escape。
function option(value,label,selected){return `<option value="${escapeHtml(value)}" ${String(value)===String(selected)?'selected':''}>${escapeHtml(label)}</option>`;}
// 桌面彈窗與手機全螢幕共用同一表單，照片優先、裝備選填。
function catchForm(id){
  const existing=catches.find(record=>record.id===id);
  const record=existing||{species:'',method:'',size:'',date:'2026-11-02',time:'07:00',water:'',gear:'',notes:'',photos:[]};
  photoDraft=[...record.photos];
  catchPositionDraft=catchPosition(record);
  const body=`<form id="catch-form" data-id="${id||''}"><div class="dialog-body"><div id="form-error" class="error" role="alert"></div><div class="form-grid">
    ${!existing?`<div class="form-field full"><label class="photo-drop">${icon('camera')}<strong>${t('photos')}</strong><small>${t('photosHint')}</small><input type="file" id="photo-input" accept="image/jpeg,image/png" multiple aria-label="${t('photos')}"></label><div id="photo-previews" class="photo-previews"></div></div>`:''}
    <label class="form-field full">${t('species')} *<select name="species" required>${option('',t('selectSpecies'),record.species)}${Object.keys(species).map(key=>option(key,nameOf(species,key),record.species)).join('')}</select></label>
    <label class="form-field">${t('method')} *<select name="method" required>${option('',t('selectMethod'),record.method)}${Object.keys(methods).map(key=>option(key,nameOf(methods,key),record.method)).join('')}</select></label>
    <label class="form-field">${t('size')} · cm (${t('optional')})<input name="size" type="number" min="1" max="300" step="0.1" value="${escapeHtml(record.size)}" placeholder="—"></label>
    <label class="form-field">${t('date')} *<input name="date" type="date" value="${record.date}" max="2026-11-02" required></label><label class="form-field">${t('time')} *<input name="time" type="time" value="${record.time}" required></label>
    <div class="form-field full" id="catch-position">${catchPositionField()}</div>
    <label class="form-field full">${t('gear')} (${t('optional')})<select name="gear">${option('',t('chooseGear'),record.gear)}${visibleGears().map(gear=>option(gear.id,localized(gear.name),record.gear)).join('')}</select></label>
    <label class="form-field full">${t('notes')} (${t('optional')})<textarea name="notes" maxlength="500" placeholder="${t('notesPlaceholder')}">${escapeHtml(record.notes)}</textarea></label></div><p class="form-note">${t('formDisclaimer')}</p></div>
    <div class="dialog-footer"><button type="button" class="btn" data-action="close">${t('cancel')}</button><button type="submit" class="btn primary">${t('save')}${icon('check')}</button></div></form>`;
  openDialog(t(existing?'editTitle':'newTitle'),body,'',t('formSubtitle'));
}
// 在表單內顯示目前確認的地點，保留略過與清除的入口。
function catchPositionField() {
  const point = catchPositionDraft;
  return `<span>${t('catchPosition')} · ${t('optional')}</span>
    <div class="row wrap">
      <button type="button" class="btn" data-action="pick-catch-position">${icon('pin')}${t(point ? 'changePosition' : 'choosePosition')}</button>
      ${point ? `<button type="button" class="text-link" data-action="remove-catch-position">${t('removePosition')}</button>` : ''}
    </div>
    <small>${point ? escapeHtml(waterLabel(point.water)) : t('positionOptional')}</small>`;
}

// 詳情顯示水域名稱，並連回這筆魚獲的地圖標記。
function catchPositionActions(record, point) {
  return `<div class="catch-position-actions">
    <strong>${escapeHtml(waterLabel(point.water))}</strong>
    <button class="btn" data-action="show-catch-on-map" data-id="${record.id}">${t('viewOnMap')}</button>
  </div>`;
}

// 選點時暫藏原表單，返回後可繼續使用原欄位及照片。
function openPositionPicker() {
  const dialog = document.getElementById('editor');
  const form = document.getElementById('catch-form');
  const point = catchPositionDraft;
  const title = t('choosePosition');
  const heading = dialog.querySelector('#dialog-title');
  positionPicker = {water:point?.water ?? state.water, point, formTitle:heading.textContent, scroll:dialog.scrollTop};
  const panel = `<section id="position-picker" aria-label="${title}">
    <div class="dialog-body position-picker-body">
      <label class="form-field">${t('searchWater')}<input id="position-search" type="search" placeholder="${t('searchWaterHint')}" autocomplete="off"></label>
      <div class="position-waters" id="position-waters" role="group" aria-label="${t('searchWater')}"></div>
      <div class="position-map">
        <div id="position-art" aria-hidden="true"></div>
        <button type="button" class="position-hit-area" data-action="position-drop" aria-label="${t('dropPin')}"></button>
        <small>${t('schematic')}</small>
      </div>
      <p id="position-status" class="muted" role="status"></p>
      <div class="row wrap"><button type="button" class="btn" data-action="position-example">${icon('pin')}${t('examplePosition')}</button></div>
    </div>
    <div class="dialog-footer">
      <button type="button" class="btn" data-action="position-cancel">${t('cancel')}</button>
      <button type="button" class="btn primary" data-action="position-confirm">${t('confirmPosition')}</button>
    </div>
  </section>`;
  form.hidden = true;
  form.insertAdjacentHTML('afterend',panel);
  heading.textContent = title;
  dialog.scrollTop = 0;
  renderPositionWaters();
  updatePositionMap();
  document.getElementById('position-search').focus({preventScroll:true});
}

// 搜尋水域只移動畫面。使用者在地圖放標記後才選定座標。
function renderPositionWaters() {
  const search = document.getElementById('position-search');
  if (!search) return;
  const query = search.value.trim().toLocaleLowerCase();
  const choices = waters.map((water, index) => ({water, index})).filter(({water}) =>
    [water.zh, water.en].some(name => name.toLocaleLowerCase().includes(query)));
  document.getElementById('position-waters').innerHTML = choices.length
    ? choices.map(({index}) => `<button type="button" class="btn" data-action="position-water" data-id="${index}" aria-pressed="${positionPicker.water === index}">${escapeHtml(waterLabel(index))}</button>`).join('')
    : `<p class="muted" role="status">${t('noWaterMatches')}</p>`;
}

// 只更新地圖內容及確認狀態，保留操作中的按鈕與輸入焦點。
function updatePositionMap() {
  const {point, water} = positionPicker;
  document.getElementById('position-art').innerHTML = mapArt(water) + (point
    ? `<span class="position-marker" style="left:${point.x}%;top:${point.y}%">${icon('pin')}</span>` : '');
  document.getElementById('position-status').textContent = point
    ? `${t('selectedPosition')} · ${waterLabel(point.water)}`
    : t('positionHint');
  document.querySelector('[data-action="position-confirm"]').disabled = !point;
}

// 點按與方向鍵使用同一組範圍，確保標記留在示意地圖內。
function setPositionPoint(x, y) {
  positionPicker.point = {water:positionPicker.water,x:Math.min(94,Math.max(6,x)),y:Math.min(94,Math.max(6,y))};
  updatePositionMap();
}

// 取消選點或確認後回到原表單，保留已輸入的內容。
function returnToCatchForm() {
  const dialog = document.getElementById('editor');
  const form = document.getElementById('catch-form');
  document.getElementById('position-picker').remove();
  form.hidden = false;
  document.getElementById('catch-position').innerHTML = catchPositionField();
  dialog.querySelector('#dialog-title').textContent = positionPicker.formTitle;
  dialog.scrollTop = positionPicker.scroll;
  positionPicker = null;
  form.querySelector('[data-action="pick-catch-position"]').focus({preventScroll:true});
}

// 確認位置先回填表單，和魚獲一起儲存。
function confirmPositionPicker() {
  if (!positionPicker.point) return;
  catchPositionDraft = positionPicker.point;
  returnToCatchForm();
}

// 從詳情回到標記所在的水域。
function showCatchOnMap(id) {
  const record = catches.find(item => item.id === id);
  const point = record && catchPosition(record);
  if (!point) return;
  state.water = point.water;
  state.pin = id;
  state.zoom = 1;
  document.getElementById('editor').close();
  navigate('map');
}

// 顯示魚獲詳情，編輯與刪除維持在這個上下文裡。
function catchDetail(id, photoIndex=0) {
  const record=catches.find(item=>item.id===id);
  if(!record)return;
  const missing=localized(['未記錄','Not recorded']);
  const point=catchPosition(record);
  const title=localized(['魚獲詳情','Catch details']);
  const photo=record.photos[photoIndex];
  const name=nameOf(species,record.species);
  const preview=localized(['釣行攝影示意','Illustrative outing photograph']);
  const photoAlt=record.id.startsWith('local-')?name:preview;
  const image=photo
    ? `<div class="catch-detail-frame" data-photo-status="loading">
      <button class="catch-detail-photo-open" data-action="detail-full" aria-label="${localized(['查看完整照片','View full photo'])}" aria-disabled="true">
        <img class="catch-detail-image" src="${escapeHtml(photo)}" alt="${escapeHtml(photoAlt)}">
        <span>${localized(['查看完整照片','View full photo'])}</span>
      </button>
      <div class="catch-detail-frame-loading" role="status">${localized(['正在載入照片…','Loading photos…'])}</div>
      <div class="catch-detail-frame-error">
        <p role="status">${localized(['照片載入失敗','Photo unavailable'])}</p>
        <button class="btn" data-action="detail-photo" data-id="${id}" data-index="${photoIndex}">${localized(['再試一次','Try again'])}</button>
      </div>
    </div>`
    : `<p class="catch-detail-no-photo">${localized(['無照片','No photo'])}</p>`;
  const selector=record.photos.length>1 ? `<div class="catch-detail-photo-picker" role="group" aria-label="${localized(['選擇照片','Select photo'])}">
    ${record.photos.map((_,index)=>`<button class="btn" data-action="detail-photo" data-id="${id}" data-index="${index}" aria-pressed="${index===photoIndex}">${localized([`第 ${index+1} 張`,`Photo ${index+1}`])}</button>`).join('')}
  </div>` : '';
  const tiles=[
    [localized(['魚種','Species']),escapeHtml(record.species?name:missing)],
    [localized(['尺寸','Measurements']),`<dl><div><dt>${localized(['體長','Length'])}</dt><dd>${record.size?`${escapeHtml(record.size)} cm`:missing}</dd></div><div><dt>${localized(['重量','Weight'])}</dt><dd>${record.weight?`${escapeHtml(record.weight)} g`:missing}</dd></div></dl>`],
    [localized(['釣行摘要','Catch summary']),`<dl><div><dt>${t('method')}</dt><dd>${escapeHtml(record.method?nameOf(methods,record.method):missing)}</dd></div><div><dt>${t('date')}</dt><dd>${escapeHtml(record.date||missing)}</dd></div><div><dt>${t('time')}</dt><dd>${escapeHtml(record.time||missing)}</dd></div></dl>`,true],
    [localized(['裝備','Gear']),null],
    [localized(['天氣','Weather']),null],
    [t('catchPosition'),point?catchPositionActions(record,point):null,true],
    [localized(['備註','Notes']),escapeHtml(record.notes||missing),true],
  ];
  const body=`<div class="catch-detail-scroll">
    ${image}
    <div class="catch-detail-content">
      ${selector}
      ${photo&&!record.id.startsWith('local-')?`<p class="photo-source-note">${preview}</p>`:''}
      <div class="catch-detail-privacy"><span class="pill">${icon('lock')}${t('private')}</span></div>
      <div class="catch-detail-bento">${tiles.map(([label,value,wide])=>`<section class="catch-detail-tile${wide?' catch-detail-tile-wide':''}"><h3>${label}</h3><div>${value??missing}</div></section>`).join('')}</div>
    </div>
  </div><div class="catch-detail-full" hidden tabindex="-1"></div>`;
  const footer=`<button class="btn ghost danger" data-action="delete-catch" data-id="${id}">${t('delete')}</button><span class="spacer"></span><button class="btn green" data-action="edit-catch" data-id="${id}">${t('edit')}</button>`;
  const headerActions=`<button class="lang" data-action="detail-language" data-id="${id}" data-index="${photoIndex}" aria-label="${localized(['Switch to English','切換為繁體中文'])}">${localized(['EN','中文'])}</button>`;
  openDialog(title,body,footer,'',{catchDetail:true,headerActions});
}
// 完整照片使用同一個彈窗，保留所選照片與詳情捲動位置。
function showFullCatchPhoto(dialog, returnScroll) {
  const preview=dialog.querySelector('.catch-detail-scroll');
  const image=preview?.querySelector('.catch-detail-image');
  const full=dialog.querySelector('.catch-detail-full');
  if(!image||!full)return;
  full.dataset.returnScroll=String(returnScroll??preview.scrollTop);
  const fullImage=image.cloneNode();
  fullImage.removeAttribute('class');
  full.replaceChildren(fullImage);
  preview.hidden=true;
  dialog.querySelector('.dialog-footer').hidden=true;
  full.hidden=false;
  dialog.querySelector('#dialog-title').textContent=localized(['完整照片','Full photo']);
  const back=dialog.querySelector('[data-action="close"]');
  back.dataset.action='detail-back';
  back.setAttribute('aria-label',localized(['返回魚獲詳情','Back to catch details']));
  back.innerHTML=icon('left');
  full.focus({preventScroll:true});
}

// 先恢復詳情的捲動位置，再把焦點還給照片預覽。
function returnToCatchDetail(dialog) {
  const preview=dialog.querySelector('.catch-detail-scroll');
  const full=dialog.querySelector('.catch-detail-full');
  full.hidden=true;
  full.replaceChildren();
  preview.hidden=false;
  dialog.querySelector('.dialog-footer').hidden=false;
  preview.scrollTop=Number(full.dataset.returnScroll);
  dialog.querySelector('#dialog-title').textContent=localized(['魚獲詳情','Catch details']);
  const back=dialog.querySelector('[data-action="detail-back"]');
  back.dataset.action='close';
  back.setAttribute('aria-label',t('close'));
  back.innerHTML=icon('close');
  preview.querySelector('[data-action="detail-full"]').focus({preventScroll:true});
}

// 刪除需二次確認，僅刪本頁示意資料。
function confirmDelete(id){openDialog(t('deleteTitle'),`<div class="dialog-body confirmation"><p>${t('deleteText')}</p></div>`,`<button class="btn" data-action="catch-detail" data-id="${id}">${t('cancel')}</button><button class="btn primary" data-action="confirm-delete" data-id="${id}">${t('confirmDelete')}</button>`);}
// 裝備組合編輯是探索提案，不變更正式資料模型。
function gearForm(id){const gear=gears.find(item=>item.id===id)||{name:'',method:'',rod:'',reel:'',line:'',lure:''};openDialog(t(id?'edit':'newGear'),`<form id="gear-form" data-id="${id||''}"><div class="dialog-body"><div class="form-grid"><label class="form-field full">${t('gearName')} *<input name="name" maxlength="60" value="${escapeHtml(localized(gear.name))}" required></label><label class="form-field full">${t('method')} *<select name="method" required>${option('',t('selectMethod'),gear.method)}${Object.keys(methods).map(key=>option(key,nameOf(methods,key),gear.method)).join('')}</select></label>${['rod','reel','line','lure'].map(key=>`<label class="form-field">${t(key)} (${t('optional')})<input name="${key}" maxlength="100" value="${escapeHtml(gear[key])}"></label>`).join('')}</div><p class="form-note">${t('gearRequired')}</p></div><div class="dialog-footer"><button type="button" class="btn" data-action="close">${t('cancel')}</button><button type="submit" class="btn primary">${t('save')}</button></div></form>`,'',t('formSubtitle'));}
// 以展開方式提供趨勢圖，不讓低密度折線圖常駐首頁。
function weatherDialog(){openDialog(t('weatherTitle'),`<div class="dialog-body"><div class="row spread wrap"><button class="location-button" data-action="location">${icon('pin')}${waterName(state.water)}</button><label class="form-field">${t('date')}<input id="weather-date" type="date" min="2026-11-02" max="2026-11-08" value="${state.date}"></label></div><p class="form-note">${t('weatherHint')}</p><div class="scroll-table" tabindex="0" role="region" aria-label="${t('hourly')}"><table class="weather-table"><thead><tr><th>${t('time')}</th>${['06:00','07:00','08:00','09:00','10:00','11:00'].map(time=>`<th>${time}</th>`).join('')}</tr></thead><tbody><tr><th>${t('temperature')} °C</th>${[21,22,23,24,25,26].map(value=>`<td>${value}°</td>`).join('')}</tr><tr><th>${t('rain')} %</th>${[10,10,10,20,20,20].map(value=>`<td>${value}</td>`).join('')}</tr><tr><th>${t('windSpeed')}</th>${[1.2,1.5,1.8,2.4,2.6,2.4].map(value=>`<td>${value}</td>`).join('')}</tr><tr><th>${t('pressure')} hPa</th>${[1015,1015,1014,1014,1013,1013].map(value=>`<td>${value}</td>`).join('')}</tr></tbody></table></div><details><summary>${t('showCharts')}</summary>${miniChart(false)}${miniChart(true)}</details></div>`,`<button class="btn" data-action="close">${t('close')}</button>`,t('forecast'));}
// 簡單標示座標與單位的示意趨勢，氣溫從零開始。
function miniChart(pressure){
  const values=pressure?[1015,1015,1014,1014,1013,1013]:[21,22,23,24,25,26];
  const min=pressure?1012:0,max=pressure?1016:30;
  const y=value=>150-(value-min)/(max-min)*112;
  const ticks=pressure?[1012,1014,1016]:[0,10,20,30];
  const points=values.map((v,i)=>`${54+i*87},${y(v)}`).join(' ');
  return `<svg class="chart" viewBox="0 0 520 185" role="img" aria-label="${t(pressure?'pressure':'temperature')} ${values.join(', ')} ${pressure?'hPa':'°C'}"><text x="6" y="16">${t(pressure?'pressure':'temperature')} ${pressure?'hPa':'°C'}</text>${ticks.map(v=>`<path d="M54 ${y(v)}H495" stroke="var(--line)"/><text x="5" y="${y(v)+4}">${v}</text>`).join('')}<polyline points="${points}" fill="none" stroke="${pressure?'var(--blue)':'var(--orange)'}" stroke-width="2.5"/>${values.map((v,i)=>`<circle cx="${54+i*87}" cy="${y(v)}" r="3" fill="${pressure?'var(--blue)':'var(--orange)'}"/>`).join('')}<text x="54" y="178">06:00</text><text x="228" y="178">08:00</text><text x="402" y="178">10:00</text></svg>`;
}
// 地點選擇僅示範已登錄水域，不要求瀏覽器位置權限。
function locationDialog(){openDialog(t('selectLocation'),`<div class="dialog-body stack"><p class="form-note">${t('locationHint')}</p>${waters.map((water,i)=>`<button class="btn" data-action="select-location" data-id="${i}">${icon('pin')}${waterName(i)}${state.water===i?icon('check'):''}</button>`).join('')}</div>`);}
// 依據抽屜分開呈現已知輸入與建議，避免虛構成功率。
function basisDialog(){openDialog(t('basisTitle'),`<div class="dialog-body stack"><p class="form-note">${t('basisText')}</p>${['basisWeather','basisLogs','basisGear'].map((key,i)=>`<div class="field-note"><span class="eyebrow">0${i+1} / CONTEXT</span><p>${t(key)}</p></div>`).join('')}</div>`,`<button class="btn green" data-action="discuss-advice">${t('discuss')}${icon('arrow')}</button>`);}
// 控制元件事件集中分派，只操控這份草稿的 DOM 與資料。
function handleAction(event){
  const button=event.target.closest('[data-action]');if(!button)return;
  const {action,id}=button.dataset;
  const dialog=document.getElementById('editor');
  switch(action){
    case 'language':{const y=scrollY;state.language=state.language==='zh'?'en':'zh';const url=new URL(location.href);url.searchParams.set('lang',state.language);history.replaceState(null,'',url);render();window.scrollTo(0,y);focusVisibleControl('.lang');break;}
    case 'new-catch':catchForm();break;
    case 'edit-catch':catchForm(id);break;
    case 'catch-detail':catchDetail(id);break;
    case 'detail-full':if(button.getAttribute('aria-disabled')==='false')showFullCatchPhoto(dialog);break;
    case 'detail-back':returnToCatchDetail(dialog);break;
    case 'detail-photo': {
      const scroll=dialog.querySelector('.catch-detail-scroll').scrollTop;
      catchDetail(id,Number(button.dataset.index));
      dialog.querySelector('.catch-detail-scroll').scrollTop=scroll;
      dialog.querySelector('[data-action="detail-photo"][aria-pressed="true"]')?.focus({preventScroll:true});
      break;
    }
    case 'detail-language': {
      const full=dialog.querySelector('.catch-detail-full:not([hidden])');
      const scroll=full?Number(full.dataset.returnScroll):dialog.querySelector('.catch-detail-scroll').scrollTop;
      const fullScroll=full?.scrollTop??0;
      state.language=state.language==='zh'?'en':'zh';
      const url=new URL(location.href);
      url.searchParams.set('lang',state.language);
      history.replaceState(null,'',url);
      const openedFromCatch=dialogFocus?.dataset.action==='catch-detail';
      render();
      if(openedFromCatch)dialogFocus=document.querySelector(`[data-action="catch-detail"][data-id="${CSS.escape(id)}"]`);
      catchDetail(id,Number(button.dataset.index));
      dialog.querySelector('.catch-detail-scroll').scrollTop=scroll;
      if(full){
        showFullCatchPhoto(dialog,scroll);
        dialog.querySelector('.catch-detail-full').scrollTop=fullScroll;
      }
      dialog.querySelector('[data-action="detail-language"]').focus({preventScroll:true});
      break;
    }
    case 'close':if(positionPicker)returnToCatchForm();else dialog.close();break;
    case 'pick-catch-position':openPositionPicker();break;
    case 'remove-catch-position':
      catchPositionDraft=null;
      document.getElementById('catch-position').innerHTML=catchPositionField();
      dialog.querySelector('[data-action="pick-catch-position"]').focus();
      break;
    case 'show-catch-on-map':showCatchOnMap(id);break;
    case 'position-water':
      if(positionPicker.water!==Number(id))positionPicker.point=null;
      positionPicker.water=Number(id);
      renderPositionWaters();
      updatePositionMap();
      document.querySelector(`[data-action="position-water"][data-id="${id}"]`)?.focus({preventScroll:true});
      break;
    case 'position-drop': {
      if(event.detail===0){
        if(!positionPicker.point)setPositionPoint(50,50);
        break;
      }
      const box=button.getBoundingClientRect();
      setPositionPoint((event.clientX-box.left)/box.width*100,(event.clientY-box.top)/box.height*100);
      break;
    }
    case 'position-example':setPositionPoint(43,62);break;
    case 'position-confirm':confirmPositionPicker();break;
    case 'position-cancel':returnToCatchForm();break;
    case 'delete-catch':confirmDelete(id);break;
    case 'confirm-delete':catches=catches.filter(record=>record.id!==id);dialog.close();render();releaseUnusedPhotos();toast(t('deleted'));break;
    case 'water-prev':case 'water-next':document.getElementById('water-strip').scrollBy({left:(action==='water-next'?1:-1)*(document.querySelector('.water-card').getBoundingClientRect().width+20),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});break;
    case 'open-water':state.water=Number(id);state.zoom=1;navigate('map');break;
    case 'map-water':state.water=Number(id);state.zoom=1;render();break;
    case 'pin':state.pin=id;render();document.querySelector(`[data-action="pin"][data-id="${id}"]`)?.focus({preventScroll:true});break;
    case 'zoom-in':case 'zoom-out':case 'zoom-reset':state.zoom=action==='zoom-reset'?1:Math.max(1,Math.min(1.8,state.zoom+(action==='zoom-in'?.2:-.2)));document.getElementById('map-scene').style.transform=`scale(${state.zoom})`;break;
    case 'filter':state.logFilter=id;render();document.querySelector(`[data-action=filter][data-id=${id}]`).focus({preventScroll:true});break;
    case 'new-gear':gearForm();break;
    case 'edit-gear':gearForm(id);break;
    case 'discuss-gear':state.gear=id;state.context.gear=true;navigate('ai');break;
    case 'discuss-advice':if(dialog.open)dialog.close();navigate('ai');break;
    case 'weather':weatherDialog();break;
    case 'location':locationDialog();break;
    case 'select-location':state.water=Number(id);dialog.close();render();break;
    case 'basis':basisDialog();break;
    case 'prompt':sendMessage(t(id),id);break;
  }
}
// 提交示意表單，借助原生 required/範圍驗證，不傳輸任何資料。
function handleSubmit(event){
  const form=event.target;
  if(!['catch-form','gear-form','chat-form'].includes(form.id))return;
  event.preventDefault();
  if(!form.reportValidity())return;
  const data=Object.fromEntries(new FormData(form).entries());
  if(form.id==='chat-form'){sendMessage(data.message);return;}
  if(form.id==='catch-form'){
    const original=catches.find(record=>record.id===form.dataset.id);
    const record={...data,...catchPositionDraft,id:original?.id||`local-${Date.now()}`,
      water:catchPositionDraft?.water??'',photos:[...photoDraft]};
    if(original)catches=catches.map(item=>item.id===original.id?record:item);else catches.unshift(record);
    if(catchPositionDraft)state.pin=record.id;
    document.getElementById('editor').close();render();toast(t('saved'));catchDetail(record.id);
  }else{
    const gear={...data,id:form.dataset.id||`local-${Date.now()}`};
    if(form.dataset.id)gears=gears.map(item=>item.id===gear.id?gear:item);else gears.push(gear);
    state.gear=gear.id;document.getElementById('editor').close();render();toast(t('gearSaved'));
  }
}
// 圖片僅以 object URL 預覽；明確拒絕此探索稿未支援的格式與過大檔案。
function previewPhotos(input){
  const files=Array.from(input.files||[]);
  releaseUnusedPhotos();
  const error=document.getElementById('form-error');const preview=document.getElementById('photo-previews');preview.innerHTML='';
  if(files.length>2||files.some(file=>!['image/jpeg','image/png'].includes(file.type)||file.size>10*1024*1024)){error.textContent=t('photoError');input.value='';return;}
  error.textContent='';
  photoDraft=files.map(file=>{const url=URL.createObjectURL(file);ownedUrls.add(url);return url;});
  preview.innerHTML=photoDraft.map((url,i)=>`<img src="${url}" alt="${escapeHtml(files[i].name)}">`).join('');
}
// hash 導覽保留瀏覽器上一頁習慣，並將鍵盤焦點送到主要內容。
function handleNavigation(){const view=location.hash.slice(1);state.view=['home','map','logs','gear','ai'].includes(view)?view:'home';render();window.scrollTo(0,0);document.getElementById('main').focus({preventScroll:true});}


// 本輪以戶外照片與個人紀錄為主，沿用 v1 的本機操作流程。
Object.assign(words.zh,{
 home:'總覽',logs:'魚獲紀錄',ai:'AI 策略',logsShort:'紀錄',aiShort:'策略',
 greeting:'每一趟，都值得留下。',greetingSub:'看看今天的條件，挑一片熟悉的水，帶回新的故事。',
 adviceLabel:'今日靈感 · AI 示意',adviceTitle:'沿著岸邊，<br>找回自己的節奏。',
 adviceText:'從草邊與倒木開始，用熟悉的軟蟲釣組慢慢搜索。今天的微風，適合把時間留給水邊。',
 discuss:'一起規劃',watersTitle:'總有一片水，想再回去。',allWaters:'釣魚地圖',recent:'把這一刻，留給下一次。',allLogs:'所有紀錄',
 forecast:'示意預報',weatherSource:'固定示意預報',footerNote:'互動草稿 · 照片為授權攝影示意，非實際釣點或個人魚獲；資料僅保留於本分頁。',
 useGear:'帶入策略討論',formSubtitle:'示意操作 · 資料僅保留於本分頁',save:'儲存紀錄',
 photosHint:'選填，最多 2 張 JPEG／PNG，每張 10 MB 以內。',
});
Object.assign(words.en,{
 home:'Overview',map:'Fishing map',logs:'Catch journal',gear:'My gear',ai:'AI strategy',
 greeting:'Every trip. A story to keep.',greetingSub:'Check the conditions. Find your water. Come back with a new story.',
 adviceLabel:'DAILY INSPIRATION · AI PREVIEW',adviceTitle:'Find your water.<br>Set your own pace.',
 adviceText:'Start at the weed edges and fallen timber. Take a familiar soft-plastic rig and let a light breeze set the pace.',
 discuss:'Plan this trip',watersTitle:'Some waters call you back.',allWaters:'Fishing map',recent:'Small moments. Lasting memories.',allLogs:'All catches',
 forecast:'Sample forecast',weatherSource:'Sample forecast',footerNote:'Interactive concept · Licensed photographs illustrate the design, not actual spots or personal catches. Data stays in this tab.',
 formSubtitle:'Demo · data stays in this tab',save:'Save catch',photosHint:'Optional. Up to 2 JPEG or PNG images, 10 MB each.',
});
// 文案原則：Avoid unnecessary secondary labels and description. Let the layout do the explaining.
Object.assign(words.zh, {
 record:'新增魚獲', watersTitle:'我的水域', recent:'最近魚獲', logsTitle:'魚獲紀錄', mapTitle:'釣魚地圖', gearTitle:'裝備組合', aiTitle:'AI 策略',
 adviceLabel:'AI 當日建議 · 示意', adviceTitle:'沿草邊慢速搜索',
 adviceText:'先找倒木與遮蔭，用熟悉的軟蟲釣組，放慢收線。',
 footerNote:'互動草稿 · 攝影素材僅作示意 · 重新整理後重設',
 formSubtitle:'示意操作 · 資料保留於本分頁',
});
Object.assign(words.en, {
 watersTitle:'My waters', recent:'Recent catches', logsTitle:'Catch journal', mapTitle:'Fishing map', gearTitle:'My gear', aiTitle:'AI strategy',
 adviceLabel:'DAILY AI BRIEF · PREVIEW', adviceTitle:'Work the edges. Slow your retrieve.',
 adviceText:'Look for fallen timber and shade. Use a familiar soft plastic and slow your retrieve.',
 footerNote:'Interactive concept · Illustrative photography · Resets on reload',
});
// 首頁魚獲以橫式照片與文字組合，保留瀏覽紀錄的重點。
function journalCard(record){return `<button class="journal-card" data-action="catch-detail" data-id="${record.id}"><div class="journal-photo">${catchImage(record)}</div><div class="journal-copy"><time datetime="${record.date}">${record.date.slice(5).replace('-','.')}<span> / ${record.time}</span></time><h3>${nameOf(species,record.species)}</h3><p>${waterLabel(record.water)}</p><div class="journal-bottom"><span>${nameOf(methods,record.method)}</span><strong>${escapeHtml(record.size)||'—'} <small>cm</small></strong></div></div></button>`;}
// 只在內容超出容器時顯示輪播箭頭，並同步兩端的停用狀態。
function updateWaterControls(){const strip=document.getElementById('water-strip');const controls=document.querySelector('.arrow-controls');if(!strip||!controls){if(controls)controls.hidden=true;return;}controls.hidden=strip.scrollWidth<=strip.clientWidth+3;controls.children[0].disabled=strip.scrollLeft<3;controls.children[1].disabled=strip.scrollLeft+strip.clientWidth>=strip.scrollWidth-3;}
document.addEventListener('scroll',e=>{if(e.target.id==='water-strip')updateWaterControls();},true);
window.addEventListener('resize',updateWaterControls);

document.addEventListener('click',handleAction);
document.addEventListener('submit',handleSubmit);
document.addEventListener('input',event=>{
  if(event.target.id==='catch-search'){state.query=event.target.value;document.getElementById('catch-results').innerHTML=catchResults();}
  if(event.target.id==='position-search')renderPositionWaters();
});
document.addEventListener('change',event=>{
  if(event.target.id==='empty-toggle'){state.empty=event.target.checked;state.messages=[];state.query='';state.logFilter='all';render();}
  if(event.target.dataset.context)state.context[event.target.dataset.context]=event.target.checked;
  if(event.target.id==='photo-input')previewPhotos(event.target);
  if(event.target.id==='weather-date')state.date=event.target.value;
});
// 照片載入狀態保留直框尺寸，失敗時提供重試。
function updateDetailPhotoStatus(event) {
  const image=event.target;
  if(!image.classList?.contains('catch-detail-image'))return;
  const ready=event.type==='load';
  image.closest('.catch-detail-frame').dataset.photoStatus=ready?'ready':'error';
  image.closest('button').setAttribute('aria-disabled',String(!ready));
}
const editor=document.getElementById('editor');
editor.addEventListener('load',updateDetailPhotoStatus,true);
editor.addEventListener('error',updateDetailPhotoStatus,true);
editor.addEventListener('keydown',event=>{
  if(!event.target.matches('[data-action="position-drop"]')||!positionPicker)return;
  const delta={ArrowLeft:[-4,0],ArrowRight:[4,0],ArrowUp:[0,-4],ArrowDown:[0,4]}[event.key];
  if(!delta)return;
  event.preventDefault();
  setPositionPoint((positionPicker.point?.x??50)+delta[0],(positionPicker.point?.y??50)+delta[1]);
});
editor.addEventListener('cancel',event=>{
  if(positionPicker){
    event.preventDefault();
    returnToCatchForm();
    return;
  }
  if(!editor.querySelector('.catch-detail-full:not([hidden])'))return;
  event.preventDefault();
  returnToCatchDetail(editor);
});
document.getElementById('editor').addEventListener('close',()=>{if(document.getElementById('editor').open)return;releaseUnusedPhotos();if(dialogFocus?.isConnected)dialogFocus.focus({preventScroll:true});else focusVisibleControl('[data-action="new-catch"]');});
window.addEventListener('hashchange',handleNavigation);
window.addEventListener('pagehide',()=>{for(const url of ownedUrls)URL.revokeObjectURL(url);ownedUrls.clear();clearTimeout(toastTimer);});
Object.assign(words.zh, {
  mapSub:'點魚獲標記，回看在那裡釣到的紀錄。',
  mapBlank:'這個水域還沒有魚獲標記。記魚獲時選擇位置，就會在這裡顯示。',
  catchPosition:'釣獲位置', choosePosition:'選擇釣獲位置',
  changePosition:'更改位置', removePosition:'清除位置', positionOptional:'可先儲存魚獲，之後再補位置。',
  viewOnMap:'在地圖查看', searchWater:'搜尋水域', searchWaterHint:'例如：青潭湖',
  noWaterMatches:'找不到這個示意水域。', dropPin:'在地圖放標記，可用方向鍵移動',
  positionHint:'點地圖放標記，再確認位置。', selectedPosition:'已選位置',
  examplePosition:'使用示意定位', confirmPosition:'確認位置',
});
Object.assign(words.en, {
  mapSub:'Tap a catch pin to revisit what you caught there.',
  mapBlank:'No catch pins on this water yet. Choose a location when you log a catch to see it here.',
  catchPosition:'Catch location', choosePosition:'Choose catch location',
  changePosition:'Change location', removePosition:'Clear location', positionOptional:'You can save the catch and add its location later.',
  viewOnMap:'View on map', searchWater:'Find a water', searchWaterHint:'e.g. Qingtan Lake',
  noWaterMatches:'No matching sample waters.', dropPin:'Drop a pin on the map or move it with the arrow keys',
  positionHint:'Tap the map to drop a pin, then confirm.', selectedPosition:'Location selected',
  examplePosition:'Use sample location', confirmPosition:'Confirm location',
});

handleNavigation();
