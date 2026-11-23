/* ==========================================================================
   FishSniper v4 · UI/UX Pro Max Refined Interactive Prototype
   Principle: "Avoid unnecessary secondary labels and descriptions.
               Let the layout do the explaining."
   - Dark Theme:  Obsidian Emerald
   - Light Theme: Crystalline Jade (Logo Palette)
   ========================================================================== */
'use strict';

const params = new URLSearchParams(location.search);
const defaultTheme = document.documentElement.dataset.defaultTheme || 'dark';
const initialTheme =
  params.get('theme') === 'light'
    ? 'light'
    : params.get('theme') === 'dark'
      ? 'dark'
      : defaultTheme;

const state = {
  language: params.get('lang') === 'en' ? 'en' : 'zh',
  theme: initialTheme,
  view: 'home',
  empty: false,
  accountOpen: false,
  mapFog: false,
  water: 0,
  pin: 'c1',
  zoom: 1,
  logFilter: 'all',
  query: '',
  gear: 'g1',
  date: '2026-11-02',
  context: { weather: true, logs: true, map: true, gear: true },
  messages: [],
};

const words = {
  zh: {
    home: '總覽', map: '釣魚地圖', logs: '魚獲紀錄', gear: '裝備組合', ai: 'AI 策略',
    homeShort: '總覽', mapShort: '地圖', logsShort: '紀錄', gearShort: '裝備', aiShort: '策略',
    workspace: '工作區導覽',
    record: '新增魚獲',
    private: '僅自己可見',
    demo: '示意',
    newAccount: '新帳號預覽',
    sampleUser: 'Bobby Lin',
    sampleEmail: 'angler@fishsniper.app',
    signOut: '登出',
    signedOutToast: '已觸發登出（本稿僅保留於分頁記憶體）',
    themeDark: '黑綠深色',
    themeLight: '晶翠亮色',
    studioCompare: '雙主題並排',
    overcast: '多雲時晴',
    rain: '降雨機率',
    wind: '東北風',
    pressure: '氣壓',
    hourly: '逐時預報',
    briefHeading: '當日建議',
    aiBadge: 'AI 示意',
    adviceTitle: '沿草邊慢速搜索',
    adviceText: '先找倒木與遮蔭，用熟悉的軟蟲釣組，放慢收線。',
    adviceEmptyTitle: '從認識第一片水域開始',
    adviceEmptyText: '先選水域、看看天氣，記下魚獲後策略將逐步參考你的經驗。',
    discuss: '一起規劃',
    basis: '建議依據',
    watersTitle: '我的水域',
    allWaters: '釣魚地圖',
    prev: '上一片水域',
    next: '下一片水域',
    records: '筆魚獲',
    recent: '最近魚獲',
    allLogs: '所有紀錄',
    logsTitle: '魚獲紀錄',
    all: '全部',
    recentFilter: '近 7 天',
    search: '搜尋魚種、釣法或水域',
    method: '釣法',
    size: '體長',
    weight: '重量',
    date: '日期',
    time: '時間',
    weatherField: '天氣',
    gearField: '裝備',
    notRecorded: '未記錄',
    mapTitle: '釣魚地圖',
    showCatch: '查看魚獲',
    zoomIn: '放大',
    zoomOut: '縮小',
    resetMap: '重設視野',
    fogToggleOn: '定位迷霧入口',
    fogToggleOff: '已授權地圖',
    fogTitle: '取得定位以顯示附近水域',
    fogAllow: '取得我的位置',
    fogSkip: '略過，手動瀏覽',
    gearTitle: '裝備組合',
    newGear: '新增組合',
    edit: '編輯',
    useGear: '帶入策略討論',
    rod: '釣竿',
    reel: '捲線器',
    line: '釣線',
    lure: '餌／釣組',
    gearAddTitle: '新增常用搭配',
    aiTitle: 'AI 策略',
    context: '參考資料',
    contextWeather: '當日天氣',
    contextLogs: '我的魚獲',
    contextMap: '釣魚地圖',
    contextGear: '裝備組合',
    hello: '今天想怎麼釣？',
    helloText: '告訴我目標魚種與可用時間，我們一起把範圍縮小。',
    ask1: '只有一小時，怎麼安排？',
    ask2: '這組裝備適合什麼釣法？',
    ask3: '回顧我最近的魚獲',
    chatPlaceholder: '輸入想法或目標魚種⋯',
    send: '送出',
    noRecords: '還沒有魚獲紀錄',
    noRecordsText: '照片選填，魚種不確定也可如實記錄。',
    firstCatch: '新增第一筆魚獲',
    noWaters: '尚無水域足跡',
    noWatersText: '記魚獲時選填位置，即可在地圖回顧。',
    noMatches: '找不到相符紀錄',
    noMatchesText: '請試試其他關鍵字或切換日期範圍。',
    newTitle: '新增魚獲',
    editTitle: '編輯魚獲',
    detailTitle: '魚獲詳情',
    photosAdd: '新增照片',
    photosMax: '最多 2 張',
    fullPhoto: '查看完整照片',
    species: '魚種',
    selectSpecies: '選擇魚種',
    selectMethod: '選擇釣法',
    notes: '備註',
    notesPlaceholder: '例如：草邊慢收，停頓時咬口。',
    save: '儲存',
    cancel: '取消',
    close: '關閉',
    saved: '已更新魚獲紀錄',
    delete: '刪除',
    deleteTitle: '刪除這筆魚獲？',
    deleteText: '此操作只影響本頁示意資料，重新整理可還原。',
    confirmDelete: '確認刪除',
    deleted: '已移除魚獲紀錄',
    deletePhotoTitle: '刪除這張照片？',
    deletePhotoText: '刪除後立即生效，取消編輯不會還原已刪照片。',
    confirmDeletePhoto: '刪除照片',
    photoDeleted: '已移除照片',
    gearName: '組合名稱',
    gearSaved: '已更新裝備組合',
    photoError: '最多 2 張 JPEG／PNG，每張 10 MB 以內。',
    weatherTitle: '逐時預報',
    temperature: '氣溫',
    windSpeed: '風速 m/s',
    showCharts: '氣溫與氣壓趨勢',
    selectLocation: '選擇水域',
    basisTitle: '建議依據',
    basisWeather: '天氣：多雲時晴 24°C（21–26°C），東北風 2.4 m/s，1014 hPa。',
    basisLogs: '魚獲：近期 3 筆草邊與結構區釣獲紀錄。',
    basisGear: '裝備：草邊輕量組（6′6″ ML / 3″ 軟蟲德州釣組）。',
    emptyChat: '目前尚無個人紀錄，仍可先討論目標魚種與釣法。',
    sourceOff: '未勾選參考資料，以下為一般性釣法討論。',
    mockResponse: '只有一小時的話，建議鎖定北岸草邊與倒木交界，以熟悉的德州軟蟲放慢搜索。',
    mockGear: '6′6″ ML 搭配 PE #0.8 與 8 lb 前導，適合拋投 3″ 無鉛或輕德州軟蟲搜索淺場結構。',
    mockReview: '近期 3 筆紀錄集中在清晨與傍晚的草邊及緩流石灘，可優先在穩定氣壓時重訪。',
    noData: '尚無資料',
    catchPosition: '釣獲位置',
    choosePosition: '選擇釣獲位置',
    changePosition: '更改位置',
    removePosition: '清除',
    viewOnMap: '在地圖查看',
    searchWater: '搜尋水域',
    searchWaterHint: '例如：青潭湖',
    noWaterMatches: '找不到相符水域',
    dropPin: '點擊地圖放置標記，或用方向鍵微調',
    examplePosition: '使用照片候選位置',
    confirmPosition: '確認位置',
    footerNote: '互動設計稿 · 重新整理後重設',
  },
  en: {
    home: 'Overview', map: 'Fishing map', logs: 'Catch journal', gear: 'My gear', ai: 'AI strategy',
    homeShort: 'Today', mapShort: 'Map', logsShort: 'Journal', gearShort: 'Gear', aiShort: 'Strategy',
    workspace: 'Workspace',
    record: 'Log a catch',
    private: 'Only you',
    demo: 'Preview',
    newAccount: 'New account state',
    sampleUser: 'Bobby Lin',
    sampleEmail: 'angler@fishsniper.app',
    signOut: 'Sign out',
    signedOutToast: 'Sign-out triggered (in-memory demo)',
    themeDark: 'Obsidian Dark',
    themeLight: 'Crystal Light',
    studioCompare: 'Compare themes',
    overcast: 'Partly cloudy',
    rain: 'Rain chance',
    wind: 'NE wind',
    pressure: 'Pressure',
    hourly: 'Hourly forecast',
    briefHeading: 'Daily brief',
    aiBadge: 'AI preview',
    adviceTitle: 'Work the edges. Slow your retrieve.',
    adviceText: 'Look for fallen timber and shade. Use a familiar soft plastic and slow your retrieve.',
    adviceEmptyTitle: 'Start with your first water',
    adviceEmptyText: 'Pick a water, check the conditions, and log a catch to build personal context.',
    discuss: 'Plan together',
    basis: 'Why this brief?',
    watersTitle: 'My waters',
    allWaters: 'Fishing map',
    prev: 'Previous water',
    next: 'Next water',
    records: 'catches',
    recent: 'Recent catches',
    allLogs: 'All catches',
    logsTitle: 'Catch journal',
    all: 'All',
    recentFilter: 'Last 7 days',
    search: 'Search species, method or water',
    method: 'Method',
    size: 'Length',
    weight: 'Weight',
    date: 'Date',
    time: 'Time',
    weatherField: 'Weather',
    gearField: 'Gear',
    notRecorded: 'Not recorded',
    mapTitle: 'Fishing map',
    showCatch: 'View catch',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetMap: 'Reset view',
    fogToggleOn: 'Location fog prompt',
    fogToggleOff: 'Authorized map',
    fogTitle: 'Enable location to view nearby waters',
    fogAllow: 'Get my location',
    fogSkip: 'Skip, browse manually',
    gearTitle: 'My gear',
    newGear: 'New setup',
    edit: 'Edit',
    useGear: 'Discuss setup',
    rod: 'Rod',
    reel: 'Reel',
    line: 'Line',
    lure: 'Lure / rig',
    gearAddTitle: 'Add setup',
    aiTitle: 'AI strategy',
    context: 'Context',
    contextWeather: 'Weather',
    contextLogs: 'My catches',
    contextMap: 'Fishing map',
    contextGear: 'My gear',
    hello: 'What kind of trip do you have in mind?',
    helloText: 'Share your target species and time—we can narrow down the water together.',
    ask1: 'I have one hour. Where do I start?',
    ask2: 'What fits this setup?',
    ask3: 'Review my recent catches',
    chatPlaceholder: 'Target species, water or time window…',
    send: 'Send',
    noRecords: 'No catches yet',
    noRecordsText: 'Photos are optional, and “Not sure” is valid for species.',
    firstCatch: 'Log your first catch',
    noWaters: 'No pinned waters yet',
    noWatersText: 'Confirm a location on a catch to see it on the map.',
    noMatches: 'No matching catches',
    noMatchesText: 'Try another keyword or date filter.',
    newTitle: 'Log a catch',
    editTitle: 'Edit catch',
    detailTitle: 'Catch details',
    photosAdd: 'Add photo',
    photosMax: 'Up to 2 photos',
    fullPhoto: 'View full photo',
    species: 'Species',
    selectSpecies: 'Select species',
    selectMethod: 'Select method',
    notes: 'Notes',
    notesPlaceholder: 'e.g., Slow retrieve near weed edge; strike on pause.',
    save: 'Save',
    cancel: 'Cancel',
    close: 'Close',
    saved: 'Catch updated',
    delete: 'Delete',
    deleteTitle: 'Delete this catch?',
    deleteText: 'Only affects this tab; reload to restore sample records.',
    confirmDelete: 'Confirm delete',
    deleted: 'Catch removed',
    deletePhotoTitle: 'Delete this photo?',
    deletePhotoText: 'Takes effect immediately and is not undone by canceling edits.',
    confirmDeletePhoto: 'Delete photo',
    photoDeleted: 'Photo removed',
    gearName: 'Setup name',
    gearSaved: 'Gear setup updated',
    photoError: 'Up to 2 JPEG/PNG images, max 10 MB each.',
    weatherTitle: 'Hourly forecast',
    temperature: 'Temp',
    windSpeed: 'Wind m/s',
    showCharts: 'Temperature & pressure trends',
    selectLocation: 'Choose water',
    basisTitle: 'Supporting context',
    basisWeather: 'Weather: Partly cloudy 24°C (21–26°C), NE wind 2.4 m/s, 1014 hPa.',
    basisLogs: 'Catches: 3 recent records along weed edges and cover.',
    basisGear: 'Gear: Weed-edge finesse (6′6″ ML / 3″ soft-plastic Texas rig).',
    emptyChat: 'No personal records yet. We can still plan target species and methods.',
    sourceOff: 'No personal context selected; showing general lure discussion.',
    mockResponse: 'With one hour, focus where north-bank weeds meet fallen timber and work a Texas rig slowly.',
    mockGear: 'A 6′6″ ML rod with PE #0.8 and 8 lb leader suits 3″ weightless or light Texas rigs around shallow cover.',
    mockReview: 'Your 3 recent catches came at dawn and late afternoon near weed edges and gravel bars.',
    noData: 'No records',
    catchPosition: 'Location',
    choosePosition: 'Choose location',
    changePosition: 'Change',
    removePosition: 'Clear',
    viewOnMap: 'View on map',
    searchWater: 'Find water',
    searchWaterHint: 'e.g. Qingtan Lake',
    noWaterMatches: 'No matching waters',
    dropPin: 'Tap map to drop pin, or nudge with arrow keys',
    examplePosition: 'Use photo GPS candidate',
    confirmPosition: 'Confirm',
    footerNote: 'Interactive concept · Resets on reload',
  },
};

