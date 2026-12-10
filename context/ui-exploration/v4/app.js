/* ==========================================================================
   FishSniper v4 · Plan B: Clean Dark Mode + Light Glass Prototype
   - 3 Clean Translucent Glass Presets (Zero Skeuomorphism)
   - ZERO forbidden colors (No yellow, pink, purple, orange, red)
   - Architectural radius hierarchy (0px flush chrome / 16px cards / 8-10px controls)
   - Real catch photos: assets/IMG_6243.png & assets/IMG_6215.png (3:4 portrait)
   - Complete interactive flows matching context/project-overview.md
   ========================================================================== */
'use strict';

const STYLE_PRESETS = [
  { id: 'dark-glass', swatch: 'swatch-dark-glass', zh: '暗夜輕玻璃', en: 'Dark Glass', descZh: '黑主綠輔 · 極光漸層與半透明薄層', descEn: 'Black + Emerald · Clean Translucent Glass', themeColor: '#04090D' },
  { id: 'light-glass', swatch: 'swatch-light-glass', zh: '冰湖輕玻璃', en: 'Light Glass', descZh: '白主綠輔 · 冰湖薄霧與半透明白層', descEn: 'White + Jade · Frosted Daylight Glass', themeColor: '#EEF5F4' },
  { id: 'oled-crisp', swatch: 'swatch-oled-crisp', zh: '純黑極簡', en: 'OLED Crisp', descZh: '純黑基底 · 極致對比輕量玻璃', descEn: 'True Black OLED · High-Contrast Glass', themeColor: '#000000' },
];

const params = new URLSearchParams(location.search);
const defaultStyle = document.documentElement.dataset.defaultStyle || 'dark-glass';
const legacyMap = { 'sonar-oled': 'dark-glass', 'glacier-jade': 'light-glass', 'reel-titanium': 'oled-crisp', 'mist-alpine': 'light-glass' };
const rawStyle = params.get('style') || (params.get('theme') === 'light' ? 'light-glass' : params.get('theme') === 'dark' ? 'dark-glass' : defaultStyle);
const mappedStyle = legacyMap[rawStyle] || rawStyle;
const initialStyle = STYLE_PRESETS.some(s => s.id === mappedStyle) ? mappedStyle : 'dark-glass';

const state = {
  language: params.get('lang') === 'en' ? 'en' : 'zh',
  style: initialStyle,
  loggedIn: true,
  view: 'home',
  empty: false,
  accountOpen: false,
  styleOpen: false,
  mapFog: false,
  water: 0,
  dayIndex: 0,
  pin: 'c1',
  zoom: 1,
  logFilter: 'all',
  query: '',
  gear: 'g1',
  context: { weather: true, logs: true, map: true, gear: true },
  messages: [],
};

/* Official 26 Freshwater Fish Species + "Not sure" (matching project-overview.md) */
const SPECIES_CATALOG = [
  { id: 'largemouth_bass', zh: '大嘴黑鱸', aliases: ['黑鱸', '加州鱸'], en: 'Largemouth bass' },
  { id: 'smallmouth_bass', zh: '小嘴黑鱸', aliases: ['小口鱸'], en: 'Smallmouth bass' },
  { id: 'striped_snakehead', zh: '線鱧', aliases: ['泰國鱧', '雷魚', '呆呆'], en: 'Striped snakehead' },
  { id: 'giant_snakehead', zh: '小盾鱧', aliases: ['魚虎', '紅線鱧'], en: 'Giant snakehead' },
  { id: 'northern_snakehead', zh: '烏鱧', aliases: ['黑魚', '七星鱧'], en: 'Northern snakehead' },
  { id: 'nile_tilapia', zh: '尼羅口孵非鯽', aliases: ['吳郭魚', '台灣鯛', '福壽魚'], en: 'Nile tilapia' },
  { id: 'peacock_bass', zh: '眼斑擬慈鯛', aliases: ['皇冠三間', '孔雀鱸'], en: 'Butterfly peacock bass' },
  { id: 'red_devil', zh: '紅魔鬼慈鯛', aliases: ['紅魔鬼', '珍珠石斑'], en: 'Red devil cichlid' },
  { id: 'jaguar_cichlid', zh: '虎斑慈鯛', aliases: ['花老虎', '美洲慈鯛'], en: 'Jaguar cichlid' },
  { id: 'culter', zh: '翹嘴鮊', aliases: ['曲腰魚', '總統魚'], en: 'Topmouth culter' },
  { id: 'sky_gazer', zh: '紅鰭鮊', aliases: ['大眼海鰱', '翹嘴'], en: 'Redfin culter' },
  { id: 'pale_chub', zh: '平頜鱲', aliases: ['溪哥', '紅貓'], en: 'Pale chub' },
  { id: 'candidia', zh: '台灣馬口魚', aliases: ['一枝花', '山鰱仔'], en: 'Taiwanese minnow' },
  { id: 'acrossocheilus', zh: '台灣石𩼧', aliases: ['石賓', '石班'], en: 'Taiwanese barbel' },
  { id: 'varicorhinus', zh: '台灣鏟頜魚', aliases: ['苦花', '鯝魚'], en: 'Taiwanese scraper' },
  { id: 'hemiculter', zh: '䱗條', aliases: ['白條', '海鰱仔'], en: 'Sharpbelly' },
  { id: 'common_carp', zh: '鯉魚', aliases: ['呆仔', '錦鯉'], en: 'Common carp' },
  { id: 'crucian_carp', zh: '鯽魚', aliases: ['土鯽', '河鯽'], en: 'Crucian carp' },
  { id: 'grass_carp', zh: '草魚', aliases: ['鯇魚'], en: 'Grass carp' },
  { id: 'bighead_carp', zh: '鱅魚', aliases: ['大頭鰱'], en: 'Bighead carp' },
  { id: 'channel_catfish', zh: '斑點叉尾鮰', aliases: ['美洲鯰魚', '河鯰'], en: 'Channel catfish' },
  { id: 'walking_catfish', zh: '塘虱魚', aliases: ['土虱', '鬍子鯰'], en: 'Walking catfish' },
  { id: 'bluegill', zh: '藍鰓太陽魚', aliases: ['太陽魚', '藍鰓'], en: 'Bluegill' },
  { id: 'crappie', zh: '黑莓鱸', aliases: ['花鯽', '莓鱸'], en: 'Black crappie' },
  { id: 'rainbow_trout', zh: '虹鱒', aliases: ['鱒魚'], en: 'Rainbow trout' },
  { id: 'pleco', zh: '琵琶鼠魚', aliases: ['垃圾魚', '清道夫'], en: 'Armored catfish' },
  { id: 'unknown', zh: '不確定', aliases: ['未知', '不清楚'], en: 'Not sure' },
];

const METHODS = {
  lure: ['路亞', 'Lure'],
  front: ['前打', 'Front-drag'],
  bottom: ['沉底', 'Bottom'],
  pole: ['手竿', 'Pole'],
  fly: ['飛蠅', 'Fly'],
  other: ['其他', 'Other'],
};

const WATERS = [
  { zh: '青潭湖 · 北岸木棧道', en: 'Qingtan Lake · North Dock', kind: ['湖泊 · 結構木棧', 'Lake · timber dock'], coords: '24.9582°N, 121.5416°E', thumb: 'assets/lake.webp' },
  { zh: '青潭溪 · 淺草河岸', en: 'Qingtan Creek · Grass Bank', kind: ['溪流 · 草邊淺場', 'Creek · grassy bank'], coords: '24.9514°N, 121.5489°E', thumb: 'assets/creek.webp' },
  { zh: '松林埤 · 倒木深槽', en: 'Pine Pond · Fallen Timber', kind: ['埤塘 · 岸邊倒木', 'Pond · fallen timber'], coords: '24.9468°N, 121.5342°E', thumb: 'assets/pond.webp' },
  { zh: '翡翠上游 · 岩壁灣', en: 'Feicui Cove · Rock Ledge', kind: ['水庫 · 岩岸深水', 'Reservoir · rock ledge'], coords: '24.9110°N, 121.5821°E', thumb: 'assets/lake.webp' },
];

/* 7-Day Dynamic Forecast Table (varies live when scrubbing dates!) */
const FORECAST_DAYS = [
  { date: '2026-11-02', shortZh: '11/2 今', shortEn: 'Nov 2', condZh: '多雲微風', condEn: 'Partly cloudy', temp: 24, lo: 20, hi: 26, rain: 20, wind: 2.4, dirZh: '東北風', dirEn: 'NE wind', pressure: 1014, hourlyT: [20, 22, 24, 26, 25, 23, 21], hourlyP: [1015, 1015, 1014, 1013, 1013, 1014, 1015], hourlyR: [10, 10, 20, 20, 15, 10, 10], hourlyW: [1.4, 1.8, 2.4, 2.7, 2.3, 1.9, 1.5] },
  { date: '2026-11-03', shortZh: '11/3 二', shortEn: 'Nov 3', condZh: '晴朗穩定', condEn: 'Clear sky', temp: 25, lo: 21, hi: 27, rain: 10, wind: 1.8, dirZh: '東風', dirEn: 'E wind', pressure: 1016, hourlyT: [21, 23, 25, 27, 26, 24, 22], hourlyP: [1016, 1016, 1016, 1015, 1015, 1016, 1017], hourlyR: [5, 5, 10, 10, 5, 5, 5], hourlyW: [1.1, 1.4, 1.8, 2.1, 1.9, 1.5, 1.2] },
  { date: '2026-11-04', shortZh: '11/4 三', shortEn: 'Nov 4', condZh: '陰天降壓', condEn: 'Overcast', temp: 22, lo: 19, hi: 24, rain: 45, wind: 3.6, dirZh: '北風', dirEn: 'N wind', pressure: 1009, hourlyT: [19, 20, 22, 24, 23, 21, 20], hourlyP: [1012, 1011, 1009, 1008, 1008, 1009, 1010], hourlyR: [25, 35, 45, 40, 35, 30, 25], hourlyW: [2.6, 3.1, 3.6, 4.0, 3.5, 3.0, 2.4] },
  { date: '2026-11-05', shortZh: '11/5 四', shortEn: 'Nov 5', condZh: '短暫陣雨', condEn: 'Light showers', temp: 21, lo: 18, hi: 22, rain: 65, wind: 4.1, dirZh: '東北風', dirEn: 'NE wind', pressure: 1007, hourlyT: [18, 19, 21, 22, 21, 20, 19], hourlyP: [1008, 1007, 1007, 1006, 1007, 1008, 1009], hourlyR: [50, 60, 65, 55, 45, 40, 30], hourlyW: [3.2, 3.8, 4.1, 4.4, 3.9, 3.3, 2.7] },
  { date: '2026-11-06', shortZh: '11/6 五', shortEn: 'Nov 6', condZh: '雨後轉晴', condEn: 'Clearing', temp: 23, lo: 19, hi: 25, rain: 15, wind: 2.1, dirZh: '微風', dirEn: 'Light breeze', pressure: 1013, hourlyT: [19, 21, 23, 25, 24, 22, 20], hourlyP: [1011, 1012, 1013, 1013, 1014, 1014, 1015], hourlyR: [20, 15, 15, 10, 10, 10, 5], hourlyW: [1.5, 1.8, 2.1, 2.3, 2.0, 1.6, 1.2] },
  { date: '2026-11-07', shortZh: '11/7 六', shortEn: 'Nov 7', condZh: '薄雲微涼', condEn: 'Mild clouds', temp: 24, lo: 20, hi: 26, rain: 10, wind: 1.9, dirZh: '東風', dirEn: 'E wind', pressure: 1017, hourlyT: [20, 22, 24, 26, 25, 23, 21], hourlyP: [1016, 1017, 1017, 1016, 1016, 1017, 1018], hourlyR: [5, 10, 10, 10, 10, 5, 5], hourlyW: [1.2, 1.5, 1.9, 2.0, 1.8, 1.4, 1.1] },
  { date: '2026-11-08', shortZh: '11/8 日', shortEn: 'Nov 8', condZh: '晴時多雲', condEn: 'Mostly sunny', temp: 25, lo: 21, hi: 27, rain: 15, wind: 2.2, dirZh: '東北風', dirEn: 'NE wind', pressure: 1015, hourlyT: [21, 23, 25, 27, 26, 24, 22], hourlyP: [1016, 1016, 1015, 1014, 1014, 1015, 1016], hourlyR: [10, 10, 15, 15, 10, 10, 10], hourlyW: [1.5, 1.8, 2.2, 2.5, 2.1, 1.7, 1.3] },
];