const waters = [
  { zh: '青潭湖 · 北岸', en: 'Qingtan Lake · North bank', kind: ['湖泊 · 草邊', 'Lake · weed edge'] },
  { zh: '青潭溪 · 石灘', en: 'Qingtan Creek · Gravel bar', kind: ['溪流 · 緩流', 'Creek · gravel bar'] },
  { zh: '松林埤 · 倒木區', en: 'Pine Pond · Fallen timber', kind: ['埤塘 · 結構', 'Pond · cover'] },
];

const species = {
  bass: ['大嘴黑鱸', 'Largemouth bass'],
  snakehead: ['線鱧', 'Striped snakehead'],
  tilapia: ['尼羅口孵非鯽', 'Nile tilapia'],
  peacock: ['眼斑擬慈鯛', 'Peacock bass'],
  carp: ['鯉魚', 'Common carp'],
  unknown: ['不確定', 'Not sure'],
};

const methods = {
  lure: ['路亞', 'Lure'],
  front: ['前打', 'Front-drag'],
  bottom: ['沉底', 'Bottom'],
  pole: ['手竿', 'Pole'],
  fly: ['飛蠅', 'Fly'],
  other: ['其他', 'Other'],
};

let catches = [
  {
    id: 'c1',
    species: 'bass',
    method: 'lure',
    water: 0,
    size: '34',
    weight: '680',
    date: '2026-10-30',
    time: '06:42',
    gear: 'g1',
    notes: '草邊慢收，停頓 2 秒時在倒木陰影處咬口。',
    photos: ['assets/fishing.webp', 'assets/lake.webp'],
    x: 41,
    y: 39,
  },
  {
    id: 'c2',
    species: 'snakehead',
    method: 'lure',
    water: 1,
    size: '42',
    weight: '950',
    date: '2026-10-27',
    time: '16:18',
    gear: 'g2',
    notes: '石灘淺水沿草邊搜索，水面炸水。',
    photos: ['assets/creek.webp'],
    x: 58,
    y: 56,
  },
  {
    id: 'c3',
    species: 'tilapia',
    method: 'pole',
    water: 2,
    size: '28',
    weight: '420',
    date: '2026-10-20',
    time: '07:05',
    gear: '',
    notes: '',
    photos: ['assets/pond.webp'],
    x: 68,
    y: 30,
  },
];

let gears = [
  {
    id: 'g1',
    name: ['草邊輕量組', 'Weed-edge finesse'],
    method: 'lure',
    rod: '6′6″ ML / Fast',
    reel: '2500 spinning',
    line: 'PE #0.8 · 8 lb',
    lure: '3″ soft plastic / Texas rig',
  },
  {
    id: 'g2',
    name: ['結構搜索組', 'Cover search'],
    method: 'lure',
    rod: '7′0″ MH / Fast',
    reel: '150 baitcaster',
    line: 'PE #2.0 · 16 lb',
    lure: '3/8 oz jig / creature',
  },
];

const icons = {
  home: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  map: 'm3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2Zm6-2v16m6-14v16',
  logs: 'M5 3h14v18H5ZM8 7h8M8 11h8M8 15h5',
  gear: 'M5 8h14l2 12H3Zm4 0V4h6v4M3 12h18m-9-2v4',
  ai: 'm12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4',
  fish: 'M3 12c5-8 12-8 16 0-4 8-11 8-16 0Zm0 0L1 7v10Zm10-4 2-4M13 16l2 4m1-9h.1',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  lock: 'M6 11h12v10H6Zm3 0V7a3 3 0 0 1 6 0v4m-3 5v2',
  pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z',
  cloud: 'M7 18h11a4 4 0 0 0 0-8 6 6 0 0 0-11-1 4.5 4.5 0 0 0 0 9',
  search: 'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 6 6',
  close: 'm6 6 12 12M6 18 18 6',
  camera: 'M3 7h4l2-3h6l2 3h4v14H3ZM12 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
  leaf: 'M4 20C2 7 10 3 21 3c0 12-5 18-13 15m-4 2L16 8',
  send: 'm3 3 19 9-19 9 4-9Zm4 9h15',
  reset: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  check: 'm5 12 4 4L19 6',
};

let toastTimer;
let dialogFocus;
let lastRenderedView = null;
let photoDraft = [];
let activePhotoIndex = 0;
let catchPositionDraft = null;
let positionPicker = null;
const ownedUrls = new Set();

function t(key) {
  return words[state.language][key] ?? key;
}

function localized(value) {
  return Array.isArray(value) ? value[state.language === 'zh' ? 0 : 1] : value;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
  ));
}

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name] || icons.fish}"/></svg>`;
}

function nameOf(group, key) {
  return localized(group[key] || ['', '']);
}

function visibleCatches() {
  return catches
    .filter(record => !state.empty || record.id.startsWith('local-'))
    .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
}

function visibleGears() {
  return gears.filter(record => !state.empty || record.id.startsWith('local-'));
}

function waterName(index) {
  return index === '' || !waters[Number(index)]
    ? t('notRecorded')
    : waters[Number(index)][state.language === 'zh' ? 'zh' : 'en'];
}

function waterLabel(index) {
  const water = waters[index];
  return water ? localized([water.zh, water.en]).split(' · ')[0] : t('notRecorded');
}

function applyTheme(theme) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = state.theme;
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', state.theme === 'light' ? '#EDF4F7' : '#02060E');
  const url = new URL(location.href);
  url.searchParams.set('theme', state.theme);
  history.replaceState(null, '', url);
}

function crystalBassWatermark() {
  return `<svg class="crystal-watermark" viewBox="0 0 240 240" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width="1.3">
      <polygon points="120,12 188,38 224,104 204,178 156,220 84,220 36,178 16,104 52,38" opacity="0.5"/>
      <polygon points="184,54 140,70 158,105 202,76" fill="currentColor" fill-opacity="0.08"/>
      <polygon points="140,70 98,108 134,132 158,105" fill="currentColor" fill-opacity="0.12"/>
      <polygon points="98,108 72,154 114,166 134,132" fill="currentColor" fill-opacity="0.08"/>
      <polygon points="48,74 68,54 76,92" fill="currentColor" fill-opacity="0.12"/>
      <path d="M36,178 L88,168 L120,182 L156,168 L204,178 L156,220 L84,220 Z" fill="currentColor" fill-opacity="0.08"/>
    </g>
  </svg>`;
}