/* Default Catches using ONLY IMG_6243.png and IMG_6215.png as required! */
let catches = [
  {
    id: 'c1',
    species: 'largemouth_bass',
    method: 'lure',
    water: 0,
    size: '38',
    weight: '860',
    date: '2026-10-30',
    time: '06:42',
    gear: 'g1',
    notes: '木棧道橋墩陰影處慢拖軟蟲，停頓 2 秒時猛烈咬口。',
    photos: ['assets/IMG_6243.png', 'assets/IMG_6215.png'],
    x: 42,
    y: 40,
  },
  {
    id: 'c2',
    species: 'largemouth_bass',
    method: 'lure',
    water: 1,
    size: '34',
    weight: '680',
    date: '2026-10-27',
    time: '16:18',
    gear: 'g2',
    notes: 'Daiwa Black Label 拋投草岸邊緣，中層抽停中魚。',
    photos: ['assets/IMG_6215.png', 'assets/IMG_6243.png'],
    x: 59,
    y: 56,
  },
  {
    id: 'c3',
    species: 'striped_snakehead',
    method: 'lure',
    water: 2,
    size: '44',
    weight: '1120',
    date: '2026-10-20',
    time: '07:05',
    gear: 'g2',
    notes: '倒木淺場水面系炸水咬口。',
    photos: ['assets/IMG_6243.png'],
    x: 68,
    y: 31,
  },
];

let gears = [
  {
    id: 'g1',
    name: ['Black Label 泛用槍柄', 'Black Label Casting'],
    method: 'lure',
    rod: '6′10″ M / Regular-Fast',
    reel: 'SV Boost Baitcaster',
    line: '12 lb Fluorocarbon',
    lure: '3.5″ Soft Plastic / Texas',
  },
  {
    id: 'g2',
    name: ['草岸精細直柄組', 'Shoreline Finesse'],
    method: 'lure',
    rod: '6′6″ ML / Fast',
    reel: '2500 Spinning',
    line: 'PE #0.8 · 8 lb Leader',
    lure: '3″ Shad / Wacky Rig',
  },
];

const words = {
  zh: {
    home: '總覽', map: '釣魚地圖', logs: '魚獲紀錄', gear: '裝備組合', ai: 'AI 策略',
    homeShort: '總覽', mapShort: '地圖', logsShort: '紀錄', gearShort: '裝備', aiShort: '策略',
    record: '新增魚獲',
    styleMenu: '介面風格',
    private: '僅自己可見',
    newAccount: '新帳號空狀態',
    sampleUser: 'Bobby Lin',
    sampleEmail: 'angler@fishsniper.app',
    signOut: '登出帳號',
    loginTitle: '個人淡水釣魚策略台',
    loginBtn: '使用 Google 帳號登入',
    rain: '降雨',
    pressure: '氣壓',
    hourly: '逐時預報與趨勢',
    briefTag: 'AI 當日策略',
    adviceTitle: '鎖定橋墩陰影與草岸邊緣',
    adviceDropTitle: '降壓變天，把握水面與淺場咬口',
    adviceText: '氣壓穩定微降，先從木棧道與草邊結構慢速搜尋，停頓 2–3 秒誘導攻擊。',
    adviceDropText: '氣壓下滑且雲層增厚，活性提升。建議加快搜索節奏並優先測試淺草與倒木區。',
    adviceEmptyTitle: '準備你的第一趟出釣紀錄',
    adviceEmptyText: '先挑一片水域查看天氣，上傳第一筆實拍魚獲後，策略將逐步對齊你的釣魚路線。',
    discuss: '進入 AI 討論',
    basis: '依據',
    recent: '最近實拍魚獲',
    allLogs: '全部紀錄',
    watersTitle: '常去水域',
    allWaters: '開啟地圖',
    gearTitle: '裝備組合',
    viewGear: '管理裝備',
    logsTitle: '魚獲紀錄',
    all: '全部',
    recentFilter: '近 7 天',
    search: '搜尋魚種、別名或釣法',
    mapTitle: '釣魚地圖',
    fogOn: '預覽定位迷霧',
    fogOff: '返回地圖',
    fogTitle: '授權位置以顯示周邊 5 km 水域',
    fogAllow: '取得我的位置',
    fogSkip: '略過，手動瀏覽',
    showCatch: '開啟魚獲詳情',
    newGear: '新增組合',
    edit: '編輯',
    useGear: '帶入 AI 策略',
    rod: '釣竿', reel: '捲線器', line: '釣線', lure: '餌／釣組',
    aiTitle: 'AI 策略室',
    context: '參考資料',
    contextWeather: '當日天氣', contextLogs: '私人魚獲', contextMap: '地圖標記', contextGear: '常用裝備',
    hello: '今天目標鎖定哪片水域？',
    helloText: '告訴我你的時間與目標魚種，我們結合預報、裝備與實拍紀錄擬定路線。',
    ask1: '只有一小時怎麼打？', ask2: '這把槍柄適合什麼釣組？', ask3: '分析我最近的魚獲規律',
    chatPlaceholder: '輸入水域、時間或目標魚種⋯',
    send: '送出',
    newTitle: '新增魚獲', editTitle: '編輯魚獲', detailTitle: '魚獲詳情',
    uploadPhoto: '選擇照片',
    loadDemoPhotos: '載入範例實拍 (IMG_6243 / 6215)',
    photosMax: '最多 2 張 · 3:4 直立裁切預覽',
    fullPhoto: '完整原圖',
    species: '官方魚種', speciesPlaceholder: '輸入關鍵字搜尋 (如：黑鱸、吳郭魚、Bass)',
    method: '釣法', selectMethod: '選擇釣法',
    size: '體長', weight: '重量', date: '日期', time: '時間',
    weatherField: '天氣', gearField: '裝備', notRecorded: '未記錄',
    notes: '觀察備註', notesPlaceholder: '記錄結構、水色、泳層或咬口節奏⋯',
    catchPosition: '釣獲位置', choosePosition: '地圖選點', changePosition: '更改位置', removePosition: '清除',
    viewOnMap: '在地圖查看',
    searchWater: '搜尋水域或地點', searchWaterHint: '輸入青潭湖、翡翠灣⋯',
    usePhotoGps: '套用照片 GPS 候選點 (1 km)',
    useDeviceGps: '使用裝置目前定位',
    confirmPosition: '確認位置',
    save: '儲存魚獲', cancel: '取消', close: '關閉',
    delete: '刪除紀錄', confirmDelete: '確認刪除',
    deleteTitle: '刪除這筆魚獲紀錄？',
    deleteText: '將從總覽、魚獲紀錄與釣魚地圖同步移除（重新整理可還原示意資料）。',
    deletePhotoTitle: '刪除目前照片？',
    deletePhotoText: '正式環境刪除照片會立即生效，取消編輯不會還原。',
    confirmDeletePhoto: '確認刪除照片',
    savedToast: '已安全上傳並更新魚獲紀錄',
    deletedToast: '已移除魚獲紀錄',
    photoDeletedToast: '已刪除照片',
    exifAppliedToast: '已自動帶入照片拍攝時間 (06:42) 與候選 GPS',
    speciesRequired: '請從官方魚種清單選取一項（找不到可選「不確定」）。',
    methodRequired: '請選擇釣法。',
    photoError: '最多上傳 2 張 JPEG／PNG 照片，每張 10 MB 以內。',
    weatherTitle: '逐時天氣與趨勢',
    temperature: '氣溫 (°C)', windSpeed: '風速 (m/s)',
    showCharts: '氣溫 (翠綠) 與氣壓 (冰青) 趨勢曲線',
    selectLocation: '切換或搜尋地點',
    basisTitle: '策略參考依據',
    noRecords: '還沒有私人魚獲紀錄',
    noRecordsText: '上傳第一張實拍照片，建立你的專屬釣魚路線。',
    noMatches: '沒有符合條件的魚獲',
    noMatchesText: '換個魚種關鍵字或切換時間篩選試試。',
    compareLink: '四畫面對照工作台',
  },
  en: {
    home: 'Overview', map: 'Fishing Map', logs: 'Catch Journal', gear: 'Gear Bench', ai: 'AI Strategy',
    homeShort: 'Today', mapShort: 'Map', logsShort: 'Journal', gearShort: 'Gear', aiShort: 'AI',
    record: 'Log Catch',
    styleMenu: 'UI Style',
    private: 'Private',
    newAccount: 'Empty account state',
    sampleUser: 'Bobby Lin',
    sampleEmail: 'angler@fishsniper.app',
    signOut: 'Sign out',
    loginTitle: 'Personal Freshwater Fishing Strategy',
    loginBtn: 'Continue with Google',
    rain: 'Rain',
    pressure: 'Pressure',
    hourly: 'Hourly forecast & trends',
    briefTag: 'AI Daily Brief',
    adviceTitle: 'Target dock shade & grass edges',
    adviceDropTitle: 'Falling pressure — hit shallow cover',
    adviceText: 'Steady barometric trend. Work slow soft plastics along timber pilings and grass edges with 2–3s pauses.',
    adviceDropText: 'Dropping pressure and thicker cloud cover trigger aggressive feeding. Speed up search baits around shallow grass.',
    adviceEmptyTitle: 'Start your personal field journal',
    adviceEmptyText: 'Pick a water to check conditions, then log your first catch photo to tailor future briefs.',
    discuss: 'Plan in AI Studio',
    basis: 'Basis',
    recent: 'Recent Catches',
    allLogs: 'All catches',
    watersTitle: 'Pinned Waters',
    allWaters: 'Open map',
    gearTitle: 'Gear Bench',
    viewGear: 'Manage gear',
    logsTitle: 'Catch Journal',
    all: 'All',
    recentFilter: 'Last 7 days',
    search: 'Search species, alias or method',
    mapTitle: 'Fishing Map',
    fogOn: 'Location fog prompt',
    fogOff: 'Return to map',
    fogTitle: 'Allow location to view waters within 5 km',
    fogAllow: 'Get my location',
    fogSkip: 'Skip, browse manually',
    showCatch: 'Open catch details',
    newGear: 'New setup',
    edit: 'Edit',
    useGear: 'Discuss in AI',
    rod: 'Rod', reel: 'Reel', line: 'Line', lure: 'Lure / Rig',
    aiTitle: 'AI Strategy Studio',
    context: 'Active Context',
    contextWeather: 'Forecast', contextLogs: 'My Catches', contextMap: 'Map Pins', contextGear: 'Gear Bench',
    hello: 'Where are you casting today?',
    helloText: 'Share your target species and time window—we’ll align weather, tackle, and your recent catches.',
    ask1: '1-hour quick session plan?', ask2: 'Best rigs for my casting rod?', ask3: 'Patterns in my recent catches',
    chatPlaceholder: 'Ask about spots, retrieve speed, or lures…',
    send: 'Send',
    newTitle: 'Log Catch', editTitle: 'Edit Catch', detailTitle: 'Catch Details',
    uploadPhoto: 'Upload Photo',
    loadDemoPhotos: 'Load sample catch (IMG_6243 / 6215)',
    photosMax: 'Up to 2 photos · 3:4 vertical frame',
    fullPhoto: 'Full photo',
    species: 'Official Species', speciesPlaceholder: 'Search 26 species (e.g. Bass, Snakehead, Tilapia)',
    method: 'Method', selectMethod: 'Select method',
    size: 'Length', weight: 'Weight', date: 'Date', time: 'Time',
    weatherField: 'Weather', gearField: 'Gear', notRecorded: 'Not recorded',
    notes: 'Field Notes', notesPlaceholder: 'Structure, water clarity, retrieve cadence…',
    catchPosition: 'Location', choosePosition: 'Pick on map', changePosition: 'Change', removePosition: 'Clear',
    viewOnMap: 'View on map',
    searchWater: 'Find water or place', searchWaterHint: 'Search Qingtan Lake, Feicui…',
    usePhotoGps: 'Use Photo GPS Candidate (1 km)',
    useDeviceGps: 'Use current device location',
    confirmPosition: 'Confirm pin',
    save: 'Save Catch', cancel: 'Cancel', close: 'Close',
    delete: 'Delete', confirmDelete: 'Confirm Delete',
    deleteTitle: 'Delete this catch record?',
    deleteText: 'Removes this catch from Overview, Journal, and Map (reload to reset demo data).',
    deletePhotoTitle: 'Delete current photo?',
    deletePhotoText: 'In production this deletes immediately and cannot be undone by canceling edits.',
    confirmDeletePhoto: 'Confirm Delete Photo',
    savedToast: 'Catch uploaded & synced',
    deletedToast: 'Catch deleted',
    photoDeletedToast: 'Photo removed',
    exifAppliedToast: 'Auto-filled photo timestamp (06:42) & GPS candidate',
    speciesRequired: 'Select an official species from the list (or choose "Not sure").',
    methodRequired: 'Please select a fishing method.',
    photoError: 'Up to 2 JPEG/PNG photos, max 10 MB each.',
    weatherTitle: 'Hourly Forecast & Trends',
    temperature: 'Temp (°C)', windSpeed: 'Wind (m/s)',
    showCharts: 'Temperature (Emerald) & Pressure (Cyan) Trends',
    selectLocation: 'Select or search location',
    basisTitle: 'Brief Context Basis',
    noRecords: 'No private catches yet',
    noRecordsText: 'Upload your first catch photo to build your private map and journal.',
    noMatches: 'No matching catches',
    noMatchesText: 'Try another species keyword or filter.',
    compareLink: 'Multi-Device Studio',
  },
};

/* Smooth Rounded Line Icons */
const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5H15v-6.5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v6.5H4.5A1.5 1.5 0 0 1 3 20Z',
  map: 'm3.5 5.5 5.5-2 6 2 5.5-2v15l-5.5 2-6-2-5.5 2Zm5.5-2v15m6-13v15',
  logs: 'M6 3.5h12A2 2 0 0 1 20 5.5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Zm2.5 5h7m-7 4h7m-7 4h4.5',
  gear: 'M5 9a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2l1 9.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Zm4-2V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M4.5 12.5h15m-7.5-2v4',
  ai: 'm12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4ZM19.5 3v3m-1.5-1.5h3',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  left: 'm15 6-6 6 6 6',
  pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
  lock: 'M6.5 11h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-7A1.5 1.5 0 0 1 6.5 11Zm2.5 0V7.5a3 3 0 0 1 6 0V11',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm5 11.5 4.5 4.5',
  close: 'm6.5 6.5 11 11m0-11-11 11',
  camera: 'M4 8.5A2 2 0 0 1 6 6.5h2l1.5-2h5l1.5 2h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Zm8 1.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7',
  send: 'm4 4 17 8-17 8 3.5-8Zm3.5 8H21',
  reset: 'M4.5 10.5a7.5 7.5 0 1 1 1.5 6M4.5 5v5.5H10',
  check: 'm5.5 12.5 4 4 9-9',
  palette: 'M12 3a9 9 0 0 0 0 18h1.5a2.5 2.5 0 0 0 2-4c-.6-.8-.2-2 .8-2h2.2A3.5 3.5 0 0 0 22 11.5C22 6.8 17.5 3 12 3Zm-4 7h.01M10 6.5h.01M14.5 6.5h.01M17.5 9.5h.01',
  wind: 'M3 8.5h11a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17.5h8',
  drop: 'M12 3.5C8 8.8 6 12 6 14.5a6 6 0 0 0 12 0c0-2.5-2-5.7-6-11Z',
  gauge: 'M4 15a8 8 0 1 1 16 0M12 15l3.5-4.5',
  cloud: 'M7.5 18h10a3.8 3.8 0 0 0 .5-7.5A5.5 5.5 0 0 0 7.2 9.2 4.2 4.2 0 0 0 7.5 18Z',
  alert: 'M12 4 3.5 19h17ZM12 10v4m0 2.5h.01',
  expand: 'M15 4h5v5m0-5-6 6M9 20H4v-5m0 5 6-6',
};

let toastTimer;
let dialogFocus;
let lastRenderedView = null;
let photoDraft = [];
let activePhotoIndex = 0;
let catchPositionDraft = null;
let positionPicker = null;
let selectedSpeciesDraft = '';
let speciesQueryDraft = '';
let comboboxOpen = false;
let comboboxActiveIdx = 0;
let isComposing = false;
const ownedUrls = new Set();

function t(key) { return words[state.language][key] ?? key; }
function loc(arr) { return Array.isArray(arr) ? arr[state.language === 'zh' ? 0 : 1] : arr; }
function esc(v) { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function icon(name) { return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name] || ICONS.ai}"/></svg>`; }

function speciesObj(id) { return SPECIES_CATALOG.find(s => s.id === id); }
function speciesName(id) {
  const s = speciesObj(id);
  return s ? (state.language === 'zh' ? s.zh : s.en) : t('notRecorded');
}
function methodName(id) { return METHODS[id] ? loc(METHODS[id]) : t('notRecorded'); }
function waterName(idx) { return idx === '' || !WATERS[Number(idx)] ? t('notRecorded') : (state.language === 'zh' ? WATERS[Number(idx)].zh : WATERS[Number(idx)].en); }
function waterShort(idx) { return waterName(idx).split(' · ')[0]; }
function activeForecast() { return FORECAST_DAYS[state.dayIndex] || FORECAST_DAYS[0]; }
function activeStyleObj() { return STYLE_PRESETS.find(s => s.id === state.style) || STYLE_PRESETS[0]; }

function visibleCatches() {
  return catches
    .filter(r => !state.empty || r.id.startsWith('local-'))
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
}
function visibleGears() {
  return gears.filter(g => !state.empty || g.id.startsWith('local-'));
}
function catchPosition(record) {
  if (!WATERS[record.water] || !Number.isFinite(record.x) || !Number.isFinite(record.y)) return null;
  return { water: Number(record.water), x: record.x, y: record.y };
}

function applyStyle(styleId) {
  const preset = STYLE_PRESETS.find(s => s.id === styleId) || STYLE_PRESETS[0];
  state.style = preset.id;
  document.documentElement.dataset.style = preset.id;
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', preset.themeColor);
  const url = new URL(location.href);
  url.searchParams.set('style', preset.id);
  history.replaceState(null, '', url);
}

/* Smooth Curved Bathymetric Contour SVG Backdrop */
function ensureAmbientField() {
  if (document.querySelector('.ambient-field')) return;
  const div = document.createElement('div');
  div.className = 'ambient-field';
  div.setAttribute('aria-hidden', 'true');
  div.innerHTML = `<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
    <path d="M-80 180 C 260 60, 480 310, 820 190 S 1260 80, 1540 220" stroke-width="1.3"/>
    <path d="M-80 245 C 280 120, 490 365, 835 245 S 1275 135, 1540 275" stroke-width="1.1"/>
    <path d="M-80 315 C 295 185, 510 420, 855 305 S 1290 195, 1540 335" stroke-width="0.9"/>
    <path d="M-60 680 C 300 540, 620 790, 980 650 S 1320 560, 1540 690" stroke-width="1.2"/>
    <path d="M-60 755 C 320 615, 640 865, 1000 725 S 1340 635, 1540 765" stroke-width="0.95"/>
  </svg>`;
  document.body.prepend(div);
}

/* Rounded Crystalline Bass Watermark (ZERO sharp corners) */
function crystalWatermark() {
  return `<svg class="crystal-watermark" viewBox="0 0 240 240" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="120" cy="120" r="96" opacity="0.45"/>
      <circle cx="120" cy="120" r="72" stroke-dasharray="6 8" opacity="0.38"/>
      <path d="M62 148 Q 92 78 176 72 Q 160 122 124 148 Q 95 168 62 148 Z" fill="currentColor" fill-opacity="0.16"/>
      <path d="M56 178 Q 120 158 186 178 Q 152 204 120 204 Q 88 204 56 178 Z" fill="currentColor" fill-opacity="0.14"/>
    </g>
  </svg>`;
}

/* Machined Baitcasting Rod & Silver/Emerald Lure SVG (ZERO orange/yellow/red!) */
function gearArtSvg() {
  return `<svg viewBox="0 0 460 110" role="img" aria-label="${t('gearTitle')}">
    <g stroke-linecap="round" stroke-linejoin="round">
      <path d="M40 86 Q 210 52 406 20" stroke="var(--muted)" stroke-width="3.2" fill="none"/>
      <path d="M40 86 L 106 73" stroke="var(--cyan)" stroke-width="10"/>
      <rect x="114" y="65" width="32" height="20" rx="10" fill="var(--surface-solid)" stroke="var(--green)" stroke-width="2.2"/>
      <circle cx="130" cy="75" r="5" fill="var(--green)"/>
      <path d="M390 23 V 68 Q 390 82 378 76" stroke="var(--muted)" stroke-width="1.8" fill="none"/>
      <rect x="368" y="65" width="16" height="26" rx="8" fill="var(--green)" stroke="var(--cyan)" stroke-width="1.8"/>
      <path d="M192 58 v-8 M258 46 v-8 M320 35 v-7 M368 27 v-6" stroke="var(--muted)" stroke-width="2"/>
    </g>
  </svg>`;
}

function weatherMiniSpark(fc) {
  const min = 15, max = 30;
  const pts = fc.hourlyT.map((v, i) => `${6 + i * 16},${32 - ((v - min) / (max - min)) * 24}`).join(' ');
  return `<svg width="108" height="36" viewBox="0 0 108 36" aria-hidden="true">
    <polyline points="${pts}" fill="none" stroke="var(--green)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${6 + 2 * 16}" cy="${32 - ((fc.hourlyT[2] - min) / (max - min)) * 24}" r="3.6" fill="var(--cyan)"/>
  </svg>`;
}

function navLinks(mobile = false) {
  return ['home', 'map', 'logs', 'gear', 'ai']
    .map(v => `<a href="#${v}" class="nav-link" ${state.view === v ? 'aria-current="page"' : ''}>${icon(v)}<span>${t(v + (mobile ? 'Short' : ''))}</span></a>`)
    .join('');
}

function stylePopoverHtml() {
  if (!state.styleOpen) return '';
  return `<div class="style-popover" role="dialog" aria-label="${t('styleMenu')}">
    <div class="style-popover-head">
      <span class="row">${icon('palette')}${t('styleMenu')}</span>
      <button type="button" class="btn ghost icon-only" style="width:32px;height:32px" data-action="close-popovers" aria-label="${t('close')}">${icon('close')}</button>
    </div>
    ${STYLE_PRESETS.map(p => `<button type="button" class="style-choice" data-action="set-style" data-style-id="${p.id}" aria-pressed="${state.style === p.id}">
      <span class="style-swatch ${p.swatch}" aria-hidden="true"></span>
      <span class="style-choice-copy">
        <strong>${state.language === 'zh' ? p.zh : p.en}</strong>
        <small>${state.language === 'zh' ? p.descZh : p.descEn}</small>
      </span>
      ${state.style === p.id ? icon('check') : ''}
    </button>`).join('')}
  </div>`;
}

function accountMenuHtml() {
  if (!state.accountOpen) return '';
  return `<div class="account-menu" role="menu" aria-label="${t('sampleUser')}">
    <div class="account-menu-head">
      <strong>${esc(t('sampleUser'))}</strong>
      <small>${esc(t('sampleEmail'))}</small>
    </div>
    <label class="row spread" style="font-size:12px;padding:4px 2px;cursor:pointer">
      <span>${t('newAccount')}</span>
      <input type="checkbox" class="switch-input" id="empty-toggle" ${state.empty ? 'checked' : ''}>
    </label>
    <a class="btn ghost" href="compare.html" style="justify-content:flex-start">${t('compareLink')}</a>
    <button type="button" class="btn caution" data-action="sign-out" role="menuitem">
      ${icon('alert')}<span>${t('signOut')}</span>
    </button>
  </div>`;
}

function renderLoginScreen() {
  const curStyle = activeStyleObj();
  document.getElementById('app').innerHTML = `
    <div class="login-screen">
      <section class="login-card surface-card">
        <div class="login-logo"><img src="assets/logo-crystal-bass.jpg" alt="FishSniper Logo"></div>
        <div>
          <h1 style="font-size:28px;color:var(--green-soft)">FishSniper</h1>
          <p class="muted" style="font-size:13px;margin-top:6px">${t('loginTitle')}</p>
        </div>
        <button type="button" class="btn google-btn" data-action="google-login">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="#0C845C" stroke-width="2.4"/><path d="M12 12h7" stroke="#0A7490" stroke-width="2.4" stroke-linecap="round"/></svg>
          <span>${t('loginBtn')}</span>
        </button>
        <div class="row wrap" style="justify-content:center;margin-top:4px">
          <div class="segmented">
            <button type="button" data-action="set-lang" data-lang="zh" aria-pressed="${state.language === 'zh'}">繁體中文</button>
            <button type="button" data-action="set-lang" data-lang="en" aria-pressed="${state.language === 'en'}">English</button>
          </div>
          <button type="button" class="btn" data-action="toggle-style-popover">
            ${icon('palette')}<span>${state.language === 'zh' ? curStyle.zh : curStyle.en}</span>
          </button>
        </div>
      </section>
      ${stylePopoverHtml()}
    </div>`;
}