function fishArt() {
  return `<svg class="fish-drawing" viewBox="0 0 220 110" role="img" aria-label="Fish">
    <g fill="none" stroke="currentColor" stroke-width="1.5">
      <polygon points="34,55 78,24 136,22 182,52 138,84 76,82" fill="currentColor" fill-opacity="0.09"/>
      <polyline points="34,55 96,44 146,52 182,52"/>
      <polyline points="78,24 96,44 76,82"/>
      <polyline points="136,22 146,52 138,84"/>
      <polygon points="34,55 14,33 18,77" fill="currentColor" fill-opacity="0.14"/>
      <circle cx="160" cy="45" r="2.8" fill="currentColor"/>
    </g>
  </svg>`;
}

function gearArt() {
  return `<svg viewBox="0 0 450 110" role="img" aria-label="${t('gear')}">
    <path d="M44 84 396 22" stroke="var(--muted)" stroke-width="2.8"/>
    <path d="m44 84 64-12" stroke="var(--cyan)" stroke-width="9" stroke-linecap="round"/>
    <circle cx="122" cy="83" r="11" fill="var(--selection)" stroke="var(--green)" stroke-width="2"/>
    <circle cx="122" cy="83" r="5" fill="none" stroke="var(--muted)"/>
    <path d="M380 25v48q0 16-10 9" stroke="var(--muted)" fill="none" stroke-width="1.6"/>
    <ellipse cx="379" cy="76" rx="4.5" ry="10" fill="var(--orange)"/>
    <path d="M190 59v-8m65-4v-8m60-2v-8m48-1v-8" stroke="var(--muted)"/>
  </svg>`;
}

function weatherSparkline() {
  return `<svg class="weather-spark" viewBox="0 0 108 24" aria-hidden="true">
    <path d="M4 19 C 24 17, 42 13, 60 9 S 88 5, 104 7" fill="none" stroke="var(--orange)" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="60" cy="9" r="2.8" fill="var(--orange)"/>
  </svg>`;
}

function navigation(mobile = false) {
  return ['home', 'map', 'logs', 'gear', 'ai']
    .map(view => `<a href="#${view}" class="nav-link" ${state.view === view ? 'aria-current="page"' : ''}>${icon(view)}<span>${t(view + (mobile ? 'Short' : ''))}</span></a>`)
    .join('');
}

function accountMenuHtml() {
  if (!state.accountOpen) return '';
  return `<div class="account-menu" role="menu" aria-label="${t('sampleUser')}">
    <div class="account-menu-head">
      <strong>${escapeHtml(t('sampleUser'))}</strong>
      <small>${escapeHtml(t('sampleEmail'))}</small>
    </div>
    <button type="button" class="btn danger-outline" data-action="sign-out" role="menuitem">
      <span>${t('signOut')}</span>
    </button>
  </div>`;
}

function render() {
  document.documentElement.lang = state.language === 'zh' ? 'zh-Hant' : 'en';
  document.documentElement.dataset.theme = state.theme;
  document.title = `FishSniper · ${t(state.view)}`;
  const pageChanged = lastRenderedView !== state.view;
  lastRenderedView = state.view;

  const brand = `<a class="brand" href="#home">
    <span class="brand-logo-wrap" aria-hidden="true"><img src="assets/logo-crystal-bass.jpg" alt=""></span>
    <span class="brand-text">FishSniper</span>
  </a>`;

  const isDark = state.theme === 'dark';

  document.getElementById('app').innerHTML = `
    <aside class="desktop-sidebar">
      <div class="sidebar-inner">
        ${brand}
        <button type="button" class="btn primary sidebar-create" data-action="new-catch">${icon('plus')}<span>${t('record')}</span></button>
        <nav class="desktop-nav" aria-label="${t('workspace')}">${navigation(false)}</nav>
        <div class="sidebar-account">
          <button type="button" class="avatar-btn" data-action="toggle-account" aria-label="${t('sampleUser')}" aria-expanded="${state.accountOpen}" aria-haspopup="menu">B</button>
          <button type="button" class="theme-btn" data-action="toggle-theme" aria-label="${isDark ? t('themeLight') : t('themeDark')}">${icon(isDark ? 'sun' : 'moon')}</button>
          <button type="button" class="lang" data-action="language" aria-label="${state.language === 'zh' ? 'Switch to English' : '切換為繁體中文'}">${state.language === 'zh' ? 'EN' : '中文'}</button>
          ${accountMenuHtml()}
        </div>
      </div>
    </aside>
    <div class="workspace-shell">
      <header class="topbar">
        <div class="header-inner">
          ${brand}
          <div class="top-actions">
            <button type="button" class="theme-btn" data-action="toggle-theme" aria-label="${isDark ? t('themeLight') : t('themeDark')}">${icon(isDark ? 'sun' : 'moon')}</button>
            <button type="button" class="lang" data-action="language" aria-label="${state.language === 'zh' ? 'Switch to English' : '切換為繁體中文'}">${state.language === 'zh' ? 'EN' : '中文'}</button>
            <button type="button" class="btn primary" data-action="new-catch" aria-label="${t('record')}">${icon('plus')}<span>${t('record')}</span></button>
            <button type="button" class="avatar-btn" data-action="toggle-account" aria-label="${t('sampleUser')}" aria-expanded="${state.accountOpen}">B</button>
          </div>
          ${accountMenuHtml()}
        </div>
      </header>
      <main id="main" tabindex="-1">
        <div class="page${pageChanged ? ' page-enter' : ''}">${renderPage()}</div>
        <footer class="footer">
          <span>FishSniper</span>
          <div class="footer-controls">
            <label class="scenario"><input type="checkbox" id="empty-toggle" ${state.empty ? 'checked' : ''}>${t('newAccount')}</label>
            <a href="compare.html">${t('studioCompare')}</a>
            <a href="assets/README.md">${localized(['照片來源', 'Photos'])}</a>
          </div>
        </footer>
      </main>
    </div>
    <nav class="bottom-nav" aria-label="${t('workspace')}">${navigation(true)}</nav>`;

  requestAnimationFrame(updateWaterControls);
}

function renderPage() {
  return ({ home: homePage, map: mapPage, logs: logsPage, gear: gearPage, ai: aiPage })[state.view]();
}

/* Workspace 1: Overview (#home) — Self-Explanatory Bento Layout */
function homePage() {
  const list = visibleCatches();
  const gear = visibleGears()[0];
  return `<h1 class="sr-only">${t('home')}</h1>
    <section class="departure" aria-label="${localized(['天氣與當日建議', 'Weather & daily brief'])}">
      ${weatherCard()}
      <article class="trip-brief">
        <div class="brief-copy">
          <div class="brief-head">
            <h2>${t('briefHeading')}</h2>
            <span class="pill">${icon('ai')}${t('aiBadge')}</span>
          </div>
          <h3>${t(list.length ? 'adviceTitle' : 'adviceEmptyTitle')}</h3>
          <p class="brief-body">${t(list.length ? 'adviceText' : 'adviceEmptyText')}</p>
          <div class="brief-actions">
            <button type="button" class="btn lime" data-action="discuss-advice">${t('discuss')}${icon('arrow')}</button>
            <button type="button" class="text-link" data-action="basis">${t('basis')}</button>
          </div>
        </div>
        ${crystalBassWatermark()}
      </article>
    </section>

    <section class="water-section">
      <div class="section-head">
        <h2>${t('watersTitle')}</h2>
        <div class="row">
          <a href="#map" class="text-link">${t('allWaters')}${icon('arrow')}</a>
          <div class="arrow-controls">
            <button type="button" class="btn icon-only" data-action="water-prev" aria-label="${t('prev')}" aria-controls="water-strip">${icon('left')}</button>
            <button type="button" class="btn icon-only" data-action="water-next" aria-label="${t('next')}" aria-controls="water-strip">${icon('right')}</button>
          </div>
        </div>
      </div>
      ${list.some(record => record.water !== '')
        ? `<div class="water-strip" id="water-strip">${waters.map(waterCard).join('')}</div>`
        : emptyPanel('noWaters', 'noWatersText')}
    </section>

    <div class="home-records">
      <section class="recent-section panel">
        <div class="section-head">
          <h2>${t('recent')}</h2>
          <a href="#logs" class="text-link">${t('allLogs')}${icon('arrow')}</a>
        </div>
        ${list.length
          ? `<div class="journal-preview">${list.slice(0, 3).map(journalCard).join('')}</div>`
          : emptyPanel('noRecords', 'noRecordsText')}
      </section>
      <section class="gear-callout panel">
        <div class="section-head">
          <h2>${t('gear')}</h2>
          ${icon('gear')}
        </div>
        ${gear
          ? `<div class="gear-mini-art">${gearArt()}</div>
             <h3>${escapeHtml(localized(gear.name))}</h3>
             <div class="gear-mini-list">
               <span>${escapeHtml(gear.rod)}</span>
               <span>${escapeHtml(gear.lure)}</span>
             </div>`
          : `<p class="muted">${t('noData')}</p>`}
        <a class="text-link" href="#gear">${localized(['查看裝備', 'View gear'])}${icon('arrow')}</a>
      </section>
    </div>`;
}