function render() {
  ensureAmbientField();
  document.documentElement.lang = state.language === 'zh' ? 'zh-Hant' : 'en';
  document.documentElement.dataset.style = state.style;
  document.title = `FishSniper · ${t(state.view)}`;

  if (!state.loggedIn) {
    renderLoginScreen();
    return;
  }

  const pageChanged = lastRenderedView !== state.view;
  lastRenderedView = state.view;
  const curStyle = activeStyleObj();

  const brand = `<a class="brand" href="#home">
    <span class="brand-logo-wrap" aria-hidden="true"><img src="assets/logo-crystal-bass.jpg" alt=""></span>
    <span>FishSniper</span>
  </a>`;

  document.getElementById('app').innerHTML = `
    <aside class="desktop-sidebar">
      <div class="sidebar-inner">
        ${brand}
        <button type="button" class="btn primary sidebar-create" data-action="new-catch">${icon('plus')}<span>${t('record')}</span></button>
        <nav class="desktop-nav" aria-label="Workspace">${navLinks(false)}</nav>
        <div class="sidebar-bottom">
          <button type="button" class="btn style-pill-btn" data-action="toggle-style-popover" aria-expanded="${state.styleOpen}">
            <span class="row">${icon('palette')}<span>${state.language === 'zh' ? curStyle.zh : curStyle.en}</span></span>
            <span class="style-pill-dot" aria-hidden="true"></span>
          </button>
          <div class="sidebar-account">
            <button type="button" class="avatar-chip" data-action="toggle-account" aria-expanded="${state.accountOpen}" aria-haspopup="menu">
              <span class="avatar-circle" aria-hidden="true">B</span>
              <span>${esc(t('sampleUser'))}</span>
            </button>
            <button type="button" class="lang-btn" data-action="toggle-lang" aria-label="Language">${state.language === 'zh' ? 'EN' : '中'}</button>
            ${accountMenuHtml()}
          </div>
        </div>
      </div>
    </aside>

    <div class="workspace-shell">
      <header class="topbar">
        <div class="header-inner">
          ${brand}
          <div class="top-actions">
            <button type="button" class="lang-btn" data-action="toggle-style-popover" aria-label="${t('styleMenu')}" aria-expanded="${state.styleOpen}">${icon('palette')}</button>
            <button type="button" class="lang-btn" data-action="toggle-lang" aria-label="Language">${state.language === 'zh' ? 'EN' : '中'}</button>
            <button type="button" class="btn primary" data-action="new-catch" aria-label="${t('record')}">${icon('plus')}<span>${state.language === 'zh' ? '新增' : 'Log'}</span></button>
            <button type="button" class="lang-btn" data-action="toggle-account" aria-label="${t('sampleUser')}" aria-expanded="${state.accountOpen}">
              <span class="avatar-circle" style="width:28px;height:28px;font-size:12px">B</span>
            </button>
          </div>
          ${accountMenuHtml()}
        </div>
      </header>

      <main id="main" tabindex="-1">
        <div class="page${pageChanged ? ' page-enter' : ''}">${renderPage()}</div>
        <footer class="footer">
          <span>FishSniper · v4</span>
          <div class="row wrap">
            <a href="compare.html" class="text-link">${t('compareLink')}</a>
            <button type="button" class="text-link" data-action="toggle-style-popover">${icon('palette')}${state.language === 'zh' ? curStyle.zh : curStyle.en}</button>
          </div>
        </footer>
      </main>
    </div>

    <nav class="bottom-dock" aria-label="Mobile Navigation">${navLinks(true)}</nav>
    ${stylePopoverHtml()}`;
}

function renderPage() {
  return ({ home: homePage, map: mapPage, logs: logsPage, gear: gearPage, ai: aiPage })[state.view]();
}

/* ==========================================================================
   WORKSPACE 1: OVERVIEW (#home)
   Desktop: 12-Col Bento + 3 Side-by-Side Portrait 3:4 Cards + Tactical Stack
   Mobile:  Stacked Weather -> Swipeable 3:4 Portrait Story Deck -> Brief -> Gear
   ========================================================================== */
function homePage() {
  const list = visibleCatches();
  const fc = activeForecast();
  const gear = visibleGears()[0];
  const isDrop = fc.pressure <= 1010;

  return `<h1 class="sr-only">${t('home')}</h1>
    <section class="home-bento-top">
      <!-- Weather Instrument Deck -->
      <article class="weather-deck surface-card">
        <div class="weather-head-row">
          <button type="button" class="location-pill" data-action="location">
            ${icon('pin')}<span>${waterName(state.water)}</span>
          </button>
          <button type="button" class="text-link" data-action="weather">
            <span>${t('hourly')}</span>${icon('arrow')}
          </button>
        </div>

        <div class="day-scrub" role="group" aria-label="7-Day Forecast">
          ${FORECAST_DAYS.map((d, i) => `<button type="button" class="day-chip" data-action="select-day" data-day="${i}" aria-pressed="${state.dayIndex === i}">${state.language === 'zh' ? d.shortZh : d.shortEn}</button>`).join('')}
        </div>

        <div class="weather-hero-row">
          <div class="temp-readout">
            <strong class="degrees">${fc.temp}°</strong>
            <div class="weather-cond">
              <strong>${state.language === 'zh' ? fc.condZh : fc.condEn}</strong>
              <span>${fc.lo}–${fc.hi}°C</span>
            </div>
          </div>
          <div class="weather-dial">
            <div class="weather-orb">${icon('cloud')}</div>
            ${weatherMiniSpark(fc)}
          </div>
        </div>

        <div class="weather-metrics">
          <div class="metric-well">
            <small>${icon('drop')}${t('rain')}</small>
            <strong>${fc.rain}<span>%</span></strong>
          </div>
          <div class="metric-well">
            <small>${icon('wind')}${state.language === 'zh' ? fc.dirZh : fc.dirEn}</small>
            <strong>${fc.wind}<span>m/s</span></strong>
          </div>
          <div class="metric-well">
            <small>${icon('gauge')}${t('pressure')}</small>
            <strong>${fc.pressure}<span>hPa</span></strong>
          </div>
        </div>
      </article>

      <!-- AI Daily Tactical Brief -->
      <article class="brief-card surface-card">
        <div class="row spread">
          <span class="pill">${icon('ai')}${t('briefTag')}</span>
          <button type="button" class="text-link" data-action="basis">${t('basis')}</button>
        </div>
        <h2>${list.length ? t(isDrop ? 'adviceDropTitle' : 'adviceTitle') : t('adviceEmptyTitle')}</h2>
        <p>${list.length ? t(isDrop ? 'adviceDropText' : 'adviceText') : t('adviceEmptyText')}</p>
        <div class="brief-actions">
          <button type="button" class="btn soft-green" data-action="discuss-advice"><span>${t('discuss')}</span>${icon('arrow')}</button>
        </div>
        ${crystalWatermark()}
      </article>
    </section>

    <section class="home-bento-bottom">
      <!-- Portrait 3:4 Trophy Catches (Grid on Desktop / Horizontal Story Deck on Mobile) -->
      <div>
        <div class="section-head">
          <h2>${t('recent')}</h2>
          <a href="#logs" class="text-link">${t('allLogs')}${icon('arrow')}</a>
        </div>
        ${list.length
          ? `<div class="portrait-catch-strip">${list.slice(0, 3).map(portraitCatchCard).join('')}</div>`
          : emptyState('noRecords', 'noRecordsText')}
      </div>

      <!-- Right Tactical Stack: Pinned Waters + Active Gear Setup -->
      <div class="home-side-stack">
        <section class="mini-waters-card surface-card">
          <div class="section-head" style="margin-bottom:0">
            <h2>${t('watersTitle')}</h2>
            <a href="#map" class="text-link">${t('allWaters')}${icon('arrow')}</a>
          </div>
          <div class="water-pill-list">
            ${WATERS.slice(0, 3).map((w, i) => {
              const count = list.filter(c => Number(c.water) === i).length;
              return `<button type="button" class="water-row-btn" data-action="open-water" data-id="${i}">
                <span class="water-row-thumb"><img src="${w.thumb}" alt="" loading="lazy" decoding="async"></span>
                <span class="water-row-copy">
                  <strong>${state.language === 'zh' ? w.zh : w.en}</strong>
                  <small>${loc(w.kind)}</small>
                </span>
                <span class="pill">${count}</span>
              </button>`;
            }).join('')}
          </div>
        </section>

        <section class="gear-snapshot-card surface-card">
          <div class="section-head" style="margin-bottom:0">
            <h2>${t('gearTitle')}</h2>
            <a href="#gear" class="text-link">${t('viewGear')}${icon('arrow')}</a>
          </div>
          ${gear
            ? `<div class="gear-art-well">${gearArtSvg()}</div>
               <strong style="font-size:15px">${esc(loc(gear.name))}</strong>
               <div class="gear-spec-pills">
                 <span>${esc(gear.rod)}</span>
                 <span>${esc(gear.reel)}</span>
                 <span>${esc(gear.lure)}</span>
               </div>`
            : `<p class="muted" style="font-size:13px">${t('notRecorded')}</p>`}
        </section>
      </div>
    </section>`;
}

/* Upright 3:4 Portrait Catch Card (Uses IMG_6243.png / IMG_6215.png!) */
function portraitCatchCard(record) {
  const photo = record.photos[0];
  return `<button type="button" class="portrait-card" data-action="catch-detail" data-id="${record.id}">
    ${photo
      ? `<img src="${esc(photo)}" alt="${esc(speciesName(record.species))}" loading="lazy" decoding="async">`
      : `<div style="height:100%;display:grid;place-items:center;color:var(--green)">${icon('camera')}</div>`}
    <div class="portrait-top-badges">
      <span class="photo-glass-chip">${methodName(record.method)}</span>
      ${record.photos.length > 1 ? `<span class="photo-glass-chip">1/${record.photos.length}</span>` : ''}
    </div>
    <div class="portrait-glass-footer">
      <div class="row spread">
        <strong>${esc(speciesName(record.species))}</strong>
        <span class="portrait-size">${record.size ? `${esc(record.size)} cm` : '—'}</span>
      </div>
      <span class="portrait-meta">${esc(waterShort(record.water))} · ${record.date.slice(5).replace('-', '.')} ${record.time}</span>
    </div>
  </button>`;
}

function emptyState(titleKey, textKey, showCta = true) {
  return `<div class="empty-state">
    ${icon('camera')}
    <h3>${t(titleKey)}</h3>
    <p class="muted" style="font-size:13px;max-width:32ch">${t(textKey)}</p>
    ${showCta ? `<button type="button" class="btn primary" data-action="new-catch">${icon('plus')}<span>${t('record')}</span></button>` : ''}
  </div>`;
}

/* ==========================================================================
   WORKSPACE 2: FISHING MAP (#map)
   ========================================================================== */
function mapArtSvg(waterIdx) {
  const shapes = [
    'M180 205 C 225 96, 415 98, 490 164 C 550 220, 540 315, 458 362 C 375 410, 278 408, 215 344 C 158 286, 152 248, 180 205 Z',
    'M355 -20 C 510 50, 260 125, 372 215 C 470 295, 228 335, 330 410 C 400 462, 392 520, 308 610 L 422 610 C 505 502, 468 418, 404 366 C 340 314, 488 268, 448 206 C 408 144, 358 128, 468 62 L 478 -20 Z',
    'M168 290 C 156 196, 250 124, 386 146 C 512 166, 526 248, 496 318 C 462 396, 390 426, 304 408 C 216 390, 178 358, 168 290 Z',
    'M140 165 C 235 110, 465 102, 545 186 C 605 250, 560 365, 440 398 C 325 430, 182 390, 148 310 C 118 242, 108 192, 140 165 Z',
  ];
  const contours = Array.from({ length: 13 }, (_, i) => {
    const y = i * 46 - 16;
    return `<path d="M-24 ${y} C 180 ${y - 46}, 260 ${y + 44}, 430 ${y - 8} S 610 ${y - 48}, 724 ${y - 16}"/>`;
  }).join('');
  return `<svg class="map-drawing" viewBox="0 0 700 560" preserveAspectRatio="none" aria-hidden="true">
    <rect width="700" height="560" fill="var(--map-land)"/>
    <g fill="none" stroke="var(--map-contour)" stroke-linecap="round" opacity="0.72">${contours}</g>
    <path d="M18 518 Q 178 426, 148 330 T 210 88 L 285 10 M712 456 Q 538 446, 544 316 T 598 122 L 692 64" fill="none" stroke="var(--map-road)" stroke-width="4" stroke-linecap="round" stroke-dasharray="10 8"/>
    <path d="${shapes[waterIdx % shapes.length]}" fill="var(--map-water)" stroke="var(--map-shore)" stroke-width="15" stroke-linejoin="round"/>
    <path d="${shapes[waterIdx % shapes.length]}" fill="none" stroke="var(--map-water-edge)" stroke-width="2.2" stroke-linejoin="round"/>
  </svg>
  <span class="water-badge-overlay">${esc(waterShort(waterIdx))}</span>`;
}