function weatherCard() {
  return `<aside class="weather">
    <div class="weather-top">
      <button type="button" class="location-button" data-action="location">
        ${icon('pin')}${waterName(state.water)}<span class="location-chevron">⌄</span>
      </button>
      <time class="weather-date" datetime="2026-11-02">${localized(['11月2日 · 週一', 'Mon, Nov 2'])}</time>
    </div>
    <div class="weather-now">
      <div>
        <strong class="degrees">24<sup>°</sup></strong>
        <p>${t('overcast')} <span>21–26°C</span></p>
      </div>
      <div class="weather-visual">
        <div class="weather-symbol">${icon('sun')}<span>${icon('cloud')}</span></div>
        ${weatherSparkline()}
      </div>
    </div>
    <div class="weather-stats">
      <div><small>${t('rain')}</small><strong>20<span>%</span></strong></div>
      <div><small>${t('wind')}</small><strong>2.4<span>m/s</span></strong></div>
      <div><small>${t('pressure')}</small><strong>1014<span>hPa</span></strong></div>
    </div>
    <button type="button" class="text-link weather-more" data-action="weather">
      <span>${t('hourly')}</span>${icon('arrow')}
    </button>
  </aside>`;
}

function waterCard(water, index) {
  const records = visibleCatches().filter(record => Number(record.water) === index && record.water !== '');
  if (!records.length) return '';
  return `<button type="button" class="water-card" data-action="open-water" data-id="${index}">
    <div class="water-art">
      <img src="assets/${['lake', 'creek', 'pond'][index]}.webp" alt="" width="1000" height="667" loading="lazy">
    </div>
    <div class="water-info">
      <h3>${waterName(index)}</h3>
      <span class="water-type">${localized(water.kind)}</span>
      <div class="water-meta">
        <span>${records.length} ${state.language === 'en' && records.length === 1 ? 'catch' : t('records')}</span>
        <time datetime="${records[0].date}">${records[0].date.slice(5).replace('-', '.')}</time>
      </div>
    </div>
  </button>`;
}

function catchImage(record) {
  return record.photos.length
    ? `<img src="${escapeHtml(record.photos[0])}" alt="${escapeHtml(nameOf(species, record.species))}" width="1000" height="667" loading="lazy">`
    : fishArt();
}

function journalCard(record) {
  return `<button type="button" class="journal-card" data-action="catch-detail" data-id="${record.id}">
    <div class="journal-photo">${catchImage(record)}</div>
    <div class="journal-main">
      <h3>${nameOf(species, record.species)}</h3>
      <p>${waterLabel(record.water)} · ${record.date.slice(5).replace('-', '.')} ${record.time}</p>
    </div>
    <div class="journal-right">
      <span>${nameOf(methods, record.method)}</span>
      <strong>${escapeHtml(record.size) || '—'} <small>cm</small></strong>
    </div>
  </button>`;
}

function emptyPanel(title, description, button = true) {
  return `<div class="empty">
    ${icon('leaf')}
    <h2>${t(title)}</h2>
    <p>${t(description)}</p>
    ${button ? `<button type="button" class="btn primary" data-action="new-catch">${icon('plus')}<span>${t('firstCatch')}</span></button>` : ''}
  </div>`;
}

/* Workspace 3: Catch Journal (#logs) */
function logsPage() {
  return `<div class="page-heading">
      <h1>${t('logsTitle')}</h1>
      <div class="row wrap">
        <div class="segmented">
          <button type="button" data-action="filter" data-id="all" aria-pressed="${state.logFilter === 'all'}">${t('all')}</button>
          <button type="button" data-action="filter" data-id="recent" aria-pressed="${state.logFilter === 'recent'}">${t('recentFilter')}</button>
        </div>
        <label class="search">
          ${icon('search')}
          <input id="catch-search" type="search" value="${escapeHtml(state.query)}" placeholder="${t('search')}" aria-label="${t('search')}">
        </label>
      </div>
    </div>
    <div id="catch-results" class="catch-grid" aria-live="polite">${catchResults()}</div>`;
}

function catchResults() {
  let list = visibleCatches();
  if (!list.length) return emptyPanel('noRecords', 'noRecordsText');
  if (state.logFilter === 'recent') {
    list = list.filter(record => record.date >= '2026-10-27' && record.date <= '2026-11-02');
  }
  const q = state.query.toLocaleLowerCase().trim();
  if (q) {
    list = list.filter(record =>
      [...species[record.species], ...methods[record.method], waterLabel(record.water)]
        .join(' ')
        .toLocaleLowerCase()
        .includes(q)
    );
  }
  return list.length
    ? list.map(record => `<button type="button" class="catch-card" data-action="catch-detail" data-id="${record.id}">
        <div class="catch-image">
          ${catchImage(record)}
          <span class="pill">${nameOf(methods, record.method)}</span>
        </div>
        <div class="catch-info">
          <div class="row spread">
            <h3>${nameOf(species, record.species)}</h3>
            <strong class="mono">${record.size ? `${escapeHtml(record.size)} <small class="muted">cm</small>` : '—'}</strong>
          </div>
          <div class="catch-subline">
            <span>${waterLabel(record.water)} · ${record.date.slice(5).replace('-', '.')} ${record.time}</span>
            ${icon('lock')}
          </div>
        </div>
      </button>`).join('')
    : emptyPanel('noMatches', 'noMatchesText', false);
}

/* Workspace 2: Fishing Map (#map) */
function catchPosition(record) {
  if (!waters[record.water] || !Number.isFinite(record.x) || !Number.isFinite(record.y)) return null;
  return { water: Number(record.water), x: record.x, y: record.y };
}

function mapArt(water) {
  const shapes = [
    'M195 192C235 97 420 105 487 159S536 291 465 350 292 411 224 344 154 264 195 192Z',
    'M358-30C520 45 258 120 374 210S222 323 325 396 391 502 300 630L413 630C500 500 466 412 397 360S489 270 450 208 351 145 470 71L480-30Z',
    'M169 290C155 200 247 126 384 147S518 231 501 304 431 422 324 407 186 385 169 290Z',
  ];
  const contours = Array.from({ length: 14 }, (_, i) => {
    const y = i * 43 - 20;
    return `<path d="M-20 ${y}C180 ${y - 48} 252 ${y + 46} 420 ${y - 6}S602 ${y - 52} 720 ${y - 18}"/>`;
  }).join('');
  return `<svg class="map-drawing" viewBox="0 0 700 560" preserveAspectRatio="none" aria-hidden="true">
    <rect width="700" height="560" fill="var(--map-land)"/>
    <g fill="none" stroke="var(--map-contour)" opacity="0.72">${contours}</g>
    <path d="M20 510Q175 424 146 329T205 89L282 9M710 454Q539 445 544 317T597 126L690 67" fill="none" stroke="var(--map-road)" stroke-width="3.5" stroke-dasharray="8 6"/>
    <path d="${shapes[water]}" fill="var(--map-water)" stroke="var(--map-shore)" stroke-width="14"/>
    <path d="${shapes[water]}" fill="none" stroke="var(--map-water-edge)" stroke-width="2"/>
  </svg>
  <span class="demo-water-label">${escapeHtml(waterLabel(water))}</span>`;
}

function mapPage() {
  const list = visibleCatches().filter(record => catchPosition(record)?.water === state.water);
  const selected = list.find(record => record.id === state.pin) ?? list[0];
  state.pin = selected?.id ?? null;

  const catchPins = list.map((record, i) => `<button type="button" class="map-pin" data-action="pin" data-id="${record.id}"
    style="left:${record.x}%;top:${record.y}%"
    aria-label="${escapeHtml(nameOf(species, record.species))}, ${record.date}"
    aria-pressed="${record.id === selected?.id}"
    ${state.mapFog ? 'tabindex="-1" disabled' : ''}>${String(i + 1).padStart(2, '0')}</button>`).join('');

  const fogOverlay = state.mapFog ? `<div class="map-fog-overlay" role="region" aria-label="${t('fogTitle')}">
    <div class="map-fog-card">
      <h2>${t('fogTitle')}</h2>
      <button type="button" class="btn primary" data-action="fog-allow">${icon('pin')}<span>${t('fogAllow')}</span></button>
      <button type="button" class="btn ghost" data-action="fog-skip">${t('fogSkip')}</button>
    </div>
  </div>` : '';

  return `<div class="page-heading">
      <h1>${t('mapTitle')}</h1>
      <div class="row wrap">
        <div class="segmented">
          ${waters.map((_, i) => `<button type="button" data-action="map-water" data-id="${i}" aria-pressed="${state.water === i}">${waterLabel(i)}</button>`).join('')}
        </div>
        <button type="button" class="btn" data-action="toggle-fog">${icon('pin')}<span>${t(state.mapFog ? 'fogToggleOff' : 'fogToggleOn')}</span></button>
      </div>
    </div>
    <div class="map-workspace">
      <div class="map-canvas">
        <div class="map-scene" id="map-scene" style="transform:scale(${state.zoom})">
          ${mapArt(state.water)}
          ${catchPins}
        </div>
        ${fogOverlay}
        <div class="map-tools">
          <button type="button" class="btn icon-only" data-action="zoom-in" aria-label="${t('zoomIn')}" ${state.mapFog ? 'disabled' : ''}>${icon('plus')}</button>
          <button type="button" class="btn icon-only" data-action="zoom-out" aria-label="${t('zoomOut')}" ${state.mapFog ? 'disabled' : ''}>${icon('minus')}</button>
          <button type="button" class="btn icon-only" data-action="zoom-reset" aria-label="${t('resetMap')}" ${state.mapFog ? 'disabled' : ''}>${icon('reset')}</button>
        </div>
        <div class="map-attribution-bar">
          <strong>© Mapbox · © OpenStreetMap</strong>
          <span>${waterLabel(state.water)}</span>
        </div>
      </div>
      <aside class="map-detail">
        ${selected
          ? mapDetail(selected)
          : `<h2>${escapeHtml(waterLabel(state.water))}</h2><p class="muted">${t('noWatersText')}</p>`}
      </aside>
    </div>
    ${list.length ? `<section class="map-viewport-list panel" style="padding:14px">
      ${list.map(journalCard).join('')}
    </section>` : ''}`;
}