function mapPage() {
  const list = visibleCatches().filter(r => catchPosition(r)?.water === state.water);
  const selected = list.find(r => r.id === state.pin) ?? list[0];
  state.pin = selected?.id ?? null;

  const pins = list.map((r, i) => `<button type="button" class="map-pin" data-action="pin" data-id="${r.id}"
    style="left:${r.x}%;top:${r.y}%" aria-pressed="${r.id === selected?.id}"
    aria-label="${esc(speciesName(r.species))}" ${state.mapFog ? 'disabled tabindex="-1"' : ''}>
    ${String(i + 1).padStart(2, '0')}
  </button>`).join('');

  return `<div class="workspace-header">
      <h1>${t('mapTitle')}</h1>
      <div class="row wrap">
        <div class="segmented">
          ${WATERS.slice(0, 3).map((_, i) => `<button type="button" data-action="map-water" data-id="${i}" aria-pressed="${state.water === i}">${waterShort(i)}</button>`).join('')}
        </div>
        <button type="button" class="btn" data-action="toggle-fog">${icon('pin')}<span>${t(state.mapFog ? 'fogOff' : 'fogOn')}</span></button>
      </div>
    </div>

    <div class="map-shell">
      <div class="map-stage">
        <div class="map-scene" id="map-scene" style="transform:scale(${state.zoom})">
          ${mapArtSvg(state.water)}
          ${pins}
        </div>
        ${state.mapFog ? `<div class="map-fog-overlay">
          <div class="map-fog-card">
            <h3>${t('fogTitle')}</h3>
            <button type="button" class="btn primary" data-action="fog-allow">${icon('pin')}<span>${t('fogAllow')}</span></button>
            <button type="button" class="btn ghost" data-action="fog-skip">${t('fogSkip')}</button>
          </div>
        </div>` : ''}
        <div class="map-floating-tools">
          <button type="button" class="btn icon-only" data-action="zoom-in" aria-label="Zoom in" ${state.mapFog ? 'disabled' : ''}>${icon('plus')}</button>
          <button type="button" class="btn icon-only" data-action="zoom-out" aria-label="Zoom out" ${state.mapFog ? 'disabled' : ''}>${icon('minus')}</button>
          <button type="button" class="btn icon-only" data-action="zoom-reset" aria-label="Reset" ${state.mapFog ? 'disabled' : ''}>${icon('reset')}</button>
        </div>
        <div class="map-attribution-pill">
          <strong>© Mapbox · OpenStreetMap</strong>
          <span class="mono">${WATERS[state.water]?.coords || ''}</span>
        </div>
      </div>

      <aside class="map-inspector surface-card">
        ${selected ? `
          <div class="map-inspector-portrait">
            <img src="${esc(selected.photos[0] || 'assets/IMG_6243.png')}" alt="${esc(speciesName(selected.species))}" decoding="async">
          </div>
          <div class="row spread">
            <h2 style="font-size:20px">${esc(speciesName(selected.species))}</h2>
            <span class="pill">${methodName(selected.method)}</span>
          </div>
          <div class="stat-trio">
            <div><small>${t('size')}</small><strong>${selected.size ? `${esc(selected.size)} cm` : '—'}</strong></div>
            <div><small>${t('date')}</small><strong>${selected.date.slice(5).replace('-', '.')}</strong></div>
            <div><small>${t('time')}</small><strong>${selected.time}</strong></div>
          </div>
          ${selected.notes ? `<p class="muted" style="font-size:13px">${esc(selected.notes)}</p>` : ''}
          <button type="button" class="btn primary" style="margin-top:auto" data-action="catch-detail" data-id="${selected.id}">
            <span>${t('showCatch')}</span>${icon('arrow')}
          </button>
        ` : `<div class="empty-state" style="height:100%;align-content:center">
            ${icon('pin')}
            <h3>${esc(waterShort(state.water))}</h3>
            <button type="button" class="btn primary" data-action="new-catch">${icon('plus')}<span>${t('record')}</span></button>
          </div>`}
      </aside>
    </div>`;
}

/* ==========================================================================
   WORKSPACE 3: CATCH JOURNAL (#logs) — Portrait 3:4 Responsive Gallery
   ========================================================================== */
function logsPage() {
  return `<div class="workspace-header">
      <div class="row">
        <h1>${t('logsTitle')}</h1>
        <span class="pill">${icon('lock')}${t('private')}</span>
      </div>
      <div class="row wrap">
        <div class="segmented">
          <button type="button" data-action="filter" data-id="all" aria-pressed="${state.logFilter === 'all'}">${t('all')}</button>
          <button type="button" data-action="filter" data-id="recent" aria-pressed="${state.logFilter === 'recent'}">${t('recentFilter')}</button>
        </div>
        <label class="search-capsule">
          ${icon('search')}
          <input id="catch-search" type="search" value="${esc(state.query)}" placeholder="${t('search')}" aria-label="${t('search')}">
        </label>
      </div>
    </div>
    <div id="catch-results" class="journal-gallery" aria-live="polite">${catchResultsHtml()}</div>`;
}

function catchResultsHtml() {
  let list = visibleCatches();
  if (!list.length) return emptyState('noRecords', 'noRecordsText');
  if (state.logFilter === 'recent') {
    list = list.filter(r => r.date >= '2026-10-27' && r.date <= '2026-11-02');
  }
  const q = state.query.toLocaleLowerCase().trim();
  if (q) {
    list = list.filter(r => {
      const sp = speciesObj(r.species);
      const hay = [sp?.zh, sp?.en, ...(sp?.aliases || []), ...(METHODS[r.method] || []), waterName(r.water)].join(' ').toLocaleLowerCase();
      return hay.includes(q);
    });
  }
  return list.length
    ? list.map(portraitCatchCard).join('')
    : emptyState('noMatches', 'noMatchesText', false);
}

/* ==========================================================================
   WORKSPACE 4: GEAR BENCH (#gear)
   ========================================================================== */
function gearPage() {
  return `<div class="workspace-header">
      <h1>${t('gearTitle')}</h1>
      <button type="button" class="btn primary" data-action="new-gear">${icon('plus')}<span>${t('newGear')}</span></button>
    </div>
    <div class="gear-bench">
      ${visibleGears().map(g => `<article class="gear-card surface-card">
        <div class="row spread">
          <span class="pill">${methodName(g.method)}</span>
          <button type="button" class="text-link" data-action="edit-gear" data-id="${g.id}">${t('edit')}</button>
        </div>
        <div class="gear-art-well">${gearArtSvg()}</div>
        <h2 style="font-size:18px">${esc(loc(g.name))}</h2>
        <div class="gear-spec-grid">
          ${['rod', 'reel', 'line', 'lure'].map(k => `<div class="gear-spec-cell"><small>${t(k)}</small><strong>${esc(g[k]) || '—'}</strong></div>`).join('')}
        </div>
        <button type="button" class="btn soft-green" style="margin-top:auto" data-action="discuss-gear" data-id="${g.id}">
          ${icon('ai')}<span>${t('useGear')}</span>
        </button>
      </article>`).join('')}
      <button type="button" class="add-gear-card" data-action="new-gear">
        ${icon('plus')}
        <strong>${t('newGear')}</strong>
      </button>
    </div>`;
}

/* ==========================================================================
   WORKSPACE 5: AI STRATEGY STUDIO (#ai)
   ========================================================================== */
function aiPage() {
  const fc = activeForecast();
  const gear = visibleGears().find(g => g.id === state.gear) || visibleGears()[0];
  const ctxMeta = {
    weather: `${waterShort(state.water)} · ${fc.temp}°C · ${fc.pressure} hPa`,
    logs: `${visibleCatches().length} ${state.language === 'zh' ? '筆實拍紀錄' : 'catches'}`,
    map: waterShort(state.water),
    gear: gear ? loc(gear.name) : t('notRecorded'),
  };

  return `<div class="workspace-header">
      <div class="row">
        <h1>${t('aiTitle')}</h1>
        <span class="pill">${icon('ai')}${t('briefTag')}</span>
      </div>
    </div>
    <div class="ai-studio">
      <section class="chat-card surface-card">
        <div class="messages" id="messages" aria-live="polite">
          <div class="bubble agent">
            <strong style="display:block;font-size:17px;margin-bottom:4px">${t('hello')}</strong>
            <span class="muted">${t('helloText')}</span>
          </div>
          ${state.messages.map(m => `<div class="bubble ${m.role}">
            <p>${esc(m.text)}</p>
            ${m.sources?.length ? `<div class="row wrap" style="margin-top:8px;gap:5px">${m.sources.map(k => `<span class="pill">${t('context' + k[0].toUpperCase() + k.slice(1))}</span>`).join('')}</div>` : ''}
          </div>`).join('')}
        </div>
        <div class="prompt-strip">
          ${['ask1', 'ask2', 'ask3'].map(k => `<button type="button" class="prompt-chip" data-action="prompt" data-id="${k}">${t(k)}</button>`).join('')}
        </div>
        <form class="composer" id="chat-form">
          <textarea id="chat-input" name="message" rows="1" maxlength="800" required placeholder="${t('chatPlaceholder')}" aria-label="${t('chatPlaceholder')}"></textarea>
          <button type="submit" class="btn primary icon-only" aria-label="${t('send')}">${icon('send')}</button>
        </form>
      </section>

      <aside class="context-rack surface-card">
        <h3>${t('context')}</h3>
        ${['weather', 'logs', 'map', 'gear'].map(k => `<label class="context-toggle">
          <div>
            <strong>${t('context' + k[0].toUpperCase() + k.slice(1))}</strong>
            <small>${esc(ctxMeta[k])}</small>
          </div>
          <input type="checkbox" class="switch-input" data-context="${k}" ${state.context[k] ? 'checked' : ''}>
        </label>`).join('')}
      </aside>
    </div>`;
}

function sendAiMessage(text, kind = 'ask1') {
  if (!text.trim()) return;
  const fc = activeForecast();
  const sources = Object.keys(state.context).filter(k => state.context[k]);
  state.messages.push({ role: 'user', text: text.trim() });

  let reply;
  if (!sources.length) {
    reply = state.language === 'zh'
      ? '未啟用個人資料，建議先以泛用軟蟲沿岸邊陰影與結構區慢速搜索。'
      : 'No personal context toggled. Start with a finesse soft plastic around shoreline shade.';
  } else if (kind === 'ask2') {
    const g = visibleGears().find(x => x.id === state.gear) || visibleGears()[0];
    reply = state.language === 'zh'
      ? `以你的「${g ? loc(g.name) : '泛用組'}」搭配 ${g?.line || 'PE #0.8'}，建議主攻 3.5″ 德州軟蟲或無鉛跳底，在 ${waterShort(state.water)} 木棧與草岸最能發揮感度。`
      : `With your ${g ? loc(g.name) : 'setup'} (${g?.line || '12 lb'}), fish a 3.5″ Texas-rigged soft plastic or weightless fluke around ${waterShort(state.water)} cover.`;
  } else if (kind === 'ask3') {
    reply = state.language === 'zh'
      ? `根據你最近 ${visibleCatches().length} 筆實拍魚獲，清晨 06:40 與傍晚 16:15 在草岸與木棧陰影中魚率最高，體長介於 34–44 cm。`
      : `Across your ${visibleCatches().length} recent catches, dawn (~06:40) and late afternoon (~16:15) near dock pilings and grass edges produced 34–44 cm fish.`;
  } else {
    reply = state.language === 'zh'
      ? `${waterShort(state.water)} 今日 ${fc.temp}°C、氣壓 ${fc.pressure} hPa（${fc.dirZh} ${fc.wind} m/s）。一小時快打建議直接鎖定背風草岸與木棧橋墩，前 20 分鐘用快節奏搜索，無口改慢拖停頓。`
      : `${waterShort(state.water)} is ${fc.temp}°C at ${fc.pressure} hPa (${fc.dirEn} ${fc.wind} m/s). For a 1-hour session, hit wind-sheltered dock pilings and grass edges with slow 2–3s pauses.`;
  }

  state.messages.push({ role: 'agent', text: reply, sources });
  render();
  const box = document.getElementById('messages');
  if (box) box.scrollTop = box.scrollHeight;
  document.getElementById('chat-input')?.focus({ preventScroll: true });
}

/* ==========================================================================
   DIALOGS: Portrait 3:4 Catch Detail, Full Upload Form, Map Picker, Weather
   ========================================================================== */
function openDialog(title, body, footer = '', { portraitCatch = false, headerActions = '' } = {}) {
  const dialog = document.getElementById('editor');
  if (!dialog.open) dialogFocus = document.activeElement;
  dialog.classList.toggle('catch-portrait-dialog', portraitCatch);
  dialog.innerHTML = `
    <div class="dialog-head">
      <h2 id="dialog-title">${title}</h2>
      <div class="row" style="gap:6px">
        ${headerActions}
        <button type="button" class="btn ghost icon-only" data-action="close" aria-label="${t('close')}">${icon('close')}</button>
      </div>
    </div>
    ${body}
    ${footer ? `<div class="dialog-footer">${footer}</div>` : ''}`;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('[data-action="close"]')?.focus({ preventScroll: true });
}

/* Portrait 3:4 Catch Detail Card */
function catchDetail(id, photoIdx = 0) {
  const record = catches.find(c => c.id === id);
  if (!record) return;
  activePhotoIndex = Math.min(photoIdx, Math.max(0, record.photos.length - 1));
  const photo = record.photos[activePhotoIndex];
  const point = catchPosition(record);
  const gear = visibleGears().find(g => g.id === record.gear);
  const missing = t('notRecorded');

  const photoStage = photo
    ? `<div class="portrait-stage-wrap">
        <div class="portrait-stage">
          <button type="button" class="portrait-stage-open" data-action="detail-full" aria-label="${t('fullPhoto')}">
            <img src="${esc(photo)}" alt="${esc(speciesName(record.species))}" decoding="async">
          </button>
          <button type="button" class="stage-pill-btn stage-remove-btn" data-action="confirm-delete-saved-photo" data-id="${id}" data-index="${activePhotoIndex}" aria-label="${state.language === 'zh' ? '刪除目前照片' : 'Delete current photo'}">
            ${icon('minus')}
          </button>
          <button type="button" class="stage-pill-btn stage-full-btn" data-action="detail-full">
            ${icon('expand')}<span>${t('fullPhoto')}</span>
          </button>
        </div>
        ${record.photos.length > 1 ? `<div class="stage-switcher">
          <div class="segmented">
            ${record.photos.map((_, idx) => `<button type="button" data-action="detail-photo" data-id="${id}" data-index="${idx}" aria-pressed="${idx === activePhotoIndex}">${idx + 1} / ${record.photos.length}</button>`).join('')}
          </div>
          <span class="pill">${icon('lock')}${t('private')}</span>
        </div>` : ''}
      </div>`
    : `<div class="portrait-stage-wrap"><div class="portrait-empty-stage">${icon('camera')}<span class="muted">${t('notRecorded')}</span></div></div>`;

  const body = `<div class="dialog-scroll" id="detail-scroll">
    ${photoStage}
    <div class="zones-stack">
      <section class="zone-card">
        <div class="row spread" style="align-items:flex-start">
          <div>
            <h3 style="font-size:21px">${esc(speciesName(record.species))}</h3>
            <div class="muted mono" style="font-size:12px;margin-top:3px">${esc(record.date)} · ${esc(record.time)} (UTC+8)</div>
          </div>
          ${record.photos.length <= 1 ? `<span class="pill">${icon('lock')}${t('private')}</span>` : ''}
        </div>
        <div class="stat-trio">
          <div><small>${t('size')}</small><strong>${record.size ? `${esc(record.size)} cm` : missing}</strong></div>
          <div><small>${t('weight')}</small><strong>${record.weight ? `${esc(record.weight)} g` : missing}</strong></div>
          <div><small>${t('weatherField')}</small><strong class="muted">${missing}</strong></div>
        </div>
        ${record.notes ? `<p style="font-size:13px;line-height:1.6;padding-top:10px;border-top:1px solid var(--border-glass)">${esc(record.notes)}</p>` : ''}
      </section>

      <section class="zone-card recessed">
        <div class="form-grid">
          <div><small class="muted" style="font-size:11px;display:block">${t('method')}</small><strong style="font-size:14px">${esc(methodName(record.method))}</strong></div>
          <div><small class="muted" style="font-size:11px;display:block">${t('gearField')}</small><strong style="font-size:14px">${gear ? esc(loc(gear.name)) : missing}</strong></div>
        </div>
      </section>

      <section class="zone-card">
        <div class="row spread wrap">
          <div>
            <small class="muted" style="font-size:11px;display:block">${t('catchPosition')}</small>
            <strong style="font-size:14px">${point ? esc(waterName(point.water)) : missing}</strong>
          </div>
          ${point ? `<button type="button" class="btn soft-green" data-action="show-catch-on-map" data-id="${record.id}">${icon('map')}<span>${t('viewOnMap')}</span></button>` : ''}
        </div>
      </section>
    </div>
  </div>
  <div class="dialog-scroll" id="detail-full" hidden style="padding:14px"></div>`;

  const footer = `
    <button type="button" class="btn caution" data-action="delete-catch" data-id="${id}">${icon('alert')}<span>${t('delete')}</span></button>
    <span class="spacer"></span>
    <button type="button" class="btn primary" data-action="edit-catch" data-id="${id}">${t('edit')}</button>`;

  const headerActions = `<button type="button" class="lang-btn" style="width:38px;height:38px" data-action="detail-lang" data-id="${id}" data-index="${activePhotoIndex}">${state.language === 'zh' ? 'EN' : '中'}</button>`;
  openDialog(t('detailTitle'), body, footer, { portraitCatch: true, headerActions });
}

/* Upload / Edit Catch Form with 26-Species Searchable Combobox & Photo Upload */
function catchForm(id) {
  const existing = catches.find(c => c.id === id);
  const record = existing || {
    species: '', method: '', size: '', weight: '', date: '2026-11-02', time: '07:00', water: '', gear: '', notes: '', photos: [],
  };
  photoDraft = [...record.photos];
  activePhotoIndex = 0;
  catchPositionDraft = catchPosition(record);
  selectedSpeciesDraft = record.species || '';
  speciesQueryDraft = record.species ? speciesName(record.species) : '';
  comboboxOpen = false;
  comboboxActiveIdx = 0;
  renderCatchForm(id, existing);
}

function filteredSpecies(query) {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return SPECIES_CATALOG;
  const matches = SPECIES_CATALOG.filter(s =>
    s.id !== 'unknown' && [s.zh, s.en, ...s.aliases].some(txt => txt.toLocaleLowerCase().includes(q))
  );
  const unknown = SPECIES_CATALOG.find(s => s.id === 'unknown');
  return [...matches, unknown];
}

function renderComboboxList() {
  const listEl = document.getElementById('species-listbox');
  if (!listEl) return;
  if (!comboboxOpen) {
    listEl.hidden = true;
    return;
  }
  const items = filteredSpecies(speciesQueryDraft);
  comboboxActiveIdx = Math.min(comboboxActiveIdx, Math.max(0, items.length - 1));
  listEl.hidden = false;
  listEl.innerHTML = items.map((s, idx) => `<button type="button" class="combobox-option" role="option"
    data-action="pick-species" data-species-id="${s.id}" aria-selected="${idx === comboboxActiveIdx}">
    <span>${esc(state.language === 'zh' ? s.zh : s.en)}</span>
    <small class="muted">${esc(state.language === 'zh' ? (s.aliases[0] || s.en) : s.zh)}</small>
  </button>`).join('');
}

function renderCatchForm(id, existing) {
  const dialog = document.getElementById('editor');
  const prevForm = dialog.querySelector('#catch-form');
  const prev = prevForm ? Object.fromEntries(new FormData(prevForm).entries()) : null;
  const base = existing || { method: '', size: '', weight: '', date: '2026-11-02', time: '07:00', gear: '', notes: '' };
  const val = k => prev?.[k] ?? base[k] ?? '';
  const isEdit = Boolean(existing);
  const curPhoto = photoDraft[activePhotoIndex];

  const photoStage = curPhoto
    ? `<div class="portrait-stage-wrap">
        <div class="portrait-stage">
          <img src="${esc(curPhoto)}" alt="Preview" decoding="async">
          <button type="button" class="stage-pill-btn stage-remove-btn" data-action="remove-draft-photo" data-index="${activePhotoIndex}" aria-label="${state.language === 'zh' ? '移除目前照片' : 'Remove current photo'}">
            ${icon('minus')}
          </button>
          ${!isEdit && photoDraft.length === 1 ? `<label class="stage-add-btn" aria-label="${t('uploadPhoto')}">
            ${icon('plus')}<input type="file" id="photo-input-add" accept="image/jpeg,image/png" hidden>
          </label>` : ''}
        </div>
        <div class="stage-switcher">
          ${photoDraft.length > 1 ? `<div class="segmented">
            ${photoDraft.map((_, idx) => `<button type="button" data-action="form-photo" data-index="${idx}" aria-pressed="${idx === activePhotoIndex}">${idx + 1} / 2</button>`).join('')}
          </div>` : `<span class="muted" style="font-size:11px">${t('photosMax')}</span>`}
        </div>
      </div>`
    : `<div class="portrait-stage-wrap">
        <div class="portrait-empty-stage">
          ${icon('camera')}
          ${!isEdit ? `<div class="stack" style="gap:8px;justify-items:center">
            <label class="btn primary">${icon('plus')}<span>${t('uploadPhoto')}</span><input type="file" id="photo-input" accept="image/jpeg,image/png" multiple hidden></label>
            <button type="button" class="btn soft-green" data-action="load-demo-photos">${t('loadDemoPhotos')}</button>
          </div>` : `<span class="muted">${t('notRecorded')}</span>`}
          <small class="muted" style="font-size:11px">${t('photosMax')}</small>
        </div>
      </div>`;

  const body = `<form id="catch-form" data-id="${id || ''}" class="dialog-scroll" novalidate>
    ${photoStage}
    <div class="zones-stack">
      <div id="form-error" class="form-alert" role="alert"></div>

      <section class="zone-card">
        <div class="form-grid">
          <div class="form-field full">
            <label for="species-input">${t('species')} *</label>
            <input id="species-input" type="text" autocomplete="off" role="combobox" aria-expanded="${comboboxOpen}" aria-controls="species-listbox"
              placeholder="${t('speciesPlaceholder')}" value="${esc(speciesQueryDraft)}">
            <div id="species-listbox" class="combobox-list" role="listbox" hidden></div>
          </div>
          <label class="form-field">
            <span>${t('size')} (cm)</span>
            <input name="size" type="number" inputmode="decimal" min="1" max="300" step="0.1" value="${esc(val('size'))}" placeholder="—">
          </label>
          <label class="form-field">
            <span>${t('weight')} (g)</span>
            <input name="weight" type="number" inputmode="numeric" min="1" max="100000" step="1" value="${esc(val('weight'))}" placeholder="—">
          </label>
          <label class="form-field">
            <span>${t('date')} *</span>
            <input name="date" type="date" value="${esc(val('date'))}" max="2026-11-02" required>
          </label>
          <label class="form-field">
            <span>${t('time')} *</span>
            <input name="time" type="time" value="${esc(val('time'))}" required>
          </label>
          <label class="form-field full">
            <span>${t('notes')}</span>
            <textarea name="notes" maxlength="2000" placeholder="${t('notesPlaceholder')}">${esc(val('notes'))}</textarea>
          </label>
        </div>
      </section>

      <section class="zone-card recessed">
        <div class="form-grid">
          <label class="form-field full">
            <span>${t('method')} *</span>
            <select name="method" required>
              <option value="">${t('selectMethod')}</option>
              ${Object.keys(METHODS).map(k => `<option value="${k}" ${val('method') === k ? 'selected' : ''}>${methodName(k)}</option>`).join('')}
            </select>
          </label>
          <label class="form-field full">
            <span>${t('gearField')}</span>
            <select name="gear">
              <option value="">${t('notRecorded')}</option>
              ${visibleGears().map(g => `<option value="${g.id}" ${val('gear') === g.id ? 'selected' : ''}>${esc(loc(g.name))}</option>`).join('')}
            </select>
          </label>
        </div>
      </section>

      <section class="zone-card">
        <div id="catch-position">${catchPositionFieldHtml()}</div>
      </section>
    </div>
    <div class="dialog-footer">
      <button type="button" class="btn" data-action="${isEdit ? 'cancel-edit' : 'close'}" data-id="${id || ''}">${t('cancel')}</button>
      <button type="submit" class="btn primary">${icon('check')}<span>${t('save')}</span></button>
    </div>
  </form>`;

  openDialog(t(isEdit ? 'editTitle' : 'newTitle'), body, '', { portraitCatch: true });
}

function catchPositionFieldHtml() {
  const pt = catchPositionDraft;
  return `<div class="row spread wrap">
    <div>
      <small class="muted" style="font-size:11px;display:block">${t('catchPosition')}</small>
      <strong style="font-size:14px">${pt ? esc(waterName(pt.water)) : t('notRecorded')}</strong>
    </div>
    <div class="row">
      <button type="button" class="btn soft-green" data-action="pick-catch-position">${icon('pin')}<span>${t(pt ? 'changePosition' : 'choosePosition')}</span></button>
      ${pt ? `<button type="button" class="text-link" data-action="remove-catch-position">${t('removePosition')}</button>` : ''}
    </div>
  </div>`;
}