function mapDetail(record) {
  return `<div class="catch-image">${catchImage(record)}</div>
    <div class="row spread">
      <h2>${nameOf(species, record.species)}</h2>
      <span class="pill">${nameOf(methods, record.method)}</span>
    </div>
    <div class="stat-strip-3">
      <div><small>${t('size')}</small><strong>${record.size ? `${escapeHtml(record.size)} cm` : '—'}</strong></div>
      <div><small>${t('date')}</small><strong>${escapeHtml(record.date.slice(5).replace('-', '.'))}</strong></div>
      <div><small>${t('time')}</small><strong>${escapeHtml(record.time)}</strong></div>
    </div>
    ${record.notes ? `<p>${escapeHtml(record.notes)}</p>` : ''}
    <button type="button" class="btn primary" data-action="catch-detail" data-id="${record.id}">
      <span>${t('showCatch')}</span>${icon('arrow')}
    </button>`;
}

/* Workspace 4: My Gear (#gear) */
function gearPage() {
  return `<div class="page-heading">
      <div class="row">
        <h1>${t('gearTitle')}</h1>
        <span class="pill">${t('demo')}</span>
      </div>
      <button type="button" class="btn" data-action="new-gear">${icon('plus')}<span>${t('newGear')}</span></button>
    </div>
    <div class="gear-grid">
      ${visibleGears().map(gear => `<article class="gear-card panel">
        <div class="row spread">
          <span class="pill">${nameOf(methods, gear.method)}</span>
          <button type="button" class="text-link" data-action="edit-gear" data-id="${gear.id}">${t('edit')}</button>
        </div>
        <div class="gear-art">${gearArt()}</div>
        <h2>${escapeHtml(localized(gear.name))}</h2>
        <div class="gear-items">
          ${['rod', 'reel', 'line', 'lure'].map(key => `<div><span>${t(key)}</span><strong>${escapeHtml(gear[key]) || '—'}</strong></div>`).join('')}
        </div>
        <button type="button" class="btn green" style="margin-top:auto" data-action="discuss-gear" data-id="${gear.id}">${icon('ai')}<span>${t('useGear')}</span></button>
      </article>`).join('')}
      <button type="button" class="add-gear" data-action="new-gear">
        ${icon('plus')}
        <h3>${t('gearAddTitle')}</h3>
      </button>
    </div>`;
}

/* Workspace 5: AI Strategy (#ai) */
function aiPage() {
  return `<div class="page-heading">
      <div class="row">
        <h1>${t('aiTitle')}</h1>
        <span class="pill">${icon('ai')}${t('aiBadge')}</span>
      </div>
    </div>
    <div class="ai-workspace">
      <section class="conversation">
        <div class="messages" id="messages" aria-live="polite">
          <div class="message">
            <h3>${t('hello')}</h3>
            <p class="muted">${t(visibleCatches().length ? 'helloText' : 'emptyChat')}</p>
          </div>
          ${state.messages.map(messageHtml).join('')}
        </div>
        <div class="prompt-options">
          ${['ask1', 'ask2', 'ask3'].map(key => `<button type="button" data-action="prompt" data-id="${key}">${t(key)}</button>`).join('')}
        </div>
        <form class="composer" id="chat-form">
          <div class="composer-row">
            <textarea id="chat-input" name="message" rows="2" maxlength="1000" required aria-label="${t('chatPlaceholder')}" placeholder="${t('chatPlaceholder')}"></textarea>
            <button type="submit" class="btn primary" aria-label="${t('send')}">${icon('send')}<span>${t('send')}</span></button>
          </div>
        </form>
      </section>
      <aside class="context-panel panel">
        <h3>${t('context')}</h3>
        <div class="context-list">
          ${['weather', 'logs', 'map', 'gear'].map(contextItem).join('')}
        </div>
      </aside>
    </div>`;
}

function contextItem(key) {
  const labels = { weather: 'contextWeather', logs: 'contextLogs', map: 'contextMap', gear: 'contextGear' };
  const gear = visibleGears().find(g => g.id === state.gear);
  const text = {
    weather: `${waterName(state.water)} · 24°C`,
    logs: `${visibleCatches().length} ${t('records')}`,
    map: visibleCatches().some(r => r.water !== '') ? waterName(state.water) : t('noData'),
    gear: gear ? localized(gear.name) : t('notRecorded'),
  };
  return `<div class="context-item">
    <label><input type="checkbox" data-context="${key}" ${state.context[key] ? 'checked' : ''}>${t(labels[key])}</label>
    <p>${escapeHtml(text[key])}</p>
  </div>`;
}

function messageHtml(message) {
  return `<div class="message ${message.role === 'user' ? 'user' : 'agent'}">
    <p>${message.key ? t(message.key) : escapeHtml(message.text)}</p>
    ${message.sources ? `<div class="source-chips">
      ${message.sources.map(k => `<span class="pill">${t({ weather: 'contextWeather', logs: 'contextLogs', map: 'contextMap', gear: 'contextGear' }[k])}</span>`).join('')}
    </div>` : ''}
  </div>`;
}

function sendMessage(text, kind = 'ask1') {
  if (!text.trim()) return;
  state.messages.push({ role: 'user', text: text.trim() });
  const sources = Object.keys(state.context).filter(k => state.context[k]);
  const reply = !sources.length
    ? 'sourceOff'
    : !visibleCatches().length
      ? 'emptyChat'
      : kind === 'ask2'
        ? 'mockGear'
        : kind === 'ask3'
          ? 'mockReview'
          : 'mockResponse';
  state.messages.push({ role: 'agent', key: reply, sources });
  render();
  const messages = document.getElementById('messages');
  if (messages) messages.scrollTop = messages.scrollHeight;
  document.getElementById('chat-input')?.focus({ preventScroll: true });
}

/* ==========================================================================
   Self-Explanatory 4-Zone Narrow Catch Modal (420px Max-Width)
   ========================================================================== */