function openPositionPicker() {
  const dialog = document.getElementById('editor');
  const form = document.getElementById('catch-form');
  const pt = catchPositionDraft;
  const heading = dialog.querySelector('#dialog-title');
  positionPicker = { water: pt?.water ?? state.water, point: pt, prevTitle: heading.textContent, scroll: form.scrollTop };
  const panel = `<section id="position-picker" class="dialog-scroll">
    <div class="zones-stack">
      <label class="search-capsule" style="width:100%">
        ${icon('search')}
        <input id="position-search" type="search" placeholder="${t('searchWaterHint')}" autocomplete="off" style="width:100%">
      </label>
      <div class="row wrap" id="position-waters" style="gap:6px"></div>
      <div class="position-map">
        <div id="position-art" aria-hidden="true"></div>
        <button type="button" class="position-hit-area" data-action="position-drop" aria-label="Drop pin"></button>
      </div>
      <button type="button" class="btn soft-green" data-action="position-photo-gps">${icon('pin')}<span>${t('usePhotoGps')}</span></button>
    </div>
    <div class="dialog-footer">
      <button type="button" class="btn" data-action="position-cancel">${t('cancel')}</button>
      <button type="button" class="btn primary" data-action="position-confirm">${t('confirmPosition')}</button>
    </div>
  </section>`;
  form.hidden = true;
  form.insertAdjacentHTML('afterend', panel);
  heading.textContent = t('choosePosition');
  renderPositionWaters();
  updatePositionMap();
}

function renderPositionWaters() {
  const q = (document.getElementById('position-search')?.value || '').trim().toLocaleLowerCase();
  const list = WATERS.map((w, i) => ({ w, i })).filter(({ w }) => [w.zh, w.en].some(n => n.toLocaleLowerCase().includes(q)));
  document.getElementById('position-waters').innerHTML = list
    .map(({ i }) => `<button type="button" class="day-chip" data-action="position-water" data-id="${i}" aria-pressed="${positionPicker.water === i}">${waterShort(i)}</button>`)
    .join('');
}

function updatePositionMap() {
  const { point, water } = positionPicker;
  document.getElementById('position-art').innerHTML =
    mapArtSvg(water) + (point ? `<span class="position-marker" style="left:${point.x}%;top:${point.y}%">${icon('pin')}</span>` : '');
  document.querySelector('[data-action="position-confirm"]').disabled = !point;
}

function setPositionPoint(x, y) {
  positionPicker.point = { water: positionPicker.water, x: Math.min(92, Math.max(8, x)), y: Math.min(88, Math.max(8, y)) };
  updatePositionMap();
}

function returnToCatchForm() {
  const dialog = document.getElementById('editor');
  const form = document.getElementById('catch-form');
  document.getElementById('position-picker')?.remove();
  form.hidden = false;
  document.getElementById('catch-position').innerHTML = catchPositionFieldHtml();
  dialog.querySelector('#dialog-title').textContent = positionPicker.prevTitle;
  form.scrollTop = positionPicker.scroll;
  positionPicker = null;
}

function showFullPhoto(dialog) {
  const scroll = dialog.querySelector('#detail-scroll');
  const full = dialog.querySelector('#detail-full');
  const img = scroll?.querySelector('.portrait-stage img');
  if (!img || !full) return;
  full.dataset.scroll = String(scroll.scrollTop);
  full.innerHTML = `<img src="${esc(img.src)}" alt="${esc(img.alt)}" style="width:100%;height:auto;border-radius:18px">`;
  scroll.hidden = true;
  dialog.querySelector('.dialog-footer').hidden = true;
  full.hidden = false;
  dialog.querySelector('#dialog-title').textContent = t('fullPhoto');
  const closeBtn = dialog.querySelector('[data-action="close"]');
  closeBtn.dataset.action = 'detail-back';
  closeBtn.innerHTML = icon('left');
}

function returnToDetail(dialog) {
  const scroll = dialog.querySelector('#detail-scroll');
  const full = dialog.querySelector('#detail-full');
  if (!scroll || !full) return;
  full.hidden = true;
  full.innerHTML = '';
  scroll.hidden = false;
  dialog.querySelector('.dialog-footer').hidden = false;
  scroll.scrollTop = Number(full.dataset.scroll || 0);
  dialog.querySelector('#dialog-title').textContent = t('detailTitle');
  const backBtn = dialog.querySelector('[data-action="detail-back"]');
  if (backBtn) {
    backBtn.dataset.action = 'close';
    backBtn.innerHTML = icon('close');
  }
}

/* Hourly Weather Dialog (ZERO orange/yellow/red — Emerald Temp + Cyan Pressure!) */
function weatherDialog() {
  const fc = activeForecast();
  const hrs = ['06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00'];
  openDialog(
    t('weatherTitle'),
    `<div class="dialog-body">
      <div class="row spread wrap">
        <button type="button" class="location-pill" data-action="location">${icon('pin')}${waterName(state.water)}</button>
        <div class="day-scrub">
          ${FORECAST_DAYS.map((d, i) => `<button type="button" class="day-chip" data-action="weather-day" data-day="${i}" aria-pressed="${state.dayIndex === i}">${state.language === 'zh' ? d.shortZh : d.shortEn}</button>`).join('')}
        </div>
      </div>
      <div class="scroll-table" tabindex="0">
        <table class="weather-table">
          <thead><tr><th>${t('time')}</th>${hrs.map(h => `<th>${h}</th>`).join('')}</tr></thead>
          <tbody>
            <tr><th>${t('temperature')}</th>${fc.hourlyT.map(v => `<td>${v}°</td>`).join('')}</tr>
            <tr><th>${t('rain')} %</th>${fc.hourlyR.map(v => `<td>${v}%</td>`).join('')}</tr>
            <tr><th>${t('windSpeed')}</th>${fc.hourlyW.map(v => `<td>${v}</td>`).join('')}</tr>
            <tr><th>${t('pressure')} hPa</th>${fc.hourlyP.map(v => `<td>${v}</td>`).join('')}</tr>
          </tbody>
        </table>
      </div>
      <details open style="margin-top:12px">
        <summary style="font-size:13px;font-weight:700;color:var(--green-soft);cursor:pointer;min-height:40px;display:flex;align-items:center">${t('showCharts')}</summary>
        ${trendChartSvg(fc.hourlyT, 0, 32, [0, 10, 20, 30], 'var(--green)', `${t('temperature')}`)}
        ${trendChartSvg(fc.hourlyP, 1004, 1020, [1006, 1012, 1018], 'var(--cyan)', `${t('pressure')} (hPa)`)}
      </details>
    </div>`,
    `<button type="button" class="btn" data-action="close">${t('close')}</button>`
  );
}

function trendChartSvg(values, min, max, ticks, strokeVar, label) {
  const y = v => 140 - ((v - min) / (max - min)) * 102;
  const pts = values.map((v, i) => `${52 + i * 72},${y(v)}`).join(' ');
  const area = `52,140 ${pts} ${52 + (values.length - 1) * 72},140`;
  return `<svg class="chart" viewBox="0 0 520 172" role="img" aria-label="${esc(label)}">
    <text x="8" y="15">${esc(label)}</text>
    ${ticks.map(v => `<path d="M52 ${y(v)}H492" stroke="var(--border-glass)" stroke-linecap="round"/><text x="8" y="${y(v) + 4}">${v}</text>`).join('')}
    <polygon points="${area}" fill="${strokeVar}" opacity="0.14"/>
    <polyline points="${pts}" fill="none" stroke="${strokeVar}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
    ${values.map((v, i) => `<circle cx="${52 + i * 72}" cy="${y(v)}" r="3.6" fill="${strokeVar}"/>`).join('')}
    <text x="42" y="164">06:00</text><text x="186" y="164">10:00</text><text x="330" y="164">14:00</text><text x="466" y="164">18:00</text>
  </svg>`;
}

function locationDialog() {
  openDialog(
    t('selectLocation'),
    `<div class="dialog-body stack">
      <button type="button" class="btn soft-green" data-action="select-location" data-id="0">${icon('pin')}<span>${t('useDeviceGps')}</span></button>
      <label class="search-capsule" style="width:100%">
        ${icon('search')}<input id="loc-search" type="search" placeholder="${t('searchWaterHint')}" style="width:100%">
      </label>
      <div id="loc-list" class="stack" style="gap:8px">
        ${WATERS.map((w, i) => `<button type="button" class="btn" style="justify-content:space-between" data-action="select-location" data-id="${i}">
          <span class="row">${icon('pin')}${state.language === 'zh' ? w.zh : w.en}</span>
          ${state.water === i ? icon('check') : ''}
        </button>`).join('')}
      </div>
    </div>`
  );
}

function basisDialog() {
  const fc = activeForecast();
  openDialog(
    t('basisTitle'),
    `<div class="dialog-body stack">
      <div class="zone-card recessed"><strong>${t('contextWeather')}</strong><span class="muted" style="font-size:13px">${waterShort(state.water)} · ${fc.temp}°C (${fc.lo}–${fc.hi}°C) · ${fc.pressure} hPa</span></div>
      <div class="zone-card recessed"><strong>${t('contextLogs')}</strong><span class="muted" style="font-size:13px">${visibleCatches().length} ${state.language === 'zh' ? '筆私人實拍魚獲（大嘴黑鱸、線鱧）' : 'private catches (Largemouth bass, Snakehead)'}</span></div>
      <div class="zone-card recessed"><strong>${t('contextGear')}</strong><span class="muted" style="font-size:13px">${visibleGears()[0] ? esc(loc(visibleGears()[0].name)) : t('notRecorded')}</span></div>
    </div>`,
    `<button type="button" class="btn primary" data-action="discuss-advice"><span>${t('discuss')}</span>${icon('arrow')}</button>`
  );
}

function gearForm(id) {
  const g = gears.find(x => x.id === id) || { name: '', method: 'lure', rod: '', reel: '', line: '', lure: '' };
  openDialog(
    t(id ? 'edit' : 'newGear'),
    `<form id="gear-form" data-id="${id || ''}">
      <div class="dialog-body">
        <div class="form-grid">
          <label class="form-field full"><span>${t('gearTitle')} *</span><input name="name" maxlength="60" value="${esc(loc(g.name))}" required></label>
          <label class="form-field full"><span>${t('method')} *</span><select name="method" required>${Object.keys(METHODS).map(k => `<option value="${k}" ${g.method === k ? 'selected' : ''}>${methodName(k)}</option>`).join('')}</select></label>
          ${['rod', 'reel', 'line', 'lure'].map(k => `<label class="form-field"><span>${t(k)}</span><input name="${k}" maxlength="90" value="${esc(g[k])}"></label>`).join('')}
        </div>
      </div>
      <div class="dialog-footer">
        <button type="button" class="btn" data-action="close">${t('cancel')}</button>
        <button type="submit" class="btn primary">${t('save')}</button>
      </div>
    </form>`
  );
}

function confirmDelete(id) {
  openDialog(
    t('deleteTitle'),
    `<div class="dialog-body"><p class="muted" style="font-size:14px">${t('deleteText')}</p></div>`,
    `<button type="button" class="btn" data-action="catch-detail" data-id="${id}">${t('cancel')}</button>
     <button type="button" class="btn caution-solid" data-action="confirm-delete" data-id="${id}">${icon('alert')}<span>${t('confirmDelete')}</span></button>`,
    { portraitCatch: true }
  );
}

function confirmDeleteSavedPhoto(id, idx) {
  openDialog(
    t('deletePhotoTitle'),
    `<div class="dialog-body"><p class="muted" style="font-size:14px">${t('deletePhotoText')}</p></div>`,
    `<button type="button" class="btn" data-action="catch-detail" data-id="${id}">${t('cancel')}</button>
     <button type="button" class="btn caution-solid" data-action="exec-delete-photo" data-id="${id}" data-index="${idx}">${icon('alert')}<span>${t('confirmDeletePhoto')}</span></button>`,
    { portraitCatch: true }
  );
}

function toast(msg) {
  const el = document.getElementById('toast');
  clearTimeout(toastTimer);
  el.textContent = msg;
  el.classList.add('show');
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

function navigate(view) {
  if (location.hash === `#${view}`) {
    state.view = view;
    render();
    window.scrollTo(0, 0);
  } else {
    location.hash = view;
  }
}

/* ==========================================================================
   EVENT DISPATCHING
   ========================================================================== */
function handleClick(e) {
  const btn = e.target.closest('[data-action]');
  if (!btn) {
    if ((state.accountOpen || state.styleOpen) && !e.target.closest('.account-menu, .style-popover, .sidebar-account, .topbar')) {
      state.accountOpen = false;
      state.styleOpen = false;
      render();
    }
    if (comboboxOpen && !e.target.closest('#species-input, #species-listbox')) {
      comboboxOpen = false;
      renderComboboxList();
    }
    return;
  }

  const { action, id } = btn.dataset;
  const dialog = document.getElementById('editor');

  switch (action) {
    case 'toggle-style-popover':
      state.styleOpen = !state.styleOpen;
      state.accountOpen = false;
      render();
      break;
    case 'close-popovers':
      state.styleOpen = false;
      state.accountOpen = false;
      render();
      break;
    case 'set-style':
      applyStyle(btn.dataset.styleId);
      state.styleOpen = false;
      render();
      break;
    case 'toggle-account':
      state.accountOpen = !state.accountOpen;
      state.styleOpen = false;
      render();
      break;
    case 'sign-out':
      state.accountOpen = false;
      state.loggedIn = false;
      render();
      break;
    case 'google-login':
      state.loggedIn = true;
      render();
      break;
    case 'toggle-lang':
    case 'set-lang': {
      state.language = action === 'set-lang' ? btn.dataset.lang : (state.language === 'zh' ? 'en' : 'zh');
      const url = new URL(location.href);
      url.searchParams.set('lang', state.language);
      history.replaceState(null, '', url);
      render();
      break;
    }
    case 'select-day':
      state.dayIndex = Number(btn.dataset.day);
      render();
      break;
    case 'weather-day':
      state.dayIndex = Number(btn.dataset.day);
      render();
      weatherDialog();
      break;
    case 'weather':
      weatherDialog();
      break;
    case 'location':
      locationDialog();
      break;
    case 'select-location':
      state.water = Number(id);
      dialog.close();
      render();
      break;
    case 'basis':
      basisDialog();
      break;
    case 'discuss-advice':
      if (dialog.open) dialog.close();
      navigate('ai');
      break;
    case 'open-water':
      state.water = Number(id);
      state.zoom = 1;
      navigate('map');
      break;
    case 'map-water':
      state.water = Number(id);
      state.zoom = 1;
      render();
      break;
    case 'toggle-fog':
      state.mapFog = !state.mapFog;
      render();
      break;
    case 'fog-allow':
    case 'fog-skip':
      state.mapFog = false;
      render();
      break;
    case 'pin':
      state.pin = id;
      render();
      break;
    case 'zoom-in':
    case 'zoom-out':
    case 'zoom-reset':
      state.zoom = action === 'zoom-reset' ? 1 : Math.max(1, Math.min(1.8, state.zoom + (action === 'zoom-in' ? 0.2 : -0.2)));
      document.getElementById('map-scene').style.transform = `scale(${state.zoom})`;
      break;
    case 'filter':
      state.logFilter = id;
      render();
      break;
    case 'new-catch':
      catchForm();
      break;
    case 'edit-catch':
      catchForm(id);
      break;
    case 'cancel-edit':
      if (id) catchDetail(id);
      else dialog.close();
      break;
    case 'catch-detail':
      catchDetail(id);
      break;
    case 'detail-photo':
      catchDetail(id, Number(btn.dataset.index));
      break;
    case 'detail-lang':
      state.language = state.language === 'zh' ? 'en' : 'zh';
      render();
      catchDetail(id, Number(btn.dataset.index));
      break;
    case 'detail-full':
      showFullPhoto(dialog);
      break;
    case 'detail-back':
      returnToDetail(dialog);
      break;
    case 'delete-catch':
      confirmDelete(id);
      break;
    case 'confirm-delete':
      catches = catches.filter(c => c.id !== id);
      dialog.close();
      render();
      toast(t('deletedToast'));
      break;
    case 'confirm-delete-saved-photo':
      confirmDeleteSavedPhoto(id, Number(btn.dataset.index));
      break;
    case 'exec-delete-photo': {
      const rec = catches.find(c => c.id === id);
      if (rec) rec.photos.splice(Number(btn.dataset.index), 1);
      render();
      catchDetail(id, 0);
      toast(t('photoDeletedToast'));
      break;
    }
    case 'load-demo-photos': {
      photoDraft = ['assets/IMG_6243.png', 'assets/IMG_6215.png'];
      activePhotoIndex = 0;
      catchPositionDraft = { water: state.water, x: 48, y: 46 };
      const formEl = dialog.querySelector('#catch-form');
      const timeInput = formEl?.querySelector('input[name="time"]');
      if (timeInput) timeInput.value = '06:42';
      renderCatchForm(formEl?.dataset.id, catches.find(c => c.id === formEl?.dataset.id));
      toast(t('exifAppliedToast'));
      break;
    }
    case 'remove-draft-photo': {
      photoDraft.splice(Number(btn.dataset.index), 1);
      activePhotoIndex = Math.max(0, activePhotoIndex - 1);
      const fid = dialog.querySelector('#catch-form')?.dataset.id;
      renderCatchForm(fid, catches.find(c => c.id === fid));
      break;
    }
    case 'form-photo': {
      activePhotoIndex = Number(btn.dataset.index);
      const fid = dialog.querySelector('#catch-form')?.dataset.id;
      renderCatchForm(fid, catches.find(c => c.id === fid));
      break;
    }
    case 'pick-species': {
      selectedSpeciesDraft = btn.dataset.speciesId;
      speciesQueryDraft = speciesName(selectedSpeciesDraft);
      comboboxOpen = false;
      const input = document.getElementById('species-input');
      if (input) input.value = speciesQueryDraft;
      renderComboboxList();
      break;
    }
    case 'pick-catch-position':
      openPositionPicker();
      break;
    case 'remove-catch-position':
      catchPositionDraft = null;
      document.getElementById('catch-position').innerHTML = catchPositionFieldHtml();
      break;
    case 'position-water':
      positionPicker.water = Number(id);
      positionPicker.point = null;
      renderPositionWaters();
      updatePositionMap();
      break;
    case 'position-drop': {
      const box = btn.getBoundingClientRect();
      setPositionPoint(((e.clientX - box.left) / box.width) * 100, ((e.clientY - box.top) / box.height) * 100);
      break;
    }
    case 'position-photo-gps':
      setPositionPoint(46, 48);
      break;
    case 'position-confirm':
      if (positionPicker?.point) {
        catchPositionDraft = positionPicker.point;
        returnToCatchForm();
      }
      break;
    case 'position-cancel':
      returnToCatchForm();
      break;
    case 'show-catch-on-map': {
      const rec = catches.find(c => c.id === id);
      const pt = rec && catchPosition(rec);
      if (pt) {
        state.water = pt.water;
        state.pin = id;
        state.mapFog = false;
        dialog.close();
        navigate('map');
      }
      break;
    }
    case 'new-gear':
      gearForm();
      break;
    case 'edit-gear':
      gearForm(id);
      break;
    case 'discuss-gear':
      state.gear = id;
      state.context.gear = true;
      navigate('ai');
      break;
    case 'prompt':
      sendAiMessage(t(id), id);
      break;
    case 'close':
      if (positionPicker) returnToCatchForm();
      else dialog.close();
      break;
  }
}

function handleSubmit(e) {
  const form = e.target;
  if (!['catch-form', 'gear-form', 'chat-form'].includes(form.id)) return;
  e.preventDefault();

  if (form.id === 'chat-form') {
    const msg = new FormData(form).get('message');
    sendAiMessage(String(msg || ''));
    return;
  }

  if (form.id === 'catch-form') {
    const errEl = document.getElementById('form-error');
    const data = Object.fromEntries(new FormData(form).entries());
    if (!selectedSpeciesDraft) {
      errEl.innerHTML = `${icon('alert')}<span>${t('speciesRequired')}</span>`;
      document.getElementById('species-input')?.focus();
      return;
    }
    if (!data.method) {
      errEl.innerHTML = `${icon('alert')}<span>${t('methodRequired')}</span>`;
      form.querySelector('select[name="method"]')?.focus();
      return;
    }
    errEl.innerHTML = '';

    const original = catches.find(c => c.id === form.dataset.id);
    const record = {
      ...original,
      ...data,
      species: selectedSpeciesDraft,
      ...(catchPositionDraft || { water: '', x: undefined, y: undefined }),
      id: original?.id || `local-${Date.now()}`,
      water: catchPositionDraft?.water ?? '',
      photos: [...photoDraft],
    };
    if (original) catches = catches.map(c => (c.id === original.id ? record : c));
    else catches.unshift(record);
    if (catchPositionDraft) state.pin = record.id;

    document.getElementById('editor').close();
    render();
    toast(t('savedToast'));
    catchDetail(record.id);
    return;
  }

  if (form.id === 'gear-form') {
    const data = Object.fromEntries(new FormData(form).entries());
    const item = { ...data, id: form.dataset.id || `local-g-${Date.now()}` };
    if (form.dataset.id) gears = gears.map(g => (g.id === item.id ? item : g));
    else gears.push(item);
    state.gear = item.id;
    document.getElementById('editor').close();
    render();
    toast(t('savedToast'));
  }
}

function handlePhotoFiles(input, append = false) {
  const files = Array.from(input.files || []);
  const errEl = document.getElementById('form-error');
  const nextCount = (append ? photoDraft.length : 0) + files.length;
  if (nextCount > 2 || files.some(f => !['image/jpeg', 'image/png'].includes(f.type) || f.size > 10 * 1024 * 1024)) {
    if (errEl) errEl.innerHTML = `${icon('alert')}<span>${t('photoError')}</span>`;
    input.value = '';
    return;
  }
  const urls = files.map(f => {
    const u = URL.createObjectURL(f);
    ownedUrls.add(u);
    return u;
  });
  photoDraft = append ? [...photoDraft, ...urls] : urls;
  activePhotoIndex = photoDraft.length - 1;
  const fid = document.getElementById('catch-form')?.dataset.id;
  renderCatchForm(fid, catches.find(c => c.id === fid));
}

document.addEventListener('click', handleClick);
document.addEventListener('submit', handleSubmit);

document.addEventListener('compositionstart', () => { isComposing = true; });
document.addEventListener('compositionend', () => { isComposing = false; });

document.addEventListener('focusin', e => {
  if (e.target.id === 'species-input') {
    comboboxOpen = true;
    renderComboboxList();
  }
});

document.addEventListener('input', e => {
  if (e.target.id === 'catch-search') {
    state.query = e.target.value;
    document.getElementById('catch-results').innerHTML = catchResultsHtml();
  }
  if (e.target.id === 'position-search') {
    renderPositionWaters();
  }
  if (e.target.id === 'loc-search') {
    const q = e.target.value.trim().toLocaleLowerCase();
    document.getElementById('loc-list').innerHTML = WATERS
      .map((w, i) => ({ w, i }))
      .filter(({ w }) => [w.zh, w.en].some(n => n.toLocaleLowerCase().includes(q)))
      .map(({ w, i }) => `<button type="button" class="btn" style="justify-content:space-between" data-action="select-location" data-id="${i}">
        <span class="row">${icon('pin')}${state.language === 'zh' ? w.zh : w.en}</span>
        ${state.water === i ? icon('check') : ''}
      </button>`).join('');
  }
  if (e.target.id === 'species-input') {
    speciesQueryDraft = e.target.value;
    selectedSpeciesDraft = '';
    comboboxOpen = true;
    comboboxActiveIdx = 0;
    renderComboboxList();
  }
});

document.addEventListener('keydown', e => {
  if (e.target.id === 'species-input' && !isComposing) {
    const items = filteredSpecies(speciesQueryDraft);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      comboboxOpen = true;
      comboboxActiveIdx = (comboboxActiveIdx + 1) % items.length;
      renderComboboxList();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      comboboxOpen = true;
      comboboxActiveIdx = (comboboxActiveIdx - 1 + items.length) % items.length;
      renderComboboxList();
    } else if (e.key === 'Enter' && comboboxOpen && items[comboboxActiveIdx]) {
      e.preventDefault();
      selectedSpeciesDraft = items[comboboxActiveIdx].id;
      speciesQueryDraft = speciesName(selectedSpeciesDraft);
      e.target.value = speciesQueryDraft;
      comboboxOpen = false;
      renderComboboxList();
    } else if (e.key === 'Escape' && comboboxOpen) {
      e.preventDefault();
      comboboxOpen = false;
      renderComboboxList();
    }
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'empty-toggle') {
    state.empty = e.target.checked;
    state.messages = [];
    state.query = '';
    state.logFilter = 'all';
    render();
  }
  if (e.target.dataset.context) {
    state.context[e.target.dataset.context] = e.target.checked;
  }
  if (e.target.id === 'photo-input') handlePhotoFiles(e.target, false);
  if (e.target.id === 'photo-input-add') handlePhotoFiles(e.target, true);
});

const editor = document.getElementById('editor');
editor.addEventListener('cancel', e => {
  if (positionPicker) { e.preventDefault(); returnToCatchForm(); return; }
  if (!editor.querySelector('#detail-full:not([hidden])')) return;
  e.preventDefault();
  returnToDetail(editor);
});
editor.addEventListener('close', () => {
  if (dialogFocus?.isConnected) dialogFocus.focus({ preventScroll: true });
});

function handleHash() {
  const v = location.hash.slice(1);
  state.view = ['home', 'map', 'logs', 'gear', 'ai'].includes(v) ? v : 'home';
  render();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', handleHash);
window.addEventListener('pagehide', () => {
  for (const u of ownedUrls) URL.revokeObjectURL(u);
  ownedUrls.clear();
});

applyStyle(state.style);
handleHash();