function openDialog(title, body, footer = '', { narrowCatch = false, headerActions = '' } = {}) {
  const dialog = document.getElementById('editor');
  if (!dialog.open) dialogFocus = document.activeElement;
  dialog.classList.toggle('catch-narrow-dialog', narrowCatch);
  dialog.innerHTML = `
    <div class="dialog-head">
      <div><h2 id="dialog-title">${title}</h2></div>
      ${headerActions}
      <button type="button" class="btn ghost icon-only" data-action="close" aria-label="${t('close')}">${icon('close')}</button>
    </div>
    ${body}
    ${footer ? `<div class="dialog-footer">${footer}</div>` : ''}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.querySelector('[data-action="close"]')?.focus({ preventScroll: true });
}

function catchDetail(id, photoIndex = 0) {
  const record = catches.find(item => item.id === id);
  if (!record) return;
  activePhotoIndex = Math.min(photoIndex, Math.max(0, record.photos.length - 1));
  const missing = t('notRecorded');
  const point = catchPosition(record);
  const photo = record.photos[activePhotoIndex];
  const speciesName = nameOf(species, record.species);

  /* Zone 1: 3:4 Vertical Photo Stage */
  const photoZone = photo
    ? `<div class="catch-detail-frame" data-photo-status="ready">
        <button type="button" class="catch-detail-photo-open" data-action="detail-full" aria-label="${t('fullPhoto')}">
          <img class="catch-detail-image" src="${escapeHtml(photo)}" alt="${escapeHtml(speciesName)}">
          <span>${t('fullPhoto')}</span>
        </button>
        <button type="button" class="photo-remove-btn" data-action="confirm-delete-saved-photo" data-id="${id}" data-index="${activePhotoIndex}" aria-label="${t('delete')}">
          ${icon('minus')}
        </button>
      </div>
      ${record.photos.length > 1
        ? `<div class="photo-bar-below">
            <div class="catch-detail-photo-picker" role="group">
              ${record.photos.map((_, idx) => `<button type="button" class="thumb-switch-btn" data-action="detail-photo" data-id="${id}" data-index="${idx}" aria-pressed="${idx === activePhotoIndex}">${idx + 1} / ${record.photos.length}</button>`).join('')}
            </div>
          </div>`
        : ''}`
    : `<div class="catch-photo-empty-frame">
        ${icon('camera')}
        <span class="muted">${localized(['無照片', 'No photo'])}</span>
      </div>`;

  /* Zones 2, 3, 4: Layout does the explaining — zero bureaucratic section titles */
  const body = `<div class="catch-detail-scroll">
    ${photoZone}
    <div class="four-sections-stack">
      <!-- Zone 2: Fish Identity, 3-Stat Bar & Notes -->
      <section class="catch-zone panel-tone">
        <div class="catch-identity-head">
          <div>
            <h3>${escapeHtml(record.species ? speciesName : missing)}</h3>
            <div class="catch-identity-time">${escapeHtml(record.date || missing)} · ${escapeHtml(record.time || missing)}</div>
          </div>
          <span class="pill">${icon('lock')}${t('private')}</span>
        </div>
        <div class="stat-strip-3">
          <div><small>${t('size')}</small><strong>${record.size ? `${escapeHtml(record.size)} cm` : missing}</strong></div>
          <div><small>${t('weight')}</small><strong>${record.weight ? `${escapeHtml(record.weight)} g` : missing}</strong></div>
          <div><small>${t('weatherField')}</small><strong class="muted">${missing}</strong></div>
        </div>
        ${record.notes ? `<div class="catch-note-text">${escapeHtml(record.notes)}</div>` : ''}
      </section>

      <!-- Zone 3: Method & Gear -->
      <section class="catch-zone surface-tone">
        <div class="zone-split-2">
          <div class="zone-kv"><small>${t('method')}</small><strong>${escapeHtml(record.method ? nameOf(methods, record.method) : missing)}</strong></div>
          <div class="zone-kv"><small>${t('gearField')}</small><strong class="muted">${missing}</strong></div>
        </div>
      </section>

      <!-- Zone 4: Location -->
      <section class="catch-zone panel-tone">
        <div class="row spread wrap">
          <div class="zone-kv">
            <small>${t('catchPosition')}</small>
            <strong>${point ? escapeHtml(waterName(point.water)) : missing}</strong>
          </div>
          ${point
            ? `<button type="button" class="btn green" data-action="show-catch-on-map" data-id="${record.id}">${icon('map')}<span>${t('viewOnMap')}</span></button>`
            : ''}
        </div>
      </section>
    </div>
  </div>
  <div class="catch-detail-full" hidden tabindex="-1"></div>`;

  const footer = `
    <button type="button" class="btn danger-outline" data-action="delete-catch" data-id="${id}">${t('delete')}</button>
    <span class="spacer"></span>
    <button type="button" class="btn primary" data-action="edit-catch" data-id="${id}">${t('edit')}</button>`;

  const headerActions = `<button type="button" class="lang" data-action="detail-language" data-id="${id}" data-index="${activePhotoIndex}">${state.language === 'zh' ? 'EN' : '中文'}</button>`;

  openDialog(t('detailTitle'), body, footer, { narrowCatch: true, headerActions });
}

/* Catch New / Edit Form — Same 4-Zone 420px Narrow Card */
function catchForm(id) {
  const existing = catches.find(record => record.id === id);
  const record = existing || {
    species: '',
    method: '',
    size: '',
    weight: '',
    date: '2026-11-02',
    time: '07:00',
    water: '',
    gear: '',
    notes: '',
    photos: [],
  };
  photoDraft = [...record.photos];
  activePhotoIndex = 0;
  catchPositionDraft = catchPosition(record);
  renderCatchFormDialog(id, existing);
}

function renderCatchFormDialog(id, existing) {
  const dialog = document.getElementById('editor');
  const currentForm = dialog.querySelector('#catch-form');
  const currentValues = currentForm ? Object.fromEntries(new FormData(currentForm).entries()) : null;
  const record = existing || {
    species: '',
    method: '',
    size: '',
    weight: '',
    date: '2026-11-02',
    time: '07:00',
    notes: '',
  };
  const v = key => currentValues?.[key] ?? record[key] ?? '';
  const currentPhoto = photoDraft[activePhotoIndex];
  const isEdit = Boolean(existing);

  const photoZoneHtml = currentPhoto
    ? `<div class="catch-detail-frame">
        <img class="catch-detail-image" src="${escapeHtml(currentPhoto)}" alt="">
        <button type="button" class="photo-remove-btn" data-action="remove-draft-photo" data-index="${activePhotoIndex}" aria-label="${t('delete')}">
          ${icon('minus')}
        </button>
        ${!isEdit && photoDraft.length === 1
          ? `<label class="photo-add-second-btn" aria-label="${t('photosAdd')}">
              ${icon('plus')}
              <input type="file" id="photo-input-add" accept="image/jpeg,image/png" hidden>
            </label>`
          : ''}
      </div>
      <div class="photo-bar-below">
        ${photoDraft.length > 1
          ? `<div class="catch-detail-photo-picker">
              ${photoDraft.map((_, idx) => `<button type="button" class="thumb-switch-btn" data-action="form-switch-photo" data-index="${idx}" aria-pressed="${idx === activePhotoIndex}">${idx + 1} / 2</button>`).join('')}
            </div>`
          : `<span>${t('photosMax')}</span>`}
      </div>`
    : `<div class="catch-photo-empty-frame">
        ${icon('camera')}
        ${!isEdit
          ? `<label class="btn green">
              ${icon('plus')}<span>${t('photosAdd')}</span>
              <input type="file" id="photo-input" accept="image/jpeg,image/png" multiple hidden>
            </label>`
          : `<span class="muted">${localized(['無照片', 'No photo'])}</span>`}
        <small class="muted">${t('photosMax')}</small>
      </div>`;

  const body = `<form id="catch-form" data-id="${id || ''}" class="catch-detail-scroll">
    ${photoZoneHtml}
    <div class="four-sections-stack">
      <div id="form-error" class="error" role="alert"></div>

      <!-- Zone 2: Fish Identity & Metrics -->
      <section class="catch-zone panel-tone">
        <div class="form-grid">
          <label class="form-field full">
            <span>${t('species')} *</span>
            <select name="species" required>
              ${option('', t('selectSpecies'), v('species'))}
              ${Object.keys(species).map(k => option(k, nameOf(species, k), v('species'))).join('')}
            </select>
          </label>
          <label class="form-field">
            <span>${t('size')} (cm)</span>
            <input name="size" type="number" min="1" max="300" step="0.1" value="${escapeHtml(v('size'))}" placeholder="—">
          </label>
          <label class="form-field">
            <span>${t('weight')} (g)</span>
            <input name="weight" type="number" min="1" max="100000" step="1" value="${escapeHtml(v('weight'))}" placeholder="—">
          </label>
          <label class="form-field">
            <span>${t('date')} *</span>
            <input name="date" type="date" value="${escapeHtml(v('date'))}" max="2026-11-02" required>
          </label>
          <label class="form-field">
            <span>${t('time')} *</span>
            <input name="time" type="time" value="${escapeHtml(v('time'))}" required>
          </label>
          <div class="form-field full">
            <div class="readonly-pill-row">
              <span>${t('weatherField')}</span>
              <strong>${t('notRecorded')}</strong>
            </div>
          </div>
          <label class="form-field full">
            <span>${t('notes')}</span>
            <textarea name="notes" maxlength="2000" placeholder="${t('notesPlaceholder')}">${escapeHtml(v('notes'))}</textarea>
          </label>
        </div>
      </section>

      <!-- Zone 3: Method & Gear -->
      <section class="catch-zone surface-tone">
        <div class="form-grid">
          <label class="form-field full">
            <span>${t('method')} *</span>
            <select name="method" required>
              ${option('', t('selectMethod'), v('method'))}
              ${Object.keys(methods).map(k => option(k, nameOf(methods, k), v('method'))).join('')}
            </select>
          </label>
          <div class="form-field full">
            <div class="readonly-pill-row">
              <span>${t('gearField')}</span>
              <strong>${t('notRecorded')}</strong>
            </div>
          </div>
        </div>
      </section>

      <!-- Zone 4: Location -->
      <section class="catch-zone panel-tone">
        <div id="catch-position">${catchPositionField()}</div>
      </section>
    </div>
    <div class="dialog-footer">
      <button type="button" class="btn" data-action="${isEdit ? 'cancel-edit-catch' : 'close'}" data-id="${id || ''}">${t('cancel')}</button>
      <button type="submit" class="btn primary">${t('save')}${icon('check')}</button>
    </div>
  </form>`;

  openDialog(t(isEdit ? 'editTitle' : 'newTitle'), body, '', { narrowCatch: true });
}

function option(value, label, selected) {
  return `<option value="${escapeHtml(value)}" ${String(value) === String(selected) ? 'selected' : ''}>${escapeHtml(label)}</option>`;
}

function catchPositionField() {
  const point = catchPositionDraft;
  return `<div class="row spread wrap">
    <div class="zone-kv">
      <small>${t('catchPosition')}</small>
      <strong>${point ? escapeHtml(waterName(point.water)) : t('notRecorded')}</strong>
    </div>
    <div class="row">
      <button type="button" class="btn green" data-action="pick-catch-position">${icon('pin')}<span>${t(point ? 'changePosition' : 'choosePosition')}</span></button>
      ${point ? `<button type="button" class="text-link" data-action="remove-catch-position">${t('removePosition')}</button>` : ''}
    </div>
  </div>`;
}

function openPositionPicker() {
  const dialog = document.getElementById('editor');
  const form = document.getElementById('catch-form');
  const point = catchPositionDraft;
  const title = t('choosePosition');
  const headingEl = dialog.querySelector('#dialog-title');
  positionPicker = {
    water: point?.water ?? state.water,
    point,
    formTitle: headingEl.textContent,
    scroll: form.scrollTop,
  };
  const panel = `<section id="position-picker" class="catch-detail-scroll" aria-label="${title}">
    <div class="dialog-body position-picker-body">
      <label class="form-field">
        <input id="position-search" type="search" placeholder="${t('searchWaterHint')}" aria-label="${t('searchWater')}" autocomplete="off">
      </label>
      <div class="position-waters" id="position-waters" role="group"></div>
      <div class="position-map">
        <div id="position-art" aria-hidden="true"></div>
        <button type="button" class="position-hit-area" data-action="position-drop" aria-label="${t('dropPin')}"></button>
      </div>
      <button type="button" class="btn" data-action="position-example">${icon('pin')}<span>${t('examplePosition')}</span></button>
    </div>
    <div class="dialog-footer">
      <button type="button" class="btn" data-action="position-cancel">${t('cancel')}</button>
      <button type="button" class="btn primary" data-action="position-confirm">${t('confirmPosition')}</button>
    </div>
  </section>`;
  form.hidden = true;
  form.insertAdjacentHTML('afterend', panel);
  headingEl.textContent = title;
  renderPositionWaters();
  updatePositionMap();
  document.getElementById('position-search')?.focus({ preventScroll: true });
}

function renderPositionWaters() {
  const search = document.getElementById('position-search');
  if (!search) return;
  const query = search.value.trim().toLocaleLowerCase();
  const choices = waters
    .map((water, index) => ({ water, index }))
    .filter(({ water }) => [water.zh, water.en].some(n => n.toLocaleLowerCase().includes(query)));
  document.getElementById('position-waters').innerHTML = choices.length
    ? choices.map(({ index }) => `<button type="button" class="btn" data-action="position-water" data-id="${index}" aria-pressed="${positionPicker.water === index}">${escapeHtml(waterLabel(index))}</button>`).join('')
    : `<p class="muted" role="status">${t('noWaterMatches')}</p>`;
}

function updatePositionMap() {
  const { point, water } = positionPicker;
  document.getElementById('position-art').innerHTML =
    mapArt(water) + (point ? `<span class="position-marker" style="left:${point.x}%;top:${point.y}%">${icon('pin')}</span>` : '');
  document.querySelector('[data-action="position-confirm"]').disabled = !point;
}

function setPositionPoint(x, y) {
  positionPicker.point = {
    water: positionPicker.water,
    x: Math.min(92, Math.max(8, x)),
    y: Math.min(88, Math.max(8, y)),
  };
  updatePositionMap();
}

function returnToCatchForm() {
  const dialog = document.getElementById('editor');
  const form = document.getElementById('catch-form');
  document.getElementById('position-picker')?.remove();
  form.hidden = false;
  document.getElementById('catch-position').innerHTML = catchPositionField();
  dialog.querySelector('#dialog-title').textContent = positionPicker.formTitle;
  form.scrollTop = positionPicker.scroll;
  positionPicker = null;
  form.querySelector('[data-action="pick-catch-position"]')?.focus({ preventScroll: true });
}

function showFullCatchPhoto(dialog, returnScroll) {
  const preview = dialog.querySelector('.catch-detail-scroll');
  const image = preview?.querySelector('.catch-detail-image');
  const full = dialog.querySelector('.catch-detail-full');
  if (!image || !full) return;
  full.dataset.returnScroll = String(returnScroll ?? preview.scrollTop);
  const fullImage = image.cloneNode();
  fullImage.removeAttribute('class');
  fullImage.style.width = '100%';
  fullImage.style.height = 'auto';
  full.replaceChildren(fullImage);
  preview.hidden = true;
  dialog.querySelector('.dialog-footer').hidden = true;
  full.hidden = false;
  dialog.querySelector('#dialog-title').textContent = t('fullPhoto');
  const back = dialog.querySelector('[data-action="close"]');
  back.dataset.action = 'detail-back';
  back.setAttribute('aria-label', t('close'));
  back.innerHTML = icon('left');
  full.focus({ preventScroll: true });
}

function returnToCatchDetail(dialog) {
  const preview = dialog.querySelector('.catch-detail-scroll');
  const full = dialog.querySelector('.catch-detail-full');
  if (!preview || !full) return;
  full.hidden = true;
  full.replaceChildren();
  preview.hidden = false;
  dialog.querySelector('.dialog-footer').hidden = false;
  preview.scrollTop = Number(full.dataset.returnScroll || 0);
  dialog.querySelector('#dialog-title').textContent = t('detailTitle');
  const back = dialog.querySelector('[data-action="detail-back"]');
  if (back) {
    back.dataset.action = 'close';
    back.setAttribute('aria-label', t('close'));
    back.innerHTML = icon('close');
  }
  preview.querySelector('[data-action="detail-full"]')?.focus({ preventScroll: true });
}

function confirmDelete(id) {
  openDialog(
    t('deleteTitle'),
    `<div class="dialog-body"><p class="muted">${t('deleteText')}</p></div>`,
    `<button type="button" class="btn" data-action="catch-detail" data-id="${id}">${t('cancel')}</button>
     <button type="button" class="btn danger-solid" data-action="confirm-delete" data-id="${id}">${t('confirmDelete')}</button>`,
    { narrowCatch: true }
  );
}

function confirmDeleteSavedPhoto(id, index) {
  openDialog(
    t('deletePhotoTitle'),
    `<div class="dialog-body"><p class="muted">${t('deletePhotoText')}</p></div>`,
    `<button type="button" class="btn" data-action="catch-detail" data-id="${id}">${t('cancel')}</button>
     <button type="button" class="btn danger-solid" data-action="execute-delete-saved-photo" data-id="${id}" data-index="${index}">${t('confirmDeletePhoto')}</button>`,
    { narrowCatch: true }
  );
}

function gearForm(id) {
  const gear = gears.find(item => item.id === id) || { name: '', method: '', rod: '', reel: '', line: '', lure: '' };
  openDialog(
    t(id ? 'edit' : 'newGear'),
    `<form id="gear-form" data-id="${id || ''}">
      <div class="dialog-body">
        <div class="form-grid">
          <label class="form-field full"><span>${t('gearName')} *</span><input name="name" maxlength="60" value="${escapeHtml(localized(gear.name))}" required></label>
          <label class="form-field full"><span>${t('method')} *</span><select name="method" required>${option('', t('selectMethod'), gear.method)}${Object.keys(methods).map(k => option(k, nameOf(methods, k), gear.method)).join('')}</select></label>
          ${['rod', 'reel', 'line', 'lure'].map(k => `<label class="form-field"><span>${t(k)}</span><input name="${k}" maxlength="100" value="${escapeHtml(gear[k])}"></label>`).join('')}
        </div>
      </div>
      <div class="dialog-footer">
        <button type="button" class="btn" data-action="close">${t('cancel')}</button>
        <button type="submit" class="btn primary">${t('save')}</button>
      </div>
    </form>`
  );
}

function weatherDialog() {
  openDialog(
    t('weatherTitle'),
    `<div class="dialog-body">
      <div class="row spread wrap">
        <button type="button" class="location-button" style="margin:0" data-action="location">${icon('pin')}${waterName(state.water)}</button>
        <input id="weather-date" type="date" min="2026-11-02" max="2026-11-08" value="${state.date}" aria-label="${t('date')}" style="min-height:42px;padding:6px 10px;border-radius:9px;border:1px solid var(--line);background:var(--surface-well)">
      </div>
      <div class="scroll-table" tabindex="0" role="region" aria-label="${t('hourly')}">
        <table class="weather-table">
          <thead>
            <tr><th>${t('time')}</th>${['06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00'].map(hr => `<th>${hr}</th>`).join('')}</tr>
          </thead>
          <tbody>
            <tr><th>${t('temperature')} °C</th>${[21, 22, 24, 26, 25, 23, 22].map(v => `<td>${v}°</td>`).join('')}</tr>
            <tr><th>${t('rain')} %</th>${[10, 10, 20, 20, 15, 10, 10].map(v => `<td>${v}%</td>`).join('')}</tr>
            <tr><th>${t('windSpeed')}</th>${[1.2, 1.6, 2.4, 2.6, 2.2, 1.8, 1.4].map(v => `<td>${v}</td>`).join('')}</tr>
            <tr><th>${t('pressure')} hPa</th>${[1015, 1015, 1014, 1013, 1013, 1014, 1015].map(v => `<td>${v}</td>`).join('')}</tr>
          </tbody>
        </table>
      </div>
      <details open>
        <summary>${t('showCharts')}</summary>
        ${miniChart(false)}
        ${miniChart(true)}
      </details>
    </div>`,
    `<button type="button" class="btn" data-action="close">${t('close')}</button>`
  );
}

function miniChart(pressure) {
  const values = pressure ? [1015, 1015, 1014, 1013, 1013, 1014, 1015] : [21, 22, 24, 26, 25, 23, 22];
  const min = pressure ? 1012 : 0;
  const max = pressure ? 1016 : 30;
  const y = value => 145 - ((value - min) / (max - min)) * 105;
  const ticks = pressure ? [1012, 1014, 1016] : [0, 10, 20, 30];
  const strokeColor = pressure ? 'var(--cyan)' : '#ffb454';
  const points = values.map((v, i) => `${52 + i * 72},${y(v)}`).join(' ');
  const areaPoints = `52,145 ${points} ${52 + (values.length - 1) * 72},145`;
  return `<svg class="chart" viewBox="0 0 520 175" role="img" aria-label="${t(pressure ? 'pressure' : 'temperature')}">
    <text x="6" y="15">${t(pressure ? 'pressure' : 'temperature')} (${pressure ? 'hPa' : '°C'})</text>
    ${ticks.map(v => `<path d="M52 ${y(v)}H492" stroke="var(--line)"/><text x="6" y="${y(v) + 4}">${v}</text>`).join('')}
    <polygon points="${areaPoints}" fill="${strokeColor}" opacity="0.12"/>
    <polyline points="${points}" fill="none" stroke="${strokeColor}" stroke-width="2.5"/>
    ${values.map((v, i) => `<circle cx="${52 + i * 72}" cy="${y(v)}" r="3.2" fill="${strokeColor}"/>`).join('')}
    <text x="42" y="168">06:00</text>
    <text x="186" y="168">10:00</text>
    <text x="330" y="168">14:00</text>
    <text x="466" y="168">18:00</text>
  </svg>`;
}

function locationDialog() {
  openDialog(
    t('selectLocation'),
    `<div class="dialog-body stack">
      ${waters.map((_, i) => `<button type="button" class="btn" style="justify-content:space-between" data-action="select-location" data-id="${i}">
        <span class="row">${icon('pin')}${waterName(i)}</span>
        ${state.water === i ? icon('check') : ''}
      </button>`).join('')}
    </div>`
  );
}

function basisDialog() {
  openDialog(
    t('basisTitle'),
    `<div class="dialog-body stack">
      ${['basisWeather', 'basisLogs', 'basisGear'].map(k => `<div class="field-note">${t(k)}</div>`).join('')}
    </div>`,
    `<button type="button" class="btn primary" data-action="discuss-advice"><span>${t('discuss')}</span>${icon('arrow')}</button>`
  );
}

function showCatchOnMap(id) {
  const record = catches.find(item => item.id === id);
  const point = record && catchPosition(record);
  if (!point) return;
  state.water = point.water;
  state.pin = id;
  state.zoom = 1;
  state.mapFog = false;
  document.getElementById('editor').close();
  navigate('map');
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

function focusVisibleControl(selector) {
  const control = [...document.querySelectorAll(selector)].find(el => el.getClientRects().length);
  control?.focus({ preventScroll: true });
}

function toast(message) {
  const target = document.getElementById('toast');
  clearTimeout(toastTimer);
  target.textContent = message;
  target.classList.add('show');
  toastTimer = setTimeout(() => target.classList.remove('show'), 3200);
}

function releaseUnusedPhotos() {
  const used = new Set(catches.flatMap(r => r.photos));
  for (const url of ownedUrls) {
    if (!used.has(url)) {
      URL.revokeObjectURL(url);
      ownedUrls.delete(url);
    }
  }
}

function updateWaterControls() {
  const strip = document.getElementById('water-strip');
  const controls = document.querySelector('.arrow-controls');
  if (!strip || !controls) return;
  controls.hidden = strip.scrollWidth <= strip.clientWidth + 3;
  controls.children[0].disabled = strip.scrollLeft < 3;
  controls.children[1].disabled = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 3;
}

function handleAction(event) {
  const button = event.target.closest('[data-action]');
  if (!button) {
    if (state.accountOpen && !event.target.closest('.sidebar-account') && !event.target.closest('.topbar')) {
      state.accountOpen = false;
      render();
    }
    return;
  }
  const { action, id } = button.dataset;
  const dialog = document.getElementById('editor');

  switch (action) {
    case 'set-theme':
      applyTheme(button.dataset.theme);
      state.accountOpen = false;
      render();
      break;
    case 'toggle-theme':
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      state.accountOpen = false;
      render();
      break;
    case 'toggle-account':
      state.accountOpen = !state.accountOpen;
      render();
      break;
    case 'sign-out':
      state.accountOpen = false;
      render();
      toast(t('signedOutToast'));
      break;
    case 'language': {
      const y = scrollY;
      state.language = state.language === 'zh' ? 'en' : 'zh';
      const url = new URL(location.href);
      url.searchParams.set('lang', state.language);
      history.replaceState(null, '', url);
      render();
      window.scrollTo(0, y);
      focusVisibleControl('.lang');
      break;
    }
    case 'new-catch':
      catchForm();
      break;
    case 'edit-catch':
      catchForm(id);
      break;
    case 'cancel-edit-catch':
      if (id) catchDetail(id);
      else dialog.close();
      break;
    case 'catch-detail':
      catchDetail(id);
      break;
    case 'detail-full':
      showFullCatchPhoto(dialog);
      break;
    case 'detail-back':
      returnToCatchDetail(dialog);
      break;
    case 'detail-photo': {
      const scroll = dialog.querySelector('.catch-detail-scroll')?.scrollTop ?? 0;
      catchDetail(id, Number(button.dataset.index));
      dialog.querySelector('.catch-detail-scroll').scrollTop = scroll;
      break;
    }
    case 'detail-language': {
      state.language = state.language === 'zh' ? 'en' : 'zh';
      render();
      catchDetail(id, Number(button.dataset.index));
      break;
    }
    case 'confirm-delete-saved-photo':
      confirmDeleteSavedPhoto(id, Number(button.dataset.index));
      break;
    case 'execute-delete-saved-photo': {
      const record = catches.find(r => r.id === id);
      if (record) {
        record.photos.splice(Number(button.dataset.index), 1);
      }
      render();
      catchDetail(id, 0);
      toast(t('photoDeleted'));
      break;
    }
    case 'remove-draft-photo': {
      photoDraft.splice(Number(button.dataset.index), 1);
      activePhotoIndex = Math.max(0, activePhotoIndex - 1);
      const formId = dialog.querySelector('#catch-form')?.dataset.id;
      renderCatchFormDialog(formId, catches.find(r => r.id === formId));
      break;
    }
    case 'form-switch-photo': {
      activePhotoIndex = Number(button.dataset.index);
      const formId = dialog.querySelector('#catch-form')?.dataset.id;
      renderCatchFormDialog(formId, catches.find(r => r.id === formId));
      break;
    }
    case 'close':
      if (positionPicker) returnToCatchForm();
      else dialog.close();
      break;
    case 'pick-catch-position':
      openPositionPicker();
      break;
    case 'remove-catch-position':
      catchPositionDraft = null;
      document.getElementById('catch-position').innerHTML = catchPositionField();
      break;
    case 'show-catch-on-map':
      showCatchOnMap(id);
      break;
    case 'position-water':
      if (positionPicker.water !== Number(id)) positionPicker.point = null;
      positionPicker.water = Number(id);
      renderPositionWaters();
      updatePositionMap();
      break;
    case 'position-drop': {
      const box = button.getBoundingClientRect();
      const x = event.detail === 0 ? 50 : ((event.clientX - box.left) / box.width) * 100;
      const y = event.detail === 0 ? 50 : ((event.clientY - box.top) / box.height) * 100;
      setPositionPoint(x, y);
      break;
    }
    case 'position-example':
      setPositionPoint(44, 58);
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
    case 'delete-catch':
      confirmDelete(id);
      break;
    case 'confirm-delete':
      catches = catches.filter(r => r.id !== id);
      dialog.close();
      render();
      releaseUnusedPhotos();
      toast(t('deleted'));
      break;
    case 'water-prev':
    case 'water-next': {
      const card = document.querySelector('.water-card');
      if (card) {
        document.getElementById('water-strip').scrollBy({
          left: (action === 'water-next' ? 1 : -1) * (card.getBoundingClientRect().width + 16),
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        });
      }
      break;
    }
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
      document.querySelector(`[data-action="pin"][data-id="${id}"]`)?.focus({ preventScroll: true });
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
      document.querySelector(`[data-action="filter"][data-id="${id}"]`)?.focus({ preventScroll: true });
      break;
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
    case 'discuss-advice':
      if (dialog.open) dialog.close();
      navigate('ai');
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
    case 'prompt':
      sendMessage(t(id), id);
      break;
  }
}

function handleSubmit(event) {
  const form = event.target;
  if (!['catch-form', 'gear-form', 'chat-form'].includes(form.id)) return;
  event.preventDefault();
  if (!form.reportValidity()) return;
  const data = Object.fromEntries(new FormData(form).entries());
  if (form.id === 'chat-form') {
    sendMessage(data.message);
    return;
  }
  if (form.id === 'catch-form') {
    const original = catches.find(r => r.id === form.dataset.id);
    const record = {
      ...original,
      ...data,
      ...(catchPositionDraft || { water: '', x: undefined, y: undefined }),
      id: original?.id || `local-${Date.now()}`,
      water: catchPositionDraft?.water ?? '',
      photos: [...photoDraft],
    };
    if (original) {
      catches = catches.map(item => (item.id === original.id ? record : item));
    } else {
      catches.unshift(record);
    }
    if (catchPositionDraft) state.pin = record.id;
    document.getElementById('editor').close();
    render();
    toast(t('saved'));
    catchDetail(record.id);
  } else {
    const gear = { ...data, id: form.dataset.id || `local-${Date.now()}` };
    if (form.dataset.id) {
      gears = gears.map(item => (item.id === gear.id ? gear : item));
    } else {
      gears.push(gear);
    }
    state.gear = gear.id;
    document.getElementById('editor').close();
    render();
    toast(t('gearSaved'));
  }
}

function handlePhotoUpload(input, append = false) {
  const files = Array.from(input.files || []);
  const error = document.getElementById('form-error');
  const nextCount = (append ? photoDraft.length : 0) + files.length;
  if (
    nextCount > 2 ||
    files.some(file => !['image/jpeg', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024)
  ) {
    if (error) error.textContent = t('photoError');
    input.value = '';
    return;
  }
  const urls = files.map(file => {
    const url = URL.createObjectURL(file);
    ownedUrls.add(url);
    return url;
  });
  photoDraft = append ? [...photoDraft, ...urls] : urls;
  activePhotoIndex = photoDraft.length - 1;
  const dialog = document.getElementById('editor');
  const formId = dialog.querySelector('#catch-form')?.dataset.id;
  renderCatchFormDialog(formId, catches.find(r => r.id === formId));
}

function handleNavigation() {
  const view = location.hash.slice(1);
  state.view = ['home', 'map', 'logs', 'gear', 'ai'].includes(view) ? view : 'home';
  render();
  window.scrollTo(0, 0);
  document.getElementById('main')?.focus({ preventScroll: true });
}

document.addEventListener('scroll', e => {
  if (e.target.id === 'water-strip') updateWaterControls();
}, true);
window.addEventListener('resize', updateWaterControls);
document.addEventListener('click', handleAction);
document.addEventListener('submit', handleSubmit);
document.addEventListener('input', event => {
  if (event.target.id === 'catch-search') {
    state.query = event.target.value;
    document.getElementById('catch-results').innerHTML = catchResults();
  }
  if (event.target.id === 'position-search') {
    renderPositionWaters();
  }
});
document.addEventListener('change', event => {
  if (event.target.id === 'empty-toggle') {
    state.empty = event.target.checked;
    state.messages = [];
    state.query = '';
    state.logFilter = 'all';
    render();
  }
  if (event.target.dataset.context) {
    state.context[event.target.dataset.context] = event.target.checked;
  }
  if (event.target.id === 'photo-input') {
    handlePhotoUpload(event.target, false);
  }
  if (event.target.id === 'photo-input-add') {
    handlePhotoUpload(event.target, true);
  }
  if (event.target.id === 'weather-date') {
    state.date = event.target.value;
  }
});

const editor = document.getElementById('editor');
editor.addEventListener('keydown', event => {
  if (!event.target.matches('[data-action="position-drop"]') || !positionPicker) return;
  const delta = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[event.key];
  if (!delta) return;
  event.preventDefault();
  setPositionPoint((positionPicker.point?.x ?? 50) + delta[0], (positionPicker.point?.y ?? 50) + delta[1]);
});
editor.addEventListener('cancel', event => {
  if (positionPicker) {
    event.preventDefault();
    returnToCatchForm();
    return;
  }
  if (!editor.querySelector('.catch-detail-full:not([hidden])')) return;
  event.preventDefault();
  returnToCatchDetail(editor);
});
editor.addEventListener('close', () => {
  if (editor.open) return;
  releaseUnusedPhotos();
  if (dialogFocus?.isConnected) dialogFocus.focus({ preventScroll: true });
  else focusVisibleControl('[data-action="new-catch"]');
});

window.addEventListener('hashchange', handleNavigation);
window.addEventListener('pagehide', () => {
  for (const url of ownedUrls) URL.revokeObjectURL(url);
  ownedUrls.clear();
  clearTimeout(toastTimer);
});

applyTheme(state.theme);
handleNavigation();
