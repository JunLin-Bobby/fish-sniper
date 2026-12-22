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

const STORAGE_LANG_KEY = 'fishsniper.v4.language';
const STORAGE_USERNAME_KEY = 'fishsniper.v4.username';

function readInitialLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // Fallback to Traditional Chinese when storage is blocked
  }
  return 'zh';
}

function readInitialUsername() {
  try {
    const saved = localStorage.getItem(STORAGE_USERNAME_KEY);
    if (saved && saved.trim()) return saved.trim().slice(0, 40);
  } catch {
    // Fallback to sample user
  }
  return 'Bobby Lin';
}

const initialLanguage = readInitialLanguage();
const initialUsername = readInitialUsername();

const state = {
  language: initialLanguage,
  settingsLangDraft: initialLanguage,
  username: initialUsername,
  settingsUsernameDraft: initialUsername,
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
  aiProfileMode: 'both', // 'both' | 'logs' | 'gear' | 'none' (matches 08-f-use-cases.md)
  quotaUsed: 4,
  quotaLimit: 100,
  briefCache: {},
  briefStream: null,
  briefAdviceIndex: 0,
  chatStreaming: null,
  attachments: [],
  attachDeckOpen: false,
  attachDeckTab: 'catch', // 'catch' | 'gear'
  attachDeckIndex: 0,
  attachTouchRevealId: null,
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
  {
    id: 'c4',
    species: 'nile_tilapia',
    method: 'pole',
    water: 0,
    size: '29',
    weight: '540',
    date: '2026-10-16',
    time: '08:15',
    gear: 'g3',
    notes: '南側淺灘手竿飄落咬口，水色微濁時活性最佳。',
    photos: ['assets/IMG_6215.png'],
    x: 34,
    y: 62,
  },
  {
    id: 'c5',
    species: 'culter',
    method: 'lure',
    water: 3,
    size: '41',
    weight: '620',
    date: '2026-10-11',
    time: '17:20',
    gear: 'g4',
    notes: '黃昏表層米諾快收抽停，岩壁外側連中兩尾。',
    photos: ['assets/IMG_6243.png'],
    x: 52,
    y: 28,
  },
  {
    id: 'c6',
    species: 'peacock_bass',
    method: 'lure',
    water: 1,
    size: '36',
    weight: '790',
    date: '2026-10-05',
    time: '15:40',
    gear: 'g1',
    notes: '草岸轉角斜拋鉛筆，慢拖兩下後突襲追咬。',
    photos: ['assets/IMG_6215.png'],
    x: 64,
    y: 48,
  },
];

/* 11-fishing-gears (Option B): 3 Specialized Gear Tables (rod / reel / lure) + Composed Setups */
const ROD_POWERS = ['XUL', 'UL', 'UL+', 'L', 'L+', 'ML', 'ML+', 'M', 'M+', 'MH', 'MH+', 'H', 'XH', 'XXH'];

function computeRodLengthCm(feet, inches) {
  if (feet === '' || feet === null || feet === undefined) return null;
  const f = Number(feet);
  const i = inches === '' || inches === null || inches === undefined ? 0 : Number(inches);
  if (!Number.isFinite(f) || f < 1 || !Number.isFinite(i) || i < 0 || i > 11) return null;
  return Math.round((f * 12 + i) * 2.54);
}

function formatGearItemSpec(item) {
  if (item.category === 'rod') {
    const parts = [];
    if (item.rodType) parts.push(t(item.rodType === 'casting' ? 'gearRodCasting' : 'gearRodSpinning'));
    if (item.lengthFeet != null) {
      const inc = item.lengthInches ?? 0;
      const cm = computeRodLengthCm(item.lengthFeet, inc);
      parts.push(`${item.lengthFeet}'${inc}"${cm ? ` (${cm}cm)` : ''}`);
    }
    if (item.power) parts.push(item.power);
    if (item.lureWeightMinG != null && item.lureWeightMaxG != null) {
      parts.push(`${item.lureWeightMinG}–${item.lureWeightMaxG}g`);
    } else if (item.lureWeightMinG != null) {
      parts.push(`≥${item.lureWeightMinG}g`);
    } else if (item.lureWeightMaxG != null) {
      parts.push(`≤${item.lureWeightMaxG}g`);
    }
    return parts.join(' · ') || t('rod');
  }
  if (item.category === 'lure') {
    const parts = [];
    if (item.lengthValue != null && item.lengthUnit) parts.push(`${item.lengthValue} ${item.lengthUnit}`);
    if (item.weightG != null) parts.push(`${item.weightG}g`);
    return parts.join(' · ') || t('lure');
  }
  return item.spec || t('reel');
}

let gearItems = [
  { id: 'r1', category: 'rod', name: 'EXPRIDE 265UL+', brand: 'Shimano', rodType: 'spinning', lureWeightMinG: 2, lureWeightMaxG: 10, lengthFeet: 6, lengthInches: 5, power: 'UL+' },
  { id: 'r2', category: 'rod', name: 'BLACK LABEL 6101ML', brand: 'Daiwa', rodType: 'casting', lureWeightMinG: 3.5, lureWeightMaxG: 14, lengthFeet: 6, lengthInches: 10, power: 'ML' },
  { id: 'r3', category: 'rod', name: 'POISON ADRENA 1610M', brand: 'Shimano', rodType: 'casting', lureWeightMinG: 7, lureWeightMaxG: 21, lengthFeet: 6, lengthInches: 10, power: 'M' },
  { id: 'rl1', category: 'reel', name: 'VANFORD C2000S', brand: 'Shimano', spec: 'C2000S · 5.1:1' },
  { id: 'rl2', category: 'reel', name: 'TATULA SV TW 103', brand: 'Daiwa', spec: '7.1:1 · SV Boost' },
  { id: 'rl3', category: 'reel', name: 'STRADIC 2500SHG', brand: 'Shimano', spec: '2500SHG · 6.0:1' },
  { id: 'l1', category: 'lure', name: 'VIB 46S', brand: 'HR VALLEY HUNTER', lengthValue: 4.6, lengthUnit: 'cm', weightG: 7 },
  { id: 'l2', category: 'lure', name: 'YAMASENKO 4"', brand: 'Gary Yamamoto', lengthValue: 4, lengthUnit: 'in', weightG: 8.5 },
  { id: 'l3', category: 'lure', name: 'VISION ONETEN Jr.', brand: 'Megabass', lengthValue: 9.8, lengthUnit: 'cm', weightG: 10.5 },
  { id: 'l4', category: 'lure', name: 'CHUBBY MINNOW 38', brand: 'Jackall', lengthValue: 3.8, lengthUnit: 'cm', weightG: 2.3 },
];

let gearSetups = [
  { id: 'g1', name: ['微物泛用組', 'Finesse All-Round'], rodId: 'r1', reelId: 'rl1', lureId: 'l1', isPrimary: true },
  { id: 'g2', name: ['草岸黑鱸槍柄組', 'Cover Casting'], rodId: 'r2', reelId: 'rl2', lureId: 'l2', isPrimary: false },
  { id: 'g3', name: ['遠投備用直柄組', 'Shore Spinning'], rodId: 'r3', reelId: 'rl3', lureId: '', isPrimary: false },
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
    briefIdleTitle: '點擊產生今日出釣策略',
    briefIdleText: '將結合目前地點、選定日期的天氣預報與你的附近魚獲紀錄即時推論（預設不自動消耗額度）。',
    generateBrief: '產生今日建議',
    regenerateBrief: '重新產生',
    stopGen: '停止',
    cachedLabel: '已快取',
    adviceTitle: '鎖定橋墩陰影與草岸邊緣',
    adviceDropTitle: '降壓變天，把握水面與淺場咬口',
    adviceText: '氣壓穩定微降，先從木棧道與草邊結構慢速搜尋，停頓 2–3 秒誘導攻擊。',
    adviceDropText: '氣壓下滑且雲層增厚，活性提升。建議加快搜索節奏並優先測試淺草與倒木區。',
    adviceEmptyTitle: '準備你的第一趟出釣紀錄',
    adviceEmptyText: '先挑一片水域查看天氣，上傳第一筆實拍魚獲後，策略將逐步對齊你的釣魚路線。',
    discuss: '進入 AI 討論',
    basis: '建議依據',
    briefSpotLabel: '建議座標',
    briefSpotPendingName: '地名轉換待開發',
    briefRainLabel: '降雨機率',
    briefWindLabel: '風速',
    briefWindowLabel: '最佳時段',
    briefTierPrefix: '推薦程度',
    tierLow: '低',
    tierMedium: '中',
    tierHigh: '高',
    tierPeak: '極高',
    briefAdviceSectionLabel: '特別建議 · 左右滑動切換',
    briefRecSpeciesLabel: '推薦魚種',
    quotaLeft: '今日剩餘',
    clearChat: '清除對話',
    clearChatToast: '已清空對話紀錄（當日額度維持不變）',
    profileModeLabel: '預演資料狀態',
    profileBoth: '魚獲＋裝備',
    profileLogs: '只有魚獲',
    profileGear: '只有裝備',
    profileNone: '無資料',
    attachBtn: '附加紀錄卡',
    attachCatchTab: '魚獲卡',
    attachGearTab: '裝備卡',
    attachHint: '懸停或輕觸卡片顯示資訊 · 點中央卡附加（最多 3 張）',
    attachTextOnly: '僅傳純文字摘要給 AI',
    attachAddCenter: '附加中央卡片',
    attachRemoveCenter: '取消附加',
    attachMaxToast: '單則訊息最多附加 3 張紀錄卡',
    attachEmptyDeck: '此資料狀態下目前沒有可附加的卡片',
    traceRunning: 'AI 代理正在查證資料⋯',
    traceDonePrefix: '已查證',
    traceDoneSuffix: '項資料',
    abortedNote: '已中止生成（未寫入對話記憶）',
    uc1: '今天適合釣魚嗎？',
    uc2: '我今天想用這組裝備釣魚',
    uc3: '今天都釣不到魚，該怎麼辦？',
    uc4: '今天適合去日月潭釣魚嗎？',
    uc5: '今天適合釣吳郭魚嗎？',
    uc6: '德州釣組配幾克鉛比較好？',
    chatTempLabel: '氣溫',
    chatRainLabel: '降雨',
    chatWindLabel: '風速',
    chatLureLabel: '推薦擬餌',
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
    newGear: '組合套裝',
    edit: '編輯',
    useGear: '帶入 AI 策略',
    rod: '釣竿', reel: '捲線器', line: '釣線', lure: '路亞',
    gearSetupsTitle: '套裝',
    gearPrimaryTag: '主力',
    gearAddItem: '新增',
    gearAddRod: '新增釣竿',
    gearAddReel: '新增捲線器',
    gearAddLure: '新增路亞',
    gearEditRod: '編輯釣竿',
    gearEditReel: '編輯捲線器',
    gearEditLure: '編輯路亞',
    gearNewSetup: '組合套裝',
    gearEditSetup: '編輯套裝',
    gearSetupName: '套裝名稱',
    gearModelName: '型號名稱',
    gearBrand: '品牌',
    gearSpec: '規格',
    gearRodType: '柄型',
    gearRodSpinning: '直柄',
    gearRodCasting: '槍柄',
    gearCastWeight: '可拋投克重（g）',
    gearRodLength: '長度（呎 / 寸）',
    gearPower: 'Power',
    gearPowerUnset: '不指定',
    gearLureLength: '長度',
    gearLureWeight: '重量（g）',
    gearRodTypeRequired: '請選擇直柄或槍柄。',
    gearCastWeightInvalid: '可拋投克重須介於 0.1–999 g，且下限不可大於上限。',
    gearRodLengthInvalid: '長度請輸入 1–30 呎與 0–11 寸。',
    gearLureSpecInvalid: '路亞重量須為 0.1–999 g，長度須大於 0 且不超過 999。',
    gearOptionalLure: '不指定路亞',
    gearUnsetLure: '未指定',
    gearCatchUnit: '尾',
    gearTopPrefix: '最常釣到',
    gearSetPrimary: '設為主力套裝',
    gearDeleteItem: '刪除單品',
    gearDeleteSetup: '刪除套裝',
    gearSetupNeedMin: '套裝至少需選擇 1 支釣竿與 1 顆捲線器。',
    gearItemInUseErr: '此單品正被套裝使用，請先更換或刪除關聯套裝：',
    gearUnbound: '不綁定套裝',
    gearSavedToast: '已儲存裝備設定',
    gearDeletedToast: '已刪除裝備',
    aiTitle: 'AI 策略室',
    context: '參考資料',
    contextWeather: '當日天氣', contextLogs: '私人魚獲', contextMap: '地圖標記', contextGear: '常用裝備',
    hello: '今天目標鎖定哪片水域？',
    helloText: '告訴我你的時間與目標魚種，我們結合預報、裝備與實拍紀錄擬定路線。',
    ask1: '只有一小時怎麼打？', ask2: '這把槍柄適合什麼釣組？', ask3: '分析我最近的魚獲規律',
    chatPlaceholder: '問問今日釣況、水域或裝備…',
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
    settings: '設定',
    settingsNavGroup: '帳號設定',
    settingsPreferences: '偏好設定',
    settingsBack: '返回主頁',
    settingsProfileTitle: '個人資訊',
    settingsEmail: 'Email',
    settingsUsername: '使用者名稱',
    settingsUsernamePlaceholder: '輸入顯示名稱',
    settingsProfileSaved: '已更新使用者名稱',
    settingsLangTitle: '語言',
    settingsLangLabel: '介面語言',
    settingsSave: '儲存',
    settingsConfirmTitle: '確認變更介面語言',
    settingsConfirmText: '變更介面語言後將重新整理頁面以套用設定。',
    settingsConfirmBtn: '確認並重新整理',
    settingsStorageError: '瀏覽器目前無法寫入本機儲存空間，請檢查隱私設定後再試。',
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
    briefIdleTitle: 'Generate today’s fishing brief',
    briefIdleText: 'Combines the selected spot’s forecast and your nearby catches on demand (zero quota used until clicked).',
    generateBrief: 'Generate Brief',
    regenerateBrief: 'Regenerate',
    stopGen: 'Stop',
    cachedLabel: 'Cached',
    adviceTitle: 'Target dock shade & grass edges',
    adviceDropTitle: 'Falling pressure — hit shallow cover',
    adviceText: 'Steady barometric trend. Work slow soft plastics along timber pilings and grass edges with 2–3s pauses.',
    adviceDropText: 'Dropping pressure and thicker cloud cover trigger aggressive feeding. Speed up search baits around shallow grass.',
    adviceEmptyTitle: 'Start your personal field journal',
    adviceEmptyText: 'Pick a water to check conditions, then log your first catch photo to tailor future briefs.',
    discuss: 'Plan in AI Studio',
    basis: 'Basis',
    briefSpotLabel: 'Target Coords',
    briefSpotPendingName: 'Reverse geocoding TBD',
    briefRainLabel: 'Rain Chance',
    briefWindLabel: 'Wind Speed',
    briefWindowLabel: 'Best Window',
    briefTierPrefix: 'Rating',
    tierLow: 'Low',
    tierMedium: 'Fair',
    tierHigh: 'High',
    tierPeak: 'Prime',
    briefAdviceSectionLabel: 'Species Tactics · Swipe',
    briefRecSpeciesLabel: 'Target',
    quotaLeft: 'Quota left',
    clearChat: 'Clear chat',
    clearChatToast: 'Chat cleared (daily quota unchanged)',
    profileModeLabel: 'Demo Data State',
    profileBoth: 'Catches + Gear',
    profileLogs: 'Catches Only',
    profileGear: 'Gear Only',
    profileNone: 'No Data',
    attachBtn: 'Attach cards',
    attachCatchTab: 'Catch Cards',
    attachGearTab: 'Gear Cards',
    attachHint: 'Hover or tap card for details · Click center card to attach (max 3)',
    attachTextOnly: 'Text summary only sent to AI',
    attachAddCenter: 'Attach Center Card',
    attachRemoveCenter: 'Remove Attachment',
    attachMaxToast: 'Up to 3 cards per message',
    attachEmptyDeck: 'No cards available in this demo data state',
    traceRunning: 'Agent verifying live data…',
    traceDonePrefix: 'Verified',
    traceDoneSuffix: 'sources',
    abortedNote: 'Stopped early (not saved to memory)',
    uc1: 'Is today good for fishing?',
    uc2: 'I want to fish with this gear today',
    uc3: 'Not getting any bites today, what should I adjust?',
    uc4: 'Is Sun Moon Lake good for fishing today?',
    uc5: 'Is today good for targeting tilapia?',
    uc6: 'What sinker weight works best for a Texas rig?',
    chatTempLabel: 'Temp',
    chatRainLabel: 'Rain',
    chatWindLabel: 'Wind',
    chatLureLabel: 'Recommended Lures',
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
    newGear: 'Build Setup',
    edit: 'Edit',
    useGear: 'Discuss in AI',
    rod: 'Rod', reel: 'Reel', line: 'Line', lure: 'Lure',
    gearSetupsTitle: 'Setups',
    gearPrimaryTag: 'Primary',
    gearAddItem: 'Add',
    gearAddRod: 'Add Rod',
    gearAddReel: 'Add Reel',
    gearAddLure: 'Add Lure',
    gearEditRod: 'Edit Rod',
    gearEditReel: 'Edit Reel',
    gearEditLure: 'Edit Lure',
    gearNewSetup: 'Build Setup',
    gearEditSetup: 'Edit Setup',
    gearSetupName: 'Setup Name',
    gearModelName: 'Model Name',
    gearBrand: 'Brand',
    gearSpec: 'Spec',
    gearRodType: 'Rod Type',
    gearRodSpinning: 'Spinning',
    gearRodCasting: 'Casting',
    gearCastWeight: 'Casting Weight (g)',
    gearRodLength: 'Length (ft / in)',
    gearPower: 'Power',
    gearPowerUnset: 'None',
    gearLureLength: 'Length',
    gearLureWeight: 'Weight (g)',
    gearRodTypeRequired: 'Select Spinning or Casting.',
    gearCastWeightInvalid: 'Casting weight must be 0.1–999 g, with min ≤ max.',
    gearRodLengthInvalid: 'Enter 1–30 ft and 0–11 in.',
    gearLureSpecInvalid: 'Weight must be 0.1–999 g and length between 0 and 999.',
    gearOptionalLure: 'No lure selected',
    gearUnsetLure: 'Optional',
    gearCatchUnit: 'catches',
    gearTopPrefix: 'Top',
    gearSetPrimary: 'Set as primary setup',
    gearDeleteItem: 'Delete Item',
    gearDeleteSetup: 'Delete Setup',
    gearSetupNeedMin: 'A setup requires at least 1 rod and 1 reel.',
    gearItemInUseErr: 'Still used by setup(s). Update or delete them first: ',
    gearUnbound: 'No setup bound',
    gearSavedToast: 'Gear saved',
    gearDeletedToast: 'Gear removed',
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
    settings: 'Settings',
    settingsNavGroup: 'Account Settings',
    settingsPreferences: 'Preferences',
    settingsBack: 'Back to dashboard',
    settingsProfileTitle: 'Profile information',
    settingsEmail: 'Email',
    settingsUsername: 'Username',
    settingsUsernamePlaceholder: 'Enter display name',
    settingsProfileSaved: 'Username updated',
    settingsLangTitle: 'Language',
    settingsLangLabel: 'Interface language',
    settingsSave: 'Save',
    settingsConfirmTitle: 'Confirm Language Change',
    settingsConfirmText: 'Changing the interface language will reload the page to apply your setting.',
    settingsConfirmBtn: 'Confirm & Reload',
    settingsStorageError: 'Unable to save to browser storage. Check privacy settings and try again.',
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
  arrowLeft: 'M19 12H5m5-5-5 5 5 5',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  stop: 'M7 7h10v10H7Z',
  trash: 'M5 7h14m-9 4v5m4-5v5M8 7l1-2h6l1 2m-1 0v12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V7',
  chevDown: 'm6 9 6 6 6-6',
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
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 4v4.2l2.8 1.8',
  gauge: 'M4 15a8 8 0 1 1 16 0M12 15l3.5-4.5',
  cloud: 'M7.5 18h10a3.8 3.8 0 0 0 .5-7.5A5.5 5.5 0 0 0 7.2 9.2 4.2 4.2 0 0 0 7.5 18Z',
  alert: 'M12 4 3.5 19h17ZM12 10v4m0 2.5h.01',
  expand: 'M15 4h5v5m0-5-6 6M9 20H4v-5m0 5 6-6',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-2.1a1.5 1.5 0 0 0 .3 1.65l.05.05a1.8 1.8 0 1 1-2.55 2.55l-.05-.05a1.5 1.5 0 0 0-1.65-.3 1.5 1.5 0 0 0-.9 1.37V18.3a1.8 1.8 0 1 1-3.6 0v-.08a1.5 1.5 0 0 0-.98-1.37 1.5 1.5 0 0 0-1.65.3l-.05.05a1.8 1.8 0 1 1-2.55-2.55l.05-.05a1.5 1.5 0 0 0 .3-1.65 1.5 1.5 0 0 0-1.37-.9H5.7a1.8 1.8 0 1 1 0-3.6h.08a1.5 1.5 0 0 0 1.37-.98 1.5 1.5 0 0 0-.3-1.65l-.05-.05a1.8 1.8 0 1 1 2.55-2.55l.05.05a1.5 1.5 0 0 0 1.65.3h.07a1.5 1.5 0 0 0 .83-1.37V5.7a1.8 1.8 0 1 1 3.6 0v.08a1.5 1.5 0 0 0 .9 1.37 1.5 1.5 0 0 0 1.65-.3l.05-.05a1.8 1.8 0 1 1 2.55 2.55l-.05.05a1.5 1.5 0 0 0-.3 1.65v.07a1.5 1.5 0 0 0 1.37.83h.08a1.8 1.8 0 1 1 0 3.6h-.08a1.5 1.5 0 0 0-1.37.9Z',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18',
  thermometer: 'M14 14.76V5a2 2 0 1 0-4 0v9.76a3.5 3.5 0 1 0 4 0ZM12 9v6',
  fish: 'M3 12c4.5-7.5 13-7.5 17.5 0-4.5 7.5-13 7.5-17.5 0Zm0 0-2-4v8ZM15.5 10.5h.01',
  rod: 'M4 20 18 4M18 4c1.5 1.2 2 3 2 5.5V14M8.5 15l2.5 2',
  reel: 'M11 15a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0-5h.01M11 15v5m-4 0h8m1-10 3-1.5v3',
  lure: 'M4.5 12c3-4.5 9.5-5 14-1.5l2-1.5v6l-2-1.5C14 17 7.5 16.5 4.5 12ZM9 10.8h.01M11 15.5v3a1.5 1.5 0 0 0 3 0',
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
function visibleGearItems(category = null) {
  return gearItems.filter(item => (!state.empty || item.id.startsWith('local-')) && (!category || item.category === category));
}

function resolveGearSetup(setup) {
  const rodObj = gearItems.find(i => i.id === setup.rodId) || null;
  const reelObj = gearItems.find(i => i.id === setup.reelId) || null;
  const lureObj = setup.lureId ? (gearItems.find(i => i.id === setup.lureId) || null) : null;
  return {
    ...setup,
    method: 'lure',
    rodObj,
    reelObj,
    lureObj,
    rod: rodObj ? rodObj.name : '—',
    reel: reelObj ? reelObj.name : '—',
    lure: lureObj ? lureObj.name : '',
    line: '',
  };
}

function visibleGears() {
  return gearSetups
    .filter(g => !state.empty || g.id.startsWith('local-'))
    .sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)))
    .map(resolveGearSetup);
}

function computeGearStats() {
  const setupBuckets = new Map();
  const itemBuckets = new Map();
  const addHit = (map, key, speciesId) => {
    if (!key) return;
    let bucket = map.get(key);
    if (!bucket) {
      bucket = { count: 0, speciesCounts: new Map() };
      map.set(key, bucket);
    }
    bucket.count += 1;
    if (speciesId) {
      bucket.speciesCounts.set(speciesId, (bucket.speciesCounts.get(speciesId) || 0) + 1);
    }
  };

  const setupsById = new Map(gearSetups.map(s => [s.id, s]));
  visibleCatches().forEach(c => {
    if (!c.gear) return;
    const setup = setupsById.get(c.gear);
    if (!setup) return;
    addHit(setupBuckets, setup.id, c.species);
    addHit(itemBuckets, setup.rodId, c.species);
    addHit(itemBuckets, setup.reelId, c.species);
    if (setup.lureId) addHit(itemBuckets, setup.lureId, c.species);
  });

  const finalize = map => {
    const out = new Map();
    map.forEach((bucket, key) => {
      let topSpecies = null;
      let topCount = 0;
      bucket.speciesCounts.forEach((cnt, sp) => {
        if (cnt > topCount) {
          topCount = cnt;
          topSpecies = sp;
        }
      });
      out.set(key, { count: bucket.count, topSpecies });
    });
    return out;
  };

  return { setups: finalize(setupBuckets), items: finalize(itemBuckets) };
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

function userInitial() {
  const name = (state.username || t('sampleUser')).trim();
  return (name[0] || 'B').toUpperCase();
}

function accountMenuHtml() {
  if (!state.accountOpen) return '';
  return `<div class="account-menu" role="menu" aria-label="${esc(state.username)}">
    <div class="account-menu-head">
      <strong>${esc(state.username)}</strong>
      <small>${esc(t('sampleEmail'))}</small>
    </div>
    <label class="row spread" style="font-size:12px;padding:4px 2px;cursor:pointer">
      <span>${t('newAccount')}</span>
      <input type="checkbox" class="switch-input" id="empty-toggle" ${state.empty ? 'checked' : ''}>
    </label>
    <a class="btn ghost" href="compare.html" style="justify-content:flex-start">${t('compareLink')}</a>
    <button type="button" class="btn ghost account-menu-item${state.view === 'settings' ? ' is-current' : ''}" data-action="open-settings" role="menuitem">
      ${icon('settings')}<span>${t('settings')}</span>
    </button>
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

  const isSettings = state.view === 'settings';
  const sidebarHtml = isSettings
    ? `<aside class="desktop-sidebar settings-sidebar">
      <div class="sidebar-inner settings-sidebar-inner">
        <div class="settings-sidebar-brand">${brand}</div>
        <div class="settings-sidebar-back-wrap">
          <button type="button" class="settings-back-nav" data-action="settings-back">
            ${icon('arrowLeft')}<span>${t('settingsBack')}</span>
          </button>
        </div>
        <nav class="settings-side-nav" aria-label="${t('settings')}">
          <span class="settings-nav-heading">${t('settingsNavGroup')}</span>
          <a href="#settings" class="nav-link" aria-current="page">
            ${icon('settings')}<span>${t('settingsPreferences')}</span>
          </a>
        </nav>
        <div class="sidebar-bottom">
          <button type="button" class="btn style-pill-btn" data-action="toggle-style-popover" aria-expanded="${state.styleOpen}">
            <span class="row">${icon('palette')}<span>${state.language === 'zh' ? curStyle.zh : curStyle.en}</span></span>
            <span class="style-pill-dot" aria-hidden="true"></span>
          </button>
          <div class="sidebar-account">
            <button type="button" class="avatar-chip" data-action="toggle-account" aria-expanded="${state.accountOpen}" aria-haspopup="menu">
              <span class="avatar-circle" aria-hidden="true">${esc(userInitial())}</span>
              <span>${esc(state.username)}</span>
            </button>
            ${accountMenuHtml()}
          </div>
        </div>
      </div>
    </aside>`
    : `<aside class="desktop-sidebar">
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
              <span class="avatar-circle" aria-hidden="true">${esc(userInitial())}</span>
              <span>${esc(state.username)}</span>
            </button>
            ${accountMenuHtml()}
          </div>
        </div>
      </div>
    </aside>`;

  document.getElementById('app').innerHTML = `
    ${sidebarHtml}

    <div class="workspace-shell">
      <header class="topbar">
        <div class="header-inner">
          ${brand}
          <div class="top-actions">
            <button type="button" class="lang-btn" data-action="toggle-style-popover" aria-label="${t('styleMenu')}" aria-expanded="${state.styleOpen}">${icon('palette')}</button>
            <button type="button" class="btn primary" data-action="new-catch" aria-label="${t('record')}">${icon('plus')}<span>${state.language === 'zh' ? '新增' : 'Log'}</span></button>
            <button type="button" class="lang-btn" data-action="toggle-account" aria-label="${esc(state.username)}" aria-expanded="${state.accountOpen}">
              <span class="avatar-circle" style="width:28px;height:28px;font-size:12px">${esc(userInitial())}</span>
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
  return ({ home: homePage, map: mapPage, logs: logsPage, gear: gearPage, ai: aiPage, settings: settingsPage })[state.view]();
}

/* ==========================================================================
   WORKSPACE 6: SETTINGS (#settings)
   Centralized Language Setting with Explicit Confirm & Reload
   ========================================================================== */
const LANGUAGE_OPTIONS = [
  { id: 'zh', label: '繁體中文', code: 'zh-TW' },
  { id: 'en', label: 'English', code: 'en' },
];

function languageOptionLabel(langId) {
  const opt = LANGUAGE_OPTIONS.find(item => item.id === langId) || LANGUAGE_OPTIONS[0];
  return `${opt.label} (${opt.code})`;
}

function isSettingsProfileDirty() {
  const trimmed = state.settingsUsernameDraft.trim();
  return Boolean(trimmed) && trimmed !== state.username;
}

function settingsPage() {
  const isLangDirty = state.settingsLangDraft !== state.language;
  const isProfileDirty = isSettingsProfileDirty();
  return `<section class="settings-page" aria-labelledby="settings-heading">
    <div class="settings-mobile-nav">
      <button type="button" class="settings-back-nav" data-action="settings-back">
        ${icon('arrowLeft')}<span>${t('settingsBack')}</span>
      </button>
      <span class="pill">${t('settingsPreferences')}</span>
    </div>

    <header class="settings-page-head">
      <h1 id="settings-heading">${t('settingsPreferences')}</h1>
    </header>

    <section class="settings-section" aria-labelledby="settings-profile-heading">
      <h2 id="settings-profile-heading" class="settings-section-title">${t('settingsProfileTitle')}</h2>
      <form id="settings-profile-form" class="surface-card settings-group-card" novalidate>
        <div class="settings-form-row">
          <label class="settings-row-label" for="settings-email-input">${t('settingsEmail')}</label>
          <div class="settings-row-control">
            <div class="settings-readonly-wrap">
              <input id="settings-email-input" type="email" value="${esc(t('sampleEmail'))}" readonly disabled>
              <span class="settings-lock-icon" aria-hidden="true">${icon('lock')}</span>
            </div>
          </div>
        </div>

        <div class="settings-form-row">
          <label class="settings-row-label" for="settings-username-input">${t('settingsUsername')}</label>
          <div class="settings-row-control">
            <input id="settings-username-input" name="username" type="text" maxlength="40" value="${esc(state.settingsUsernameDraft)}" placeholder="${t('settingsUsernamePlaceholder')}" autocomplete="username">
          </div>
        </div>

        <div class="settings-card-footer">
          <button id="settings-profile-save" type="submit" class="btn primary settings-save-btn" ${isProfileDirty ? '' : 'disabled'}>${t('settingsSave')}</button>
        </div>
      </form>
    </section>

    <section class="settings-section" aria-labelledby="settings-lang-heading">
      <h2 id="settings-lang-heading" class="settings-section-title">${t('settingsLangTitle')}</h2>
      <div class="surface-card settings-group-card">
        <div class="settings-form-row">
          <label class="settings-row-label" for="settings-lang-select">${t('settingsLangLabel')}</label>
          <div class="settings-row-control">
            <select id="settings-lang-select" class="settings-select">
              ${LANGUAGE_OPTIONS.map(opt => `<option value="${opt.id}" ${state.settingsLangDraft === opt.id ? 'selected' : ''}>${esc(opt.label)} (${esc(opt.code)})</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="settings-card-footer">
          <button id="settings-lang-save" type="button" class="btn primary settings-save-btn" data-action="settings-save-prompt" ${isLangDirty ? '' : 'disabled'}>${t('settingsSave')}</button>
        </div>
      </div>
    </section>
  </section>`;
}

function openSettingsConfirmDialog() {
  if (state.settingsLangDraft === state.language) return;
  const body = `<div class="dialog-scroll" style="padding:18px;display:grid;gap:14px">
    <div class="settings-confirm-diff">
      <span class="pill">${esc(languageOptionLabel(state.language))}</span>
      <span class="settings-confirm-arrow" aria-hidden="true">${icon('arrow')}</span>
      <span class="pill cyan">${esc(languageOptionLabel(state.settingsLangDraft))}</span>
    </div>
    <p class="muted" style="font-size:14px;line-height:1.6">${t('settingsConfirmText')}</p>
    <div id="settings-storage-error" class="form-alert" hidden>${icon('alert')}<span>${t('settingsStorageError')}</span></div>
  </div>`;
  const footer = `
    <button type="button" class="btn ghost" data-action="close">${t('cancel')}</button>
    <button type="button" class="btn primary" data-action="settings-confirm-save">${t('settingsConfirmBtn')}</button>`;
  openDialog(t('settingsConfirmTitle'), body, footer);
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

      <!-- AI Daily Tactical Brief (Click-to-Generate + SSE Streaming + Cache) -->
      ${renderHomeBriefCard(fc)}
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
/* ==========================================================================
   WORKSPACE 4: GEAR BENCH (#gear) · 4 Sections (Setups + Rods + Reels + Lures)
   ========================================================================== */
function gearStatLine(stat) {
  const count = stat?.count || 0;
  const topLabel = stat?.topSpecies ? speciesName(stat.topSpecies) : '';
  return `<div class="gear-tile-stats">
    <span class="gear-stat-count"><strong>${count}</strong> ${t('gearCatchUnit')}</span>
    ${topLabel ? `<span class="gear-stat-top">${t('gearTopPrefix')} ${esc(topLabel)}</span>` : ''}
  </div>`;
}

function renderSetupSlotTile(category, itemObj) {
  if (!itemObj) {
    return `<div class="setup-slot-tile is-empty">
      <span class="setup-slot-head">
        <span class="gear-cat-badge cat-${category}">${icon(category)}</span>
        <span class="setup-slot-cat">${t(category)}</span>
      </span>
      <span class="setup-slot-empty-label">${t('gearUnsetLure')}</span>
    </div>`;
  }
  return `<div class="setup-slot-tile">
    <span class="setup-slot-head">
      <span class="gear-cat-badge cat-${category}">${icon(category)}</span>
      <span class="setup-slot-cat">${t(category)}</span>
    </span>
    <strong class="setup-slot-model">${esc(itemObj.name)}</strong>
    ${itemObj.brand ? `<small class="setup-slot-brand">${esc(itemObj.brand)}</small>` : ''}
  </div>`;
}

function renderGearCategorySection(category, statsByItem) {
  const items = visibleGearItems(category);
  return `<section class="gear-section" aria-labelledby="gear-cat-${category}">
    <div class="gear-section-head">
      <div class="row" style="gap:9px">
        <span class="gear-cat-badge cat-${category}">${icon(category)}</span>
        <h2 id="gear-cat-${category}">${t(category)}</h2>
        <span class="gear-count-pill">${items.length}</span>
      </div>
      <button type="button" class="btn ghost gear-add-mini" data-action="new-gear-item" data-category="${category}">
        ${icon('plus')}<span>${t('gearAddItem')}</span>
      </button>
    </div>

    ${items.length
      ? `<div class="gear-items-grid">
          ${items.map(item => {
            const st = statsByItem.get(item.id);
            return `<button type="button" class="gear-item-tile" data-action="edit-gear-item" data-id="${item.id}">
              <span class="gear-tile-top">
                <span class="gear-cat-badge cat-${category}">${icon(category)}</span>
                <span class="gear-tile-spec">${esc(formatGearItemSpec(item))}</span>
                <span class="gear-tile-chev" aria-hidden="true">${icon('right')}</span>
              </span>
              <span class="gear-tile-body">
                <strong class="gear-tile-model">${esc(item.name)}</strong>
                <small class="gear-tile-brand">${esc(item.brand || '—')}</small>
              </span>
              ${gearStatLine(st)}
            </button>`;
          }).join('')}
        </div>`
      : `<button type="button" class="gear-empty-tile" data-action="new-gear-item" data-category="${category}">
          ${icon('plus')}<span>${t(category === 'rod' ? 'gearAddRod' : category === 'reel' ? 'gearAddReel' : 'gearAddLure')}</span>
        </button>`}
  </section>`;
}

function gearPage() {
  const setups = visibleGears();
  const stats = computeGearStats();
  const canBuildSetup = visibleGearItems('rod').length > 0 && visibleGearItems('reel').length > 0;

  return `<div class="workspace-header">
      <div class="row" style="gap:10px">
        <h1>${t('gearTitle')}</h1>
        <span class="pill">${icon('lock')}${t('private')}</span>
      </div>
      <button type="button" class="btn primary" data-action="new-gear-setup">${icon('plus')}<span>${t('gearNewSetup')}</span></button>
    </div>

    <div class="gear-workspace-stack">
      <!-- Section 1: Composed Gear Setups (min Rod + Reel, optional Lure) -->
      <section class="gear-section" aria-labelledby="gear-setups-heading">
        <div class="gear-section-head">
          <div class="row" style="gap:9px">
            <h2 id="gear-setups-heading">${t('gearSetupsTitle')}</h2>
            <span class="gear-count-pill">${setups.length}</span>
          </div>
        </div>

        ${setups.length
          ? `<div class="gear-setups-grid">
              ${setups.map(s => {
                const st = stats.setups.get(s.id);
                const count = st?.count || 0;
                const topLabel = st?.topSpecies ? speciesName(st.topSpecies) : '';
                return `<article class="gear-setup-card surface-card ${s.isPrimary ? 'is-primary' : ''}">
                  <div class="gear-setup-head">
                    <div class="gear-setup-title-wrap">
                      <h3>${esc(loc(s.name))}</h3>
                      ${s.isPrimary ? `<span class="pill">${t('gearPrimaryTag')}</span>` : ''}
                    </div>
                    <button type="button" class="gear-setup-edit-btn" data-action="edit-gear-setup" data-id="${s.id}" aria-label="${t('gearEditSetup')}">
                      <span>${t('edit')}</span>${icon('right')}
                    </button>
                  </div>

                  <div class="setup-slots-grid">
                    ${renderSetupSlotTile('rod', s.rodObj)}
                    ${renderSetupSlotTile('reel', s.reelObj)}
                    ${renderSetupSlotTile('lure', s.lureObj)}
                  </div>

                  <div class="gear-setup-foot">
                    <div class="gear-setup-stat-inline">
                      <span class="gear-stat-count"><strong>${count}</strong> ${t('gearCatchUnit')}</span>
                      ${topLabel ? `<span class="gear-stat-dot" aria-hidden="true">·</span><span class="gear-stat-top">${t('gearTopPrefix')} ${esc(topLabel)}</span>` : ''}
                    </div>
                    <button type="button" class="text-link gear-ai-link" data-action="discuss-gear" data-id="${s.id}">
                      ${icon('ai')}<span>${t('useGear')}</span>
                    </button>
                  </div>
                </article>`;
              }).join('')}
            </div>`
          : `<button type="button" class="gear-empty-tile" data-action="new-gear-setup">
              ${icon('plus')}<span>${canBuildSetup ? t('gearNewSetup') : t('gearSetupNeedMin')}</span>
            </button>`}
      </section>

      <!-- Sections 2, 3, 4: Independent Rod / Reel / Lure Inventory -->
      ${renderGearCategorySection('rod', stats.items)}
      ${renderGearCategorySection('reel', stats.items)}
      ${renderGearCategorySection('lure', stats.items)}
    </div>`;
}

/* ==========================================================================
   WORKSPACE 5: AI STRATEGY STUDIO (#ai) + DASHBOARD BRIEF ENGINE
   ========================================================================== */
function aiEffectiveProfile() {
  if (state.empty) return 'none';
  return state.aiProfileMode || 'both';
}

function aiHasLogs() {
  const mode = aiEffectiveProfile();
  return (mode === 'both' || mode === 'logs') && visibleCatches().length > 0;
}

function aiHasGear() {
  const mode = aiEffectiveProfile();
  return (mode === 'both' || mode === 'gear') && visibleGears().length > 0;
}

function briefCacheKey() {
  return `${state.water}:${state.dayIndex}:${state.language}:${aiEffectiveProfile()}`;
}

function activeHomeBrief() {
  const key = briefCacheKey();
  if (state.briefStream && state.briefStream.key === key) {
    return { mode: 'streaming', data: state.briefStream };
  }
  if (state.briefCache[key]) {
    return { mode: 'ready', data: state.briefCache[key] };
  }
  return { mode: 'idle', data: null };
}

function computeBriefStructured(fc) {
  const isZh = state.language === 'zh';
  const hasLogs = aiHasLogs();
  const list = visibleCatches();
  const waterObj = WATERS[state.water] || WATERS[0];

  // Demo heuristic for 4-tier rating (final scoring criteria & prompt to be refined in backend)
  let tier = 'high';
  let bars = 3;
  if (fc.rain <= 15 && fc.wind <= 2.2) {
    tier = 'peak';
    bars = 4;
  } else if (fc.rain <= 30 && fc.wind <= 2.8) {
    tier = 'high';
    bars = 3;
  } else if (fc.rain <= 50 && fc.wind <= 3.8) {
    tier = 'medium';
    bars = 2;
  } else {
    tier = 'low';
    bars = 1;
  }

  const tierLabel = t(
    tier === 'peak' ? 'tierPeak'
      : tier === 'high' ? 'tierHigh'
      : tier === 'medium' ? 'tierMedium'
      : 'tierLow'
  );

  const rainNote = fc.rain <= 20
    ? (isZh ? '不太會下' : 'Dry & clear')
    : fc.rain <= 45
    ? (isZh ? '偶有短暫雨' : 'Brief showers')
    : (isZh ? '降雨偏高' : 'Rain likely');

  const windNote = fc.wind <= 2.2
    ? (isZh ? `${fc.dirZh} · 風順` : `${fc.dirEn} · Smooth`)
    : fc.wind <= 3.6
    ? (isZh ? `${fc.dirZh} · 微阻` : `${fc.dirEn} · Breezy`)
    : (isZh ? `${fc.dirZh} · 偏強` : `${fc.dirEn} · Gusty`);

  const morningRain = fc.hourlyR?.[0] ?? fc.rain;
  const eveningRain = fc.hourlyR?.[5] ?? fc.rain;
  const preferEvening = morningRain > eveningRain + 10;
  const bestWindow = preferEvening ? '15:30–17:40' : '06:00–08:30';
  const windowSub = preferEvening
    ? (isZh ? '雨勢趨緩窗口' : 'Clearing window')
    : (isZh ? '次佳 16:00–17:40' : 'Alt 16:00–17:40');

  const catchBadge = hasLogs
    ? (isZh ? `參考 ${list.length} 筆魚獲` : `${list.length} catches`)
    : (isZh ? '僅依氣象推論' : 'Forecast only');

  return {
    tier,
    bars,
    tierLabel,
    coords: waterObj.coords,
    catchBadge,
    rainValue: `${fc.rain}%`,
    rainNote,
    windValue: `${fc.wind} m/s`,
    windNote,
    bestWindow,
    windowSub,
  };
}

function renderBriefStructuredBlocks(m) {
  const barsHtml = [1, 2, 3, 4]
    .map(n => `<i class="${n <= m.bars ? 'lit' : ''}"></i>`)
    .join('');

  return `<div class="brief-hero-strip">
      <div class="brief-spot-block">
        <span class="brief-spot-icon">${icon('pin')}</span>
        <div class="brief-spot-copy">
          <div class="brief-spot-label-row">
            <span class="brief-spot-label">${t('briefSpotLabel')}</span>
            <span class="brief-spot-tag">${esc(m.catchBadge)}</span>
          </div>
          <strong class="brief-spot-coords">${esc(m.coords)}</strong>
          <span class="brief-spot-sub">${t('briefSpotPendingName')}</span>
        </div>
      </div>
      <div class="brief-tier-badge" data-tier="${m.tier}" aria-label="${t('briefTierPrefix')} ${esc(m.tierLabel)}">
        <span class="brief-tier-bars" aria-hidden="true">${barsHtml}</span>
        <span class="brief-tier-text">
          <small>${t('briefTierPrefix')}</small>
          <strong>${esc(m.tierLabel)}</strong>
        </span>
      </div>
    </div>

    <div class="brief-metrics-grid">
      <div class="brief-kpi-tile">
        <span class="brief-kpi-label">${icon('drop')}${t('briefRainLabel')}</span>
        <strong class="brief-kpi-value">${esc(m.rainValue)}</strong>
        <span class="brief-kpi-sub">${esc(m.rainNote)}</span>
      </div>
      <div class="brief-kpi-tile">
        <span class="brief-kpi-label">${icon('wind')}${t('briefWindLabel')}</span>
        <strong class="brief-kpi-value">${esc(m.windValue)}</strong>
        <span class="brief-kpi-sub">${esc(m.windNote)}</span>
      </div>
      <div class="brief-kpi-tile is-window">
        <div>
          <span class="brief-kpi-label">${icon('clock')}${t('briefWindowLabel')}</span>
          <strong class="brief-kpi-value">${esc(m.bestWindow)}</strong>
        </div>
        <span class="brief-kpi-sub">${esc(m.windowSub)}</span>
      </div>
    </div>`;
}

function buildBriefSpeciesAdvice(fc, structured) {
  const isZh = state.language === 'zh';
  const hasLogs = aiHasLogs();
  const isDrop = fc.pressure <= 1010;
  const list = visibleCatches();

  if (structured.tier === 'low') {
    return [
      {
        species: speciesName('largemouth_bass'),
        tag: isZh ? (hasLogs ? '個人紀錄 · 保守作釣' : '氣象適配 · 保守作釣') : 'Cautious plan',
        advice: isZh
          ? `降雨偏高且風勢較強（${fc.pressure} hPa），黑鱸多退守背風深坎與橋墩下方；若要短時間試拋請改用偏重德州釣組貼底慢拖，遇雷雨請直接撤離。`
          : `Heavy rain and gusts (${fc.pressure} hPa) push bass to wind-sheltered drops—use a heavier Texas rig slowly along cover and leave immediately if lightning approaches.`,
      },
      {
        species: speciesName('nile_tilapia'),
        tag: isZh ? '近岸避風備案' : 'Sheltered backup',
        advice: isZh
          ? `若開闊面風浪過大，可改找背風涵洞或緩流淺灣以手竿輕鉛作釣吳郭魚（台灣鯛），避開直接迎風拋投。`
          : `If open water is too rough, target tilapia in wind-sheltered pockets or slack backwaters with a short pole rig.`,
      },
    ];
  }

  // Pick up to 2 distinct species prioritizing the user's logged catches near this coordinate
  const loggedSpecies = hasLogs
    ? [...new Set(list.map(c => c.species).filter(Boolean))].slice(0, 2)
    : [];
  const primaryId = loggedSpecies[0] || 'largemouth_bass';
  const secondaryId = loggedSpecies[1] || (primaryId === 'striped_snakehead' ? 'nile_tilapia' : 'striped_snakehead');

  const adviceBySpecies = {
    largemouth_bass: {
      tagZh: hasLogs ? '個人紀錄 · 路亞主攻' : '氣象適配 · 路亞主攻',
      tagEn: hasLogs ? 'Your logs · Lure' : 'Forecast fit · Lure',
      zh: `優先於 ${structured.bestWindow} 用 3.5″ 軟蟲慢拖木棧陰影與結構邊緣，停頓 2 秒誘咬；${isDrop ? '氣壓下滑期魚群上浮意願高，可切換米諾快抽搜中上層。' : '若水面出現追餌再改換米諾加快節奏。'}`,
      en: `Target shaded dock pilings during ${structured.bestWindow} with a 3.5″ soft plastic and 2s pauses; ${isDrop ? 'falling pressure favors faster jerkbait retrieves higher in the column.' : 'switch to a jerkbait if baitfish bust the surface.'}`,
    },
    striped_snakehead: {
      tagZh: hasLogs ? '個人紀錄 · 草岸結構' : '氣象適配 · 草岸結構',
      tagEn: hasLogs ? 'Your logs · Grass edge' : 'Forecast fit · Cover',
      zh: `微風適合搜索倒木與水草交界淺場，先以雷蛙或水面系沿草緣慢拖停頓製造水花；若只追不咬再改用無鉛軟蟲沉降補槍。`,
      en: `Work frog or topwater baits slowly along grass edges and fallen timber; follow up missed strikes with a weightless soft plastic.`,
    },
    nile_tilapia: {
      tagZh: hasLogs ? '個人紀錄 · 淺灘回溫' : '氣象適配 · 淺灘回溫',
      tagEn: hasLogs ? 'Your logs · Shallow flats' : 'Forecast fit · Flats',
      zh: `上午 08:00 後淺灘曬暖咬口最穩，優先選背風泥底或草邊以手竿細子線輕鉛飄落，保持餌料自然下沉節奏。`,
      en: `Focus on sun-warmed shallow flats after 08:00 using light leader and slow-falling pole presentations along wind-sheltered banks.`,
    },
    culter: {
      tagZh: hasLogs ? '個人紀錄 · 晨昏追餌' : '氣象適配 · 晨昏追餌',
      tagEn: hasLogs ? 'Your logs · Dawn/dusk' : 'Forecast fit · Dawn/dusk',
      zh: `於 ${structured.bestWindow} 鎖定岩壁外側與迎風入水口，使用輕量亮片或細長米諾中上層快收抽停誘發追咬。`,
      en: `Cast slim minnows or light spoons along rocky ledges and inflows during ${structured.bestWindow} with brisk twitch-pause retrieves.`,
    },
  };

  return [primaryId, secondaryId].slice(0, 2).map(spId => {
    const tpl = adviceBySpecies[spId] || adviceBySpecies.largemouth_bass;
    return {
      species: speciesName(spId),
      tag: isZh ? tpl.tagZh : tpl.tagEn,
      advice: isZh ? tpl.zh : tpl.en,
    };
  });
}

function renderBriefAdviceCarousel(items, activeIdx = 0, { streaming = false, streamText = '' } = {}) {
  const capped = (items || []).slice(0, 2);
  const count = capped.length;
  const idx = count ? ((activeIdx % count) + count) % count : 0;

  if (streaming) {
    const first = capped[0];
    return `<div class="brief-advice-box" id="home-brief-advice">
      <div class="brief-advice-head">
        <span class="brief-advice-title">${t('briefAdviceSectionLabel')}</span>
      </div>
      ${first ? `<div class="brief-species-row">
        <span class="brief-species-badge">${t('briefRecSpeciesLabel')}</span>
        <strong class="brief-species-name">${esc(first.species)}</strong>
        <span class="brief-species-meta">${esc(first.tag)}</span>
      </div>` : ''}
      <p class="brief-stream-body" id="home-brief-text">${esc(streamText)}<span class="stream-cursor" aria-hidden="true"></span></p>
    </div>`;
  }

  return `<div class="brief-advice-box" id="home-brief-advice">
    <div class="brief-advice-head">
      <span class="brief-advice-title">${t('briefAdviceSectionLabel')}</span>
      ${count > 1 ? `<div class="brief-advice-nav">
        <button type="button" class="brief-advice-arrow" data-action="brief-advice-prev" aria-label="Previous species">${icon('left')}</button>
        <div class="brief-advice-dots" role="tablist" aria-label="Recommended species">
          ${capped.map((item, i) => `<button type="button" class="brief-advice-dot ${i === idx ? 'active' : ''}" data-action="brief-advice-dot" data-index="${i}" role="tab" aria-selected="${i === idx}" aria-label="${esc(item.species)}"></button>`).join('')}
        </div>
        <button type="button" class="brief-advice-arrow" data-action="brief-advice-next" aria-label="Next species">${icon('right')}</button>
      </div>` : ''}
    </div>
    <div class="brief-advice-viewport" id="home-brief-advice-viewport">
      <div class="brief-advice-track" id="home-brief-advice-track" style="transform:translateX(-${idx * 100}%)">
        ${capped.map(item => `<div class="brief-advice-slide">
          <div class="brief-species-row">
            <span class="brief-species-badge">${t('briefRecSpeciesLabel')}</span>
            <strong class="brief-species-name">${esc(item.species)}</strong>
            <span class="brief-species-meta">${esc(item.tag)}</span>
          </div>
          <p class="brief-stream-body">${esc(item.advice)}</p>
        </div>`).join('')}
      </div>
    </div>
  </div>`;
}

function setBriefAdviceIndex(nextIdx) {
  const brief = activeHomeBrief();
  if (brief.mode !== 'ready') return;
  const count = (brief.data?.speciesAdvice || []).length;
  if (count <= 1) return;
  const resolved = ((nextIdx % count) + count) % count;
  state.briefAdviceIndex = resolved;

  const track = document.getElementById('home-brief-advice-track');
  if (track) {
    track.style.transform = `translateX(-${resolved * 100}%)`;
  }
  const dots = document.querySelectorAll('#home-brief-advice .brief-advice-dot');
  dots.forEach((dot, i) => {
    const active = i === resolved;
    dot.classList.toggle('active', active);
    dot.setAttribute('aria-selected', String(active));
  });
}

function renderHomeBriefCard(fc) {
  const brief = activeHomeBrief();
  const isZh = state.language === 'zh';
  const waterObj = WATERS[state.water] || WATERS[0];

  if (brief.mode === 'streaming') {
    const s = brief.data;
    return `<article class="brief-card surface-card" id="home-brief-card">
      <div class="brief-head-row">
        <span class="pill">${icon('ai')}${t('briefTag')}</span>
        <button type="button" class="text-link" data-action="basis">${t('basis')}</button>
      </div>
      <div class="brief-trace-strip" id="home-brief-traces">
        ${s.steps.map(st => `<span class="pill"><span class="trace-dot ${st.status}"></span>${esc(st.label)}</span>`).join('')}
      </div>
      <div id="home-brief-structured">${s.structured ? renderBriefStructuredBlocks(s.structured) : ''}</div>
      <div id="home-brief-advice-slot">${renderBriefAdviceCarousel(s.speciesAdvice || [], 0, { streaming: true, streamText: s.text })}</div>
      <div class="brief-actions">
        <button type="button" class="btn" data-action="stop-brief">${icon('stop')}<span>${t('stopGen')}</span></button>
      </div>
      ${crystalWatermark()}
    </article>`;
  }

  if (brief.mode === 'ready') {
    const d = brief.data;
    const adviceItems = d.speciesAdvice || [{ species: speciesName('largemouth_bass'), tag: '', advice: d.text }];
    return `<article class="brief-card surface-card" id="home-brief-card">
      <div class="brief-head-row">
        <div class="row" style="gap:6px">
          <span class="pill">${icon('ai')}${t('briefTag')}</span>
          ${d.cached ? `<span class="brief-cached-pill">${icon('check')}${t('cachedLabel')}</span>` : ''}
        </div>
        <button type="button" class="text-link" data-action="basis">${t('basis')}</button>
      </div>
      ${renderBriefStructuredBlocks(d.structured)}
      ${renderBriefAdviceCarousel(adviceItems, state.briefAdviceIndex)}
      <div class="brief-meta-row">
        <span class="muted" style="font-size:11px">${fc.date} · ${isZh ? `已查證 ${d.steps.length} 項` : `${d.steps.length} sources`}</span>
        <div class="brief-actions">
          <button type="button" class="btn" data-action="regenerate-brief">${icon('reset')}<span>${t('regenerateBrief')}</span></button>
          <button type="button" class="btn soft-green" data-action="discuss-advice"><span>${t('discuss')}</span>${icon('arrow')}</button>
        </div>
      </div>
      ${crystalWatermark()}
    </article>`;
  }

  return `<article class="brief-card surface-card" id="home-brief-card">
    <div class="brief-head-row">
      <span class="pill">${icon('ai')}${t('briefTag')}</span>
      <button type="button" class="text-link" data-action="basis">${t('basis')}</button>
    </div>
    <div class="brief-spot-copy">
      <h2 style="font-size:17px">${t('briefIdleTitle')}</h2>
      <p class="brief-idle-copy">${t('briefIdleText')}</p>
    </div>
    <div class="brief-idle-preview" aria-hidden="true">
      <div class="brief-idle-slot"><small>${icon('drop')}${t('briefRainLabel')}</small><span>— %</span></div>
      <div class="brief-idle-slot"><small>${icon('wind')}${t('briefWindLabel')}</small><span>— m/s</span></div>
      <div class="brief-idle-slot is-window"><small>${icon('clock')}${t('briefWindowLabel')}</small><span>— : —</span></div>
    </div>
    <div class="brief-meta-row">
      <span class="brief-idle-coord">${icon('pin')}<span>${esc(waterObj.coords)} · ${fc.date}</span></span>
    </div>
    <div class="brief-actions">
      <button type="button" class="btn primary" data-action="generate-brief">${icon('ai')}<span>${t('generateBrief')}</span></button>
      <button type="button" class="btn soft-green" data-action="discuss-advice"><span>${t('discuss')}</span>${icon('arrow')}</button>
    </div>
    ${crystalWatermark()}
  </article>`;
}

function stopDailyBriefStream() {
  if (!state.briefStream) return;
  state.briefStream.timers.forEach(clearTimeout);
  state.briefStream = null;
  render();
}

function startDailyBriefStream(forceRefresh = false) {
  const key = briefCacheKey();
  if (!forceRefresh && state.briefCache[key]) {
    state.briefCache[key].cached = true;
    state.briefAdviceIndex = 0;
    render();
    return;
  }
  if (state.briefStream) {
    state.briefStream.timers.forEach(clearTimeout);
  }
  state.briefAdviceIndex = 0;
  const fc = activeForecast();
  const isZh = state.language === 'zh';
  const hasLogs = aiHasLogs();
  const list = visibleCatches();
  const waterLabel = waterShort(state.water);
  const refIds = hasLogs ? list.slice(0, 2).map(c => c.id) : [];
  const structured = computeBriefStructured(fc);
  const speciesAdvice = buildBriefSpeciesAdvice(fc, structured);
  const finalText = speciesAdvice[0]?.advice || '';

  const stepsPlan = [
    {
      running: isZh ? `查詢 ${fc.date} 天氣預報…` : `Checking forecast (${fc.date})…`,
      done: isZh ? `已查天氣 · 降雨 ${fc.rain}% · ${fc.dirZh} ${fc.wind} m/s` : `Weather · Rain ${fc.rain}% · ${fc.wind} m/s`,
      status: 'ok',
    },
    {
      running: isZh ? `檢索座標附近個人魚獲…` : `Searching nearby catches…`,
      done: hasLogs
        ? (isZh ? `座標周邊找到 ${list.length} 筆個人魚獲` : `Found ${list.length} nearby catches`)
        : (isZh ? '周邊尚無個人魚獲紀錄' : 'No nearby catches yet'),
      status: hasLogs ? 'ok' : 'empty',
      refIds,
    },
  ];

  state.quotaUsed = Math.min(state.quotaLimit, state.quotaUsed + 1);
  const streamObj = {
    key,
    steps: [{ label: stepsPlan[0].running, status: 'running', refIds: [] }],
    structured: null,
    speciesAdvice: null,
    text: '',
    timers: [],
  };
  state.briefStream = streamObj;
  render();

  const t1 = setTimeout(() => {
    if (state.briefStream !== streamObj) return;
    streamObj.steps[0] = { label: stepsPlan[0].done, status: stepsPlan[0].status, refIds: [] };
    streamObj.steps.push({ label: stepsPlan[1].running, status: 'running', refIds: [] });
    updateBriefDom(streamObj);
  }, 420);

  const t2 = setTimeout(() => {
    if (state.briefStream !== streamObj) return;
    streamObj.steps[1] = {
      label: stepsPlan[1].done,
      status: stepsPlan[1].status,
      refIds: stepsPlan[1].refIds,
    };
    streamObj.structured = structured;
    streamObj.speciesAdvice = speciesAdvice;
    updateBriefDom(streamObj);

    const chars = Array.from(finalText);
    let idx = 0;
    const tick = () => {
      if (state.briefStream !== streamObj) return;
      idx = Math.min(chars.length, idx + 4);
      streamObj.text = chars.slice(0, idx).join('');
      updateBriefDom(streamObj);
      if (idx < chars.length) {
        streamObj.timers.push(setTimeout(tick, 22));
      } else {
        state.briefCache[key] = {
          text: finalText,
          structured,
          speciesAdvice,
          steps: streamObj.steps.map(x => ({ ...x })),
          cached: false,
          date: fc.date,
          water: waterLabel,
        };
        state.briefStream = null;
        render();
      }
    };
    streamObj.timers.push(setTimeout(tick, 140));
  }, 860);

  streamObj.timers.push(t1, t2);
}

function updateBriefDom(streamObj) {
  const tracesEl = document.getElementById('home-brief-traces');
  const structuredEl = document.getElementById('home-brief-structured');
  const adviceSlotEl = document.getElementById('home-brief-advice-slot');
  if (tracesEl) {
    tracesEl.innerHTML = streamObj.steps
      .map(st => `<span class="pill"><span class="trace-dot ${st.status}"></span>${esc(st.label)}</span>`)
      .join('');
  }
  if (structuredEl && streamObj.structured && !structuredEl.childElementCount) {
    structuredEl.innerHTML = renderBriefStructuredBlocks(streamObj.structured);
  }
  if (adviceSlotEl && streamObj.speciesAdvice && !adviceSlotEl.querySelector('.brief-species-row')) {
    adviceSlotEl.innerHTML = renderBriefAdviceCarousel(streamObj.speciesAdvice, 0, {
      streaming: true,
      streamText: streamObj.text,
    });
  }
  const textEl = document.getElementById('home-brief-text');
  if (textEl) {
    textEl.innerHTML = `${esc(streamObj.text)}<span class="stream-cursor" aria-hidden="true"></span>`;
  }
}

function aiPage() {
  const fc = activeForecast();
  const mode = aiEffectiveProfile();
  const remaining = Math.max(0, state.quotaLimit - state.quotaUsed);
  const isStreaming = Boolean(state.chatStreaming);

  return `<div class="workspace-header">
      <div class="row">
        <h1>${t('aiTitle')}</h1>
        <span class="pill">${icon('lock')}${t('private')}</span>
      </div>
      <div class="ai-head-controls">
        <span class="pill">${icon('ai')}${t('quotaLeft')} ${remaining} / ${state.quotaLimit}</span>
        ${state.messages.length ? `<button type="button" class="btn" data-action="clear-chat" ${isStreaming ? 'disabled' : ''}>${icon('trash')}<span>${t('clearChat')}</span></button>` : ''}
      </div>
    </div>

    <div class="ai-studio-single">
      <section class="chat-card ai-chat-card surface-card ${state.attachDeckOpen ? 'deck-open' : ''}" id="ai-chat-card">
        <div class="ai-profile-bar">
          <span class="ai-profile-label">${icon('ai')}${t('profileModeLabel')} · ${esc(waterShort(state.water))} ${fc.date}</span>
          <div class="ai-profile-tabs" role="tablist" aria-label="${t('profileModeLabel')}">
            ${[
              ['both', 'profileBoth'],
              ['logs', 'profileLogs'],
              ['gear', 'profileGear'],
              ['none', 'profileNone'],
            ].map(([id, key]) => `<button type="button" class="ai-profile-tab ${mode === id ? 'active' : ''}" data-action="set-ai-profile" data-id="${id}" ${isStreaming ? 'disabled' : ''}>${t(key)}</button>`).join('')}
          </div>
        </div>

        <div class="chat-stage ${state.attachDeckOpen ? 'deck-open' : ''}" id="chat-stage">
          <div class="messages" id="messages" aria-live="polite">
            ${state.messages.length ? '' : `<div class="bubble agent">
              <strong style="display:block;font-size:16px;margin-bottom:4px">${t('hello')}</strong>
              <span class="muted">${t('helloText')}</span>
            </div>`}
            ${state.messages.map((m, idx) => renderChatBubble(m, idx)).join('')}
          </div>
          ${state.attachDeckOpen ? renderAttachDeckPanel(false) : ''}
        </div>

        <div class="prompt-strip" aria-label="Quick Prompts">
          ${['uc1', 'uc3', 'uc6'].map(k => `<button type="button" class="prompt-chip" data-action="prompt" data-id="${k}" ${isStreaming ? 'disabled' : ''}>${t(k)}</button>`).join('')}
        </div>

        <div id="composer-attachments-slot">${state.attachments.length ? renderComposerAttachments() : ''}</div>

        <form class="composer" id="chat-form">
          <button type="button" id="attach-trigger-btn" class="btn icon-only attach-trigger-btn ${state.attachDeckOpen ? 'open' : ''}" data-action="toggle-attach-deck" aria-label="${t('attachBtn')}" aria-expanded="${state.attachDeckOpen}" ${isStreaming ? 'disabled' : ''}>
            ${icon('plus')}
            ${state.attachments.length ? `<span class="attach-count-badge">${state.attachments.length}</span>` : ''}
          </button>
          <textarea id="chat-input" name="message" rows="1" maxlength="1000" placeholder="${t('chatPlaceholder')}" aria-label="${t('chatPlaceholder')}" ${isStreaming ? 'disabled' : ''}></textarea>
          ${isStreaming
            ? `<button type="button" class="btn" data-action="stop-chat" aria-label="${t('stopGen')}">${icon('stop')}<span>${t('stopGen')}</span></button>`
            : `<button type="submit" class="btn primary icon-only" aria-label="${t('send')}">${icon('send')}</button>`}
        </form>
      </section>
    </div>`;
}

/* ==========================================================================
   RICH AI CHAT BLOCKS: Weather Strip + Species/Lure Cards + Conversational Prose
   ========================================================================== */
function parseKeyValueTag(inner) {
  const out = {};
  inner.split('|').slice(1).forEach(part => {
    const eq = part.indexOf('=');
    if (eq > 0) {
      out[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
    }
  });
  return out;
}

function cleanChatLine(line) {
  return line
    .replace(/^#{1,4}\s+/, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .trim();
}

function parseRichChatBlocks(rawText, streaming = false) {
  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let proseBuf = [];
  let recBuf = [];

  const flushProse = () => {
    const text = proseBuf.join('\n').trim();
    if (text) blocks.push({ type: 'prose', text });
    proseBuf = [];
  };
  const flushRecs = () => {
    if (recBuf.length) blocks.push({ type: 'recs', items: recBuf.slice(0, 2) });
    recBuf = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    const isLast = idx === lines.length - 1;
    // Hide partial unfinished structured tags while streaming
    if (streaming && isLast && /^\[(WEATHER|REC)(\||$)/i.test(line) && !line.endsWith(']')) {
      return;
    }
    if (/^\[WEATHER\|.*\]$/i.test(line)) {
      flushProse();
      flushRecs();
      const kv = parseKeyValueTag(line.slice(1, -1));
      blocks.push({
        type: 'weather',
        temp: kv.temp || '—',
        tempNote: kv.tempNote || '',
        rain: kv.rain || '—',
        rainNote: kv.rainNote || '',
        wind: kv.wind || '—',
        windNote: kv.windNote || '',
      });
      return;
    }
    if (/^\[REC\|.*\]$/i.test(line)) {
      flushProse();
      const kv = parseKeyValueTag(line.slice(1, -1));
      const lures = (kv.lures || '')
        .split(/[,，、]/)
        .map(s => s.trim())
        .filter(Boolean);
      if (kv.species) {
        recBuf.push({
          species: kv.species,
          window: kv.window || '',
          lures,
          tip: kv.tip || '',
        });
      }
      return;
    }
    flushRecs();
    if (!line) {
      if (proseBuf.length && proseBuf[proseBuf.length - 1] !== '') proseBuf.push('');
      return;
    }
    proseBuf.push(cleanChatLine(line));
  });

  flushRecs();
  flushProse();
  return blocks;
}

function renderRichAgentBody(rawText, streaming) {
  const blocks = parseRichChatBlocks(rawText, streaming);
  if (!blocks.length) {
    return streaming ? '<p class="chat-prose"><span class="stream-cursor" aria-hidden="true"></span></p>' : '';
  }

  let cursorPlaced = false;
  const htmlParts = blocks.map((blk, i) => {
    const isLast = i === blocks.length - 1;
    if (blk.type === 'weather') {
      return `<div class="chat-weather-strip" role="group" aria-label="${t('chatTempLabel')} / ${t('chatRainLabel')} / ${t('chatWindLabel')}">
        <div class="chat-weather-cell">
          <span class="chat-weather-head">${icon('thermometer')}<span>${t('chatTempLabel')}</span></span>
          <strong class="chat-weather-val">${esc(blk.temp)}</strong>
          ${blk.tempNote ? `<small class="chat-weather-note">${esc(blk.tempNote)}</small>` : ''}
        </div>
        <div class="chat-weather-cell">
          <span class="chat-weather-head">${icon('drop')}<span>${t('chatRainLabel')}</span></span>
          <strong class="chat-weather-val">${esc(blk.rain)}</strong>
          ${blk.rainNote ? `<small class="chat-weather-note">${esc(blk.rainNote)}</small>` : ''}
        </div>
        <div class="chat-weather-cell">
          <span class="chat-weather-head">${icon('wind')}<span>${t('chatWindLabel')}</span></span>
          <strong class="chat-weather-val">${esc(blk.wind)}</strong>
          ${blk.windNote ? `<small class="chat-weather-note">${esc(blk.windNote)}</small>` : ''}
        </div>
      </div>`;
    }

    if (blk.type === 'recs') {
      return `<div class="chat-rec-grid ${blk.items.length === 1 ? 'single' : ''}">
        ${blk.items.map(item => `<article class="chat-rec-card">
          <div class="chat-rec-head">
            <span class="chat-rec-species">${icon('fish')}<strong>${esc(item.species)}</strong></span>
            ${item.window ? `<span class="chat-rec-window">${esc(item.window)}</span>` : ''}
          </div>
          ${item.lures.length ? `<div class="chat-lure-row" aria-label="${t('chatLureLabel')}">
            ${item.lures.map(l => `<span class="chat-lure-chip">${esc(l)}</span>`).join('')}
          </div>` : ''}
          ${item.tip ? `<p class="chat-rec-tip">${esc(item.tip)}</p>` : ''}
        </article>`).join('')}
      </div>`;
    }

    const showCursor = streaming && isLast;
    if (showCursor) cursorPlaced = true;
    return `<p class="chat-prose">${esc(blk.text)}${showCursor ? '<span class="stream-cursor" aria-hidden="true"></span>' : ''}</p>`;
  });

  if (streaming && !cursorPlaced) {
    htmlParts.push('<span class="stream-cursor" aria-hidden="true"></span>');
  }
  return htmlParts.join('');
}

function hasRichChatBlocks(rawText) {
  return /^\[(WEATHER|REC)\|/m.test(String(rawText || ''));
}

function buildSeededChatDemo() {
  const isZh = state.language === 'zh';
  return [
    {
      role: 'user',
      text: isZh ? '今天適合釣魚嗎？' : 'Is today good for fishing?',
      attachments: [],
    },
    {
      role: 'agent',
      steps: [
        {
          label: isZh ? '已查天氣 · 14.9–23.0°C · 降雨 0% · 東南風 4.2–5.0 m/s' : 'Forecast · 14.9–23.0°C · 0% rain · SE 4.2–5.0 m/s',
          status: 'ok',
          refIds: [],
        },
        {
          label: isZh ? '附近找到 3 筆個人魚獲（線鱧 2 筆、曲腰 1 筆）' : 'Found 3 nearby catches (2 snakehead, 1 culter)',
          status: 'ok',
          refIds: ['c1', 'c2'],
        },
      ],
      traceOpen: false,
      streaming: false,
      aborted: false,
      text: isZh
        ? `今天完全沒雨、氣壓也很穩，算滿好出釣的！只是午後東南風有點大，直接迎風拋投會比較吃力，建議趁現在水溫高先找背風淺場打線鱧，等傍晚 6 點風轉小再換曲腰。\n[WEATHER|temp=14.9–23.0°C|tempNote=12–15時最暖|rain=0%|rainNote=氣壓穩定無雨|wind=4.2–5.0 m/s|windNote=東南風 · 18時轉弱]\n[REC|species=線鱧（泰國鱧）|window=現在–16:00|lures=德州釣組,汲頭鉤軟蟲|tip=挑背風又有日照的淺灘與水草邊，用抗風釣組貼底慢拖搜尋。]\n[REC|species=翹嘴鮊（曲腰）|window=17:00–19:00|lures=米諾,亮片,小型軟蟲|tip=傍晚風弱水面平穩，改搜中上層把握黃昏覓食窗口。]\n需要幫你抓這兩組的配重，還是聊聊哪邊背風位比較好站？`
        : `Dry skies and steady barometric pressure make today a solid window! The afternoon SE wind is a bit punchy for open casts, so start in wind-sheltered shallows for snakehead and switch to culter once the breeze eases around 18:00.\n[WEATHER|temp=14.9–23.0°C|tempNote=Warmest 12–15h|rain=0%|rainNote=Steady pressure|wind=4.2–5.0 m/s|windNote=SE · calmer at 18h]\n[REC|species=Striped Snakehead|window=Now–16:00|lures=Texas Rig,Jighead Soft Plastic|tip=Work wind-sheltered sunlit flats and weed edges with a slow bottom drag.]\n[REC|species=Topmouth Culter|window=17:00–19:00|lures=Minnow,Spoon,Small Softbait|tip=As wind drops at dusk, sweep the upper-mid water column along drop-offs.]\nWant help dialing in sinker weights, or picking a sheltered bank spot?`,
    },
  ];
}

function renderChatBubble(m, idx) {
  if (m.role === 'user') {
    const attHtml = m.attachments?.length
      ? `<div class="bubble-attach-row">${m.attachments.map(a => renderAttachmentMiniCard(a, false)).join('')}</div>`
      : '';
    return `<div class="bubble user">
      ${attHtml}
      <p class="bubble-text">${esc(m.text)}</p>
    </div>`;
  }

  const traceHtml = m.steps?.length ? renderTraceDisclosure(m, idx) : '';
  const richClass = hasRichChatBlocks(m.text) ? ' has-rich' : '';
  return `<div class="bubble agent${richClass}" data-msg-index="${idx}">
    ${traceHtml}
    <div class="agent-body" id="agent-text-${idx}">${renderRichAgentBody(m.text, m.streaming)}</div>
    ${m.aborted ? `<span class="bubble-aborted">${t('abortedNote')}</span>` : ''}
  </div>`;
}

function renderTraceDisclosure(m, idx) {
  const expanded = Boolean(m.traceOpen);
  const hasRunning = m.steps.some(s => s.status === 'running');
  const dotClass = hasRunning ? 'running' : (m.steps.some(s => s.status === 'ok') ? 'ok' : 'empty');
  const summaryLabel = hasRunning
    ? t('traceRunning')
    : `${t('traceDonePrefix')} ${m.steps.length} ${t('traceDoneSuffix')}`;

  return `<div class="trace-disclosure" id="agent-trace-${idx}">
    <button type="button" class="trace-toggle-btn" data-action="toggle-trace" data-id="${idx}" aria-expanded="${expanded}">
      <span class="trace-toggle-left">
        <span class="trace-dot ${dotClass}"></span>
        <span>${esc(summaryLabel)}</span>
      </span>
      <span style="display:inline-flex;transform:${expanded ? 'rotate(180deg)' : 'none'};transition:transform 160ms">${icon('chevDown')}</span>
    </button>
    ${expanded ? `<div class="trace-steps-list">
      ${m.steps.map(st => `<div class="trace-step-row">
        <span class="trace-step-main">
          <span class="trace-dot ${st.status}"></span>
          <span>${esc(st.label)}</span>
        </span>
        ${st.refIds?.length ? `<span class="trace-ref-links">${st.refIds.map(cid => {
          const rec = catches.find(c => c.id === cid);
          return rec ? `<button type="button" class="trace-ref-chip" data-action="catch-detail" data-id="${cid}">${esc(speciesName(rec.species))} ${rec.size}cm</button>` : '';
        }).join('')}</span>` : ''}
      </div>`).join('')}
    </div>` : ''}
  </div>`;
}

function deckItemsForTab(tab) {
  if (tab === 'gear') {
    return aiHasGear() ? visibleGears().map(g => ({ kind: 'gear', id: g.id, raw: g })) : [];
  }
  return aiHasLogs() ? visibleCatches().map(c => ({ kind: 'catch', id: c.id, raw: c })) : [];
}

function isAttached(kind, id) {
  return state.attachments.some(a => a.kind === kind && a.id === id);
}

function renderAttachmentMiniCard(att, removable) {
  if (att.kind === 'catch') {
    const rec = catches.find(c => c.id === att.id);
    if (!rec) return '';
    return `<span class="attach-mini-card">
      <span class="attach-mini-thumb"><img src="${rec.photos[0] || 'assets/IMG_6243.png'}" alt=""></span>
      <span class="attach-mini-copy">
        <strong>${esc(speciesName(rec.species))} · ${rec.size} cm</strong>
        <small>${rec.date}</small>
      </span>
      ${removable ? `<button type="button" class="attach-remove-btn" data-action="remove-attachment" data-kind="catch" data-id="${rec.id}" aria-label="${t('close')}">${icon('close')}</button>` : ''}
    </span>`;
  }
  const gear = visibleGears().find(g => g.id === att.id);
  if (!gear) return '';
  return `<span class="attach-mini-card">
    <span class="attach-mini-thumb" style="display:grid;place-items:center">${icon('gear')}</span>
    <span class="attach-mini-copy">
      <strong>${esc(loc(gear.name))}</strong>
      <small>${esc(gear.rod)}</small>
    </span>
    ${removable ? `<button type="button" class="attach-remove-btn" data-action="remove-attachment" data-kind="gear" data-id="${gear.id}" aria-label="${t('close')}">${icon('close')}</button>` : ''}
  </span>`;
}

function renderComposerAttachments() {
  return `<div class="composer-attachments">
    ${state.attachments.map(a => renderAttachmentMiniCard(a, true)).join('')}
    <span class="composer-attach-note">${t('attachTextOnly')}</span>
  </div>`;
}

function deckOffsetForIndex(idx, centerIdx, count) {
  if (count <= 1) return 0;
  let diff = (idx - centerIdx + count) % count;
  if (diff > Math.floor(count / 2)) diff -= count;
  if (Math.abs(diff) > 2) return null;
  return diff;
}

function gameArrowSvg(dir) {
  const path = dir === 'prev' ? 'M22 6 L6 22 L22 38' : 'M6 6 L22 22 L6 38';
  return `<svg class="deck-arrow-svg" viewBox="0 0 28 44" aria-hidden="true">
    <path d="${path}" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function renderAttachDeckInner() {
  const catchItems = deckItemsForTab('catch');
  const gearItems = deckItemsForTab('gear');
  const items = state.attachDeckTab === 'gear' ? gearItems : catchItems;
  const count = items.length;
  const centerIdx = count ? ((state.attachDeckIndex % count) + count) % count : 0;
  const centerItem = count ? items[centerIdx] : null;
  const centerAttached = centerItem ? isAttached(centerItem.kind, centerItem.id) : false;

  // Render every item with a stable DOM node so rotating updates data-offset in place without flashing
  const cardsHtml = items.map((item, idx) => {
    const offset = deckOffsetForIndex(idx, centerIdx, count);
    const offsetAttr = offset === null ? 'hidden' : String(offset);
    const attached = isAttached(item.kind, item.id);
    const key = `${item.kind}:${item.id}`;
    const touched = state.attachTouchRevealId === key;

    if (item.kind === 'catch') {
      const rec = item.raw;
      const photo = rec.photos[0] || 'assets/IMG_6243.png';
      return `<button type="button" class="deck-card ${attached ? 'attached' : ''} ${touched ? 'touch-revealed' : ''}"
        data-offset="${offsetAttr}" data-action="deck-card-click" data-index="${idx}" data-kind="catch" data-id="${rec.id}"
        aria-label="${esc(speciesName(rec.species))} ${rec.date} ${rec.size}cm" ${offset === null ? 'tabindex="-1" aria-hidden="true"' : ''}>
        <img src="${photo}" alt="" decoding="async">
        ${attached ? `<span class="deck-attached-badge">${icon('check')}</span>` : ''}
        <span class="deck-card-reveal">
          <span class="deck-reveal-date">${esc(rec.date)}</span>
          <span class="deck-reveal-species">${esc(speciesName(rec.species))}</span>
          <span class="deck-reveal-size">${esc(rec.size || '—')} cm</span>
        </span>
      </button>`;
    }

    const g = item.raw;
    return `<button type="button" class="deck-card ${attached ? 'attached' : ''} ${touched ? 'touch-revealed' : ''}"
      data-offset="${offsetAttr}" data-action="deck-card-click" data-index="${idx}" data-kind="gear" data-id="${g.id}"
      aria-label="${esc(loc(g.name))}" ${offset === null ? 'tabindex="-1" aria-hidden="true"' : ''}>
      <span class="deck-card-gear-art">
        ${gearArtSvg()}
      </span>
      ${attached ? `<span class="deck-attached-badge">${icon('check')}</span>` : ''}
      <span class="deck-card-reveal">
        <span class="deck-reveal-date">${esc(methodName(g.method))}</span>
        <span class="deck-reveal-species">${esc(loc(g.name))}</span>
        <span class="deck-reveal-size">${esc(g.rod)}</span>
      </span>
    </button>`;
  }).join('');

  return `<div class="attach-deck-head">
      <div class="attach-deck-tabs">
        <button type="button" class="attach-deck-tab ${state.attachDeckTab === 'catch' ? 'active' : ''}" data-action="attach-tab" data-id="catch">${t('attachCatchTab')} (${catchItems.length})</button>
        <button type="button" class="attach-deck-tab ${state.attachDeckTab === 'gear' ? 'active' : ''}" data-action="attach-tab" data-id="gear">${t('attachGearTab')} (${gearItems.length})</button>
      </div>
      <div class="attach-deck-meta">
        <span id="attach-deck-count" class="attach-deck-count">${state.attachments.length} / 3</span>
        <button type="button" class="attach-deck-close" data-action="toggle-attach-deck" aria-label="${t('close')}">${icon('close')}</button>
      </div>
    </div>
    ${count
      ? `<div class="attach-deck-stage" id="attach-deck-stage">
          <button type="button" class="deck-arrow deck-arrow-prev" data-action="deck-prev" aria-label="Previous card">${gameArrowSvg('prev')}</button>
          <div class="deck-viewport">
            <div class="deck-track" id="attach-deck-track">${cardsHtml}</div>
          </div>
          <button type="button" class="deck-arrow deck-arrow-next" data-action="deck-next" aria-label="Next card">${gameArrowSvg('next')}</button>
        </div>
        <div class="attach-deck-footer">
          <button type="button" id="attach-deck-center-btn" class="btn ${centerAttached ? '' : 'soft-green'}" data-action="deck-toggle-center">
            ${icon(centerAttached ? 'close' : 'plus')}
            <span>${centerAttached ? t('attachRemoveCenter') : t('attachAddCenter')}</span>
          </button>
        </div>`
      : `<div style="flex:1;display:grid;place-items:center"><span class="muted" style="font-size:13px">${t('attachEmptyDeck')}</span></div>`}`;
}

function renderAttachDeckPanel(entering = false) {
  return `<div class="attach-deck-panel ${entering ? 'deck-entering' : ''}" id="attach-deck-panel">${renderAttachDeckInner()}</div>`;
}

function setAttachDeckOpen(nextOpen) {
  state.attachDeckOpen = Boolean(nextOpen);
  state.attachTouchRevealId = null;
  const chatCard = document.getElementById('ai-chat-card');
  const stage = document.getElementById('chat-stage');
  const triggerBtn = document.getElementById('attach-trigger-btn');
  if (!stage) {
    render();
    return;
  }
  chatCard?.classList.toggle('deck-open', state.attachDeckOpen);
  stage.classList.toggle('deck-open', state.attachDeckOpen);
  if (triggerBtn) {
    triggerBtn.classList.toggle('open', state.attachDeckOpen);
    triggerBtn.setAttribute('aria-expanded', String(state.attachDeckOpen));
  }
  const existing = document.getElementById('attach-deck-panel');
  if (state.attachDeckOpen) {
    if (!existing) {
      stage.insertAdjacentHTML('beforeend', renderAttachDeckPanel(true));
      const panel = document.getElementById('attach-deck-panel');
      panel?.addEventListener('animationend', () => panel.classList.remove('deck-entering'), { once: true });
    }
  } else if (existing) {
    existing.remove();
  }
}

function syncComposerAttachmentsDom() {
  const slot = document.getElementById('composer-attachments-slot');
  if (slot) {
    slot.innerHTML = state.attachments.length ? renderComposerAttachments() : '';
  }
  const triggerBtn = document.getElementById('attach-trigger-btn');
  if (triggerBtn) {
    const existingBadge = triggerBtn.querySelector('.attach-count-badge');
    if (state.attachments.length) {
      if (existingBadge) existingBadge.textContent = String(state.attachments.length);
      else triggerBtn.insertAdjacentHTML('beforeend', `<span class="attach-count-badge">${state.attachments.length}</span>`);
    } else if (existingBadge) {
      existingBadge.remove();
    }
  }
}

function syncAttachDeckDom({ rebuildTab = false } = {}) {
  const panel = document.getElementById('attach-deck-panel');
  if (!panel) {
    render();
    return;
  }
  if (rebuildTab) {
    panel.innerHTML = renderAttachDeckInner();
    syncComposerAttachmentsDom();
    return;
  }

  const items = deckItemsForTab(state.attachDeckTab);
  const count = items.length;
  const centerIdx = count ? ((state.attachDeckIndex % count) + count) % count : 0;
  const centerItem = count ? items[centerIdx] : null;
  const centerAttached = centerItem ? isAttached(centerItem.kind, centerItem.id) : false;

  const track = document.getElementById('attach-deck-track');
  if (track) {
    const cards = track.querySelectorAll('.deck-card');
    cards.forEach(card => {
      const idx = Number(card.dataset.index);
      const kind = card.dataset.kind;
      const id = card.dataset.id;
      const oldOffsetStr = card.dataset.offset;
      const newOffset = deckOffsetForIndex(idx, centerIdx, count);
      const newOffsetStr = newOffset === null ? 'hidden' : String(newOffset);

      if (oldOffsetStr !== newOffsetStr) {
        const oldNum = oldOffsetStr === 'hidden' ? null : Number(oldOffsetStr);
        // Disable transition when a card enters/exits hidden or jumps across the back seam (-2 <-> +2)
        const wrapsSeam = oldNum === null || newOffset === null || Math.abs(newOffset - oldNum) > 2;
        if (wrapsSeam) {
          card.style.transition = 'none';
          card.dataset.offset = newOffsetStr;
          void card.offsetWidth;
          card.style.transition = '';
        } else {
          card.dataset.offset = newOffsetStr;
        }
      }

      if (newOffset === null) {
        card.setAttribute('tabindex', '-1');
        card.setAttribute('aria-hidden', 'true');
      } else {
        card.removeAttribute('tabindex');
        card.removeAttribute('aria-hidden');
      }

      const attached = isAttached(kind, id);
      card.classList.toggle('attached', attached);
      const badge = card.querySelector('.deck-attached-badge');
      if (attached && !badge) {
        card.insertAdjacentHTML('beforeend', `<span class="deck-attached-badge">${icon('check')}</span>`);
      } else if (!attached && badge) {
        badge.remove();
      }

      const key = `${kind}:${id}`;
      card.classList.toggle('touch-revealed', state.attachTouchRevealId === key);
    });
  }

  const countEl = document.getElementById('attach-deck-count');
  if (countEl) {
    countEl.textContent = `${state.attachments.length} / 3`;
  }

  const centerBtn = document.getElementById('attach-deck-center-btn');
  if (centerBtn) {
    centerBtn.className = `btn ${centerAttached ? '' : 'soft-green'}`;
    centerBtn.innerHTML = `${icon(centerAttached ? 'close' : 'plus')}<span>${centerAttached ? t('attachRemoveCenter') : t('attachAddCenter')}</span>`;
  }

  syncComposerAttachmentsDom();
}

function toggleAttachment(kind, id) {
  const idx = state.attachments.findIndex(a => a.kind === kind && a.id === id);
  if (idx >= 0) {
    state.attachments.splice(idx, 1);
    return;
  }
  if (state.attachments.length >= 3) {
    toast(t('attachMaxToast'));
    return;
  }
  state.attachments.push({ kind, id });
}

function stopAiChatStream() {
  if (!state.chatStreaming) return;
  state.chatStreaming.timers.forEach(clearTimeout);
  const msg = state.messages[state.chatStreaming.msgIndex];
  if (msg) {
    msg.streaming = false;
    msg.aborted = true;
    msg.traceOpen = false;
    msg.steps = (msg.steps || []).map(s => (s.status === 'running' ? { ...s, status: 'empty' } : s));
  }
  state.chatStreaming = null;
  render();
}

function buildScenarioScript(text, kind, attachedSnapshot) {
  const fc = activeForecast();
  const isZh = state.language === 'zh';
  const hasLogs = aiHasLogs();
  const hasGear = aiHasGear();
  const list = visibleCatches();
  const waterLabel = waterShort(state.water);
  const lower = text.toLowerCase();

  let scenario = kind;
  if (!scenario) {
    if (text.includes('日月潭') || lower.includes('sun moon')) scenario = 'uc4';
    else if (text.includes('吳郭魚') || text.includes('台灣鯛') || lower.includes('tilapia')) scenario = 'uc5';
    else if (text.includes('釣不到') || lower.includes('no bite') || lower.includes('not getting')) scenario = 'uc3';
    else if (attachedSnapshot.length || text.includes('裝備') || lower.includes('gear')) scenario = 'uc2';
    else scenario = 'uc1';
  }

  const topRefs = hasLogs ? list.slice(0, 2).map(c => c.id) : [];

  if (scenario === 'uc4') {
    // Use Case 4: 今天適合去日月潭釣魚嗎？（Turn 1 search_location → Turn 2 parallel weather + nearby catches → Turn 3 stream）
    return {
      turns: [
        [
          {
            running: isZh ? '搜尋地點座標「日月潭」…' : 'Searching location "Sun Moon Lake"…',
            done: isZh ? '已定位「日月潭（南投縣 · 23.8612, 120.9154）」' : 'Located Sun Moon Lake (23.8612, 120.9154)',
            status: 'ok',
          },
        ],
        [
          {
            running: isZh ? `查詢日月潭 ${fc.date} 天氣預報…` : `Checking Sun Moon Lake forecast (${fc.date})…`,
            done: isZh ? `已查日月潭天氣 · ${fc.temp}°C · ${fc.dirZh} ${fc.wind} m/s · ${fc.pressure} hPa` : `Forecast · ${fc.temp}°C · ${fc.wind} m/s · ${fc.pressure} hPa`,
            status: 'ok',
          },
          {
            running: isZh ? '檢索日月潭半徑 10 km 個人魚獲…' : 'Searching personal catches within 10 km…',
            done: hasLogs ? (isZh ? '日月潭周邊尚無你的個人魚獲紀錄（0 筆）' : 'No catches logged near Sun Moon Lake yet (0)') : (isZh ? '個人魚獲為空（0 筆）' : 'No personal catches yet (0)'),
            status: 'empty',
          },
        ],
      ],
      reply: isZh
        ? `日月潭今日為${fc.condZh}（${fc.lo}–${fc.hi}°C、${fc.dirZh} ${fc.wind} m/s、氣壓 ${fc.pressure} hPa），整體算適合出釣。\n\n• 建議時段：清晨 06:00–08:30 與黃昏 16:00–17:30，避開正午強光。\n• 釣點結構：優先找碼頭陰影、背風岬角與深淺交界斜坡。\n\n由於你目前還沒有在日月潭記錄過魚獲，以上是依當地天氣與水庫淡水魚況分析。方便告訴我你打算用什麼釣法（路亞／手竿／前打），以及這次主要想鎖定哪種魚嗎？`
        : `Sun Moon Lake is ${fc.condEn} today (${fc.lo}–${fc.hi}°C, ${fc.dirEn} ${fc.wind} m/s, ${fc.pressure} hPa)—favorable overall.\n\n• Best Windows: 06:00–08:30 and 16:00–17:30.\n• Structure: Focus on shaded piers and wind-sheltered points.\n\nYou haven’t logged any catches at Sun Moon Lake yet, so this is forecast-based. What fishing method and target species are you planning for this trip?`,
    };
  }

  if (scenario === 'uc5') {
    // Use Case 5: 今天適合釣吳郭魚嗎？（Turn 1 list_official_fish_species + weather → Turn 2 search_my_catch_logs → Turn 3 stream）
    const tilapiaLogs = hasLogs ? list.filter(c => c.species === 'nile_tilapia') : [];
    return {
      turns: [
        [
          {
            running: isZh ? '對應官方魚種名稱「吳郭魚」…' : 'Resolving species alias "Tilapia"…',
            done: isZh ? '已對應官方魚種：尼羅口孵非鯽（別名：吳郭魚／台灣鯛）' : 'Matched official species: Nile tilapia',
            status: 'ok',
          },
          {
            running: isZh ? `查詢 ${waterLabel} 今日天氣…` : `Checking ${waterLabel} forecast…`,
            done: isZh ? `已查天氣 · ${fc.temp}°C · ${fc.condZh} · ${fc.pressure} hPa` : `Forecast · ${fc.temp}°C · ${fc.pressure} hPa`,
            status: 'ok',
          },
        ],
        [
          {
            running: isZh ? '檢索「尼羅口孵非鯽」個人魚獲紀錄…' : 'Searching your Nile tilapia catches…',
            done: tilapiaLogs.length
              ? (isZh ? `找到 ${tilapiaLogs.length} 筆個人台灣鯛／吳郭魚紀錄` : `Found ${tilapiaLogs.length} tilapia catch`)
              : (isZh ? '尚未登錄過吳郭魚／台灣鯛魚獲（0 筆）' : 'No tilapia catches logged yet (0)'),
            status: tilapiaLogs.length ? 'ok' : 'empty',
            refIds: tilapiaLogs.map(c => c.id),
          },
        ],
      ],
      reply: isZh
        ? (tilapiaLogs.length
          ? `很適合！${waterLabel} 今日氣溫 ${fc.lo}–${fc.hi}°C、微風 ${fc.wind} m/s，剛好落在吳郭魚（台灣鯛）高活性水溫帶。\n\n• 結合你的個人紀錄（2026-10-16 南側淺灘 29 cm）：上次你在水色微濁時以手竿飄落中魚，今天 08:00–10:30 太陽升起後淺灘回溫最快，建議延續細子線與輕鉛飄落節奏！`
          : `今日 ${waterLabel} 氣溫 ${fc.lo}–${fc.hi}°C、風速 ${fc.wind} m/s，氣溫溫和且無劇烈降溫，對吳郭魚（台灣鯛）相當友善。\n\n• 建議時段：08:00–11:00 淺灘曬暖後咬口最穩，優先找背風泥底或草邊淺場。\n\n你目前尚未登錄過吳郭魚的個人魚獲；請問你今天打算用哪種釣法（手竿、沉底或微物路亞）？我能幫你細化線組與餌料建議！`)
        : (tilapiaLogs.length
          ? `Great day for tilapia! ${waterLabel} is ${fc.lo}–${fc.hi}°C with light ${fc.wind} m/s wind.\n\n• From your log (29 cm on 2026-10-16): slow-falling pole presentation on the shallow south bank worked best once the water warmed after 08:00.`
          : `Good conditions for tilapia today (${fc.lo}–${fc.hi}°C, ${fc.wind} m/s). Target warming shallow flats between 08:00 and 11:00.\n\nYou haven’t logged tilapia yet—what fishing method are you planning to use (pole, bottom, or finesse lure)?`),
    };
  }

  if (scenario === 'uc6' || /配重|幾克|鉛|sinker|weight/i.test(text)) {
    // Pure conversational follow-up (NO weather card, NO species cards — natural human angler reply)
    return {
      turns: [],
      reply: isZh
        ? `如果下午風勢還在 4 m/s 上下，德州釣組建議直接上到 7g～10g 子彈鉛，拋起來比較不容易被吹出大風肚，也比較能穩定感受貼底。\n\n等到 18:00 後風變小，如果水深不到 1.5 米再退回 3.5g～5g，落水聲輕一點比較不會嚇到淺場的線鱧。你目前手邊是用幾號 PE 線？`
        : `With the afternoon wind hovering around 4 m/s, I’d start with a 7g–10g bullet sinker on the Texas rig so your cast punches through the crosswind and stays pinned to the bottom.\n\nOnce the breeze settles after 18:00, drop down to 3.5g–5g in water under 1.5m for a quieter entry. What PE line rating are you spooling today?`,
    };
  }

  if (scenario === 'uc3') {
    // Use Case 3: 今天都釣不到魚，該怎麼辦？（Tactical species/lure cards + warm coaching, no weather wall）
    const detailRef = hasLogs ? [list[0].id] : [];
    const turns = [
      [
        {
          running: isZh ? '查詢目前逐時天氣變化…' : 'Checking hourly weather shift…',
          done: isZh ? `已查逐時天氣 · 午後 ${fc.hi}°C 高光，16:00 後轉涼風弱` : `Hourly checked · cooler & calmer after 16:00`,
          status: 'ok',
        },
        {
          running: isZh ? '比對近期個人破龜紀錄…' : 'Reviewing recent personal catches…',
          done: hasLogs ? (isZh ? `找到 ${list.length} 筆近期魚獲` : `Found ${list.length} recent catches`) : (isZh ? '尚無個人魚獲紀錄（0 筆）' : 'No catches logged (0)'),
          status: hasLogs ? 'ok' : 'empty',
          refIds: topRefs,
        },
      ],
    ];
    if (hasLogs) {
      turns.push([
        {
          running: isZh ? '讀取歷史破龜紀錄作釣備註…' : 'Reading field notes from past catch…',
          done: isZh ? '已讀取 1 筆作釣備註（橋墩陰影慢拖停頓 2 秒）' : 'Read 1 field note (dock shade slow drag + 2s pause)',
          status: 'ok',
          refIds: detailRef,
        },
      ]);
    }
    return {
      turns,
      reply: isZh
        ? (hasLogs
          ? `別灰心，現在正好是午後高溫加光線最硬的時段，魚多半躲進陰影不太愛追餌。對照你 10/30 在木棧道破龜的節奏，建議直接把動作放慢、縮到結構邊試試：\n[REC|species=大嘴黑鱸 / 線鱧|window=現在–16:00|lures=無鉛軟蟲,德州釣組|tip=撤到木棧橋墩陰影或倒木深側，貼底慢拖每次抽動後停頓 2–3 秒。]\n[REC|species=翹嘴鮊（曲腰）|window=16:00–17:30|lures=小型米諾,微物亮片|tip=氣溫回落、太陽斜射後魚會重新靠岸巡游，換小一號餌降戒心。]\n你現在手上綁的是哪一隻餌？跟我說一下泳層，我幫你微調抽法！`
          : `別急，午後高溫高光本來就是魚活性最低的時候，先別在開闊水面硬打。試試改探陰影深側、把餌換小一號並拉長停頓時間，撐到 16:00 太陽斜射通常會重新開咬。\n\n方便跟我說你現在用什麼釣法、想釣什麼魚嗎？我直接幫你針對當下微調！`)
        : (hasLogs
          ? `Don’t sweat it—mid-afternoon glare usually pins fish tight to cover. Matching your 10/30 dock note, slow everything down and hug the shade:\n[REC|species=Largemouth Bass / Snakehead|window=Now–16:00|lures=Weightless Worm,Texas Rig|tip=Move into dock piling shade or deeper timber and hold 2–3s pauses on bottom.]\n[REC|species=Topmouth Culter|window=16:00–17:30|lures=Small Minnow,Micro Spoon|tip=Downsize once shadows stretch after 16:00 as baitfish move shallow.]\nWhat lure are you throwing right now? Tell me your depth and we’ll tweak the cadence.`
          : `Mid-afternoon sun is always the toughest lull. Slide into shaded cover, downsize your lure, and stretch your pauses until things cool after 16:00.\n\nWhat method and target fish are you running right now so I can help dial it in?`),
    };
  }

  if (scenario === 'uc2') {
    // Use Case 2: 我今天想用這組裝備釣魚（attachments preloaded as text-only before Turn 1!）
    const gearAtt = attachedSnapshot.find(a => a.kind === 'gear');
    const catchAtt = attachedSnapshot.find(a => a.kind === 'catch');
    const activeGear = gearAtt
      ? visibleGears().find(g => g.id === gearAtt.id)
      : (hasGear ? visibleGears()[0] : null);
    const gearLabel = activeGear ? loc(activeGear.name) : (isZh ? '指定釣組' : 'selected setup');

    return {
      turns: [
        [
          {
            running: isZh ? `查詢 ${waterLabel} 今日風速與氣壓…` : `Checking wind & pressure at ${waterLabel}…`,
            done: isZh ? `已查天氣 · ${fc.dirZh} ${fc.wind} m/s · 降雨 ${fc.rain}%` : `Forecast · ${fc.dirEn} ${fc.wind} m/s · Rain ${fc.rain}%`,
            status: 'ok',
          },
          {
            running: isZh ? '檢索相似釣法的歷史魚獲…' : 'Searching catches with similar method…',
            done: hasLogs ? (isZh ? `找到 ${list.length} 筆路亞／相似釣法紀錄` : `Found ${list.length} similar catches`) : (isZh ? '尚無個人歷史魚獲（0 筆）' : 'No catch logs yet (0)'),
            status: hasLogs ? 'ok' : 'empty',
            refIds: topRefs,
          },
        ],
      ],
      reply: isZh
        ? (activeGear
          ? `已讀取你附加的「${gearLabel}」（${activeGear.rod} · ${activeGear.line}）純文字規格${catchAtt ? '與魚獲附件摘要' : ''}。\n\n• 風況適配：今日 ${fc.dirZh} ${fc.wind} m/s 屬微風，非常適合這組拋投，不易吹出大風肚。\n• 操作建議：搭配 ${activeGear.lure} 鎖定${waterLabel}結構邊緣${hasLogs ? '，呼應你過往中魚紀錄，清晨與傍晚慢拖停頓最穩' : '；目前沒有你的魚獲紀錄對照，這次主要想鎖定哪種目標魚呢？'}`
          : `目前資料狀態未登錄裝備，你可以點左下角「＋」切換卡牌附上已登記的裝備或魚獲，或直接告訴我你的釣法與目標魚種，我就能結合今日 ${fc.wind} m/s 風況幫你配重！`)
        : (activeGear
          ? `Loaded your "${gearLabel}" (${activeGear.rod} · ${activeGear.line}) as text context.\n\n• Wind Fit: Today’s ${fc.wind} m/s ${fc.dirEn} is ideal for casting this setup cleanly.\n• Strategy: Work ${activeGear.lure} along ${waterLabel} cover${hasLogs ? ', matching your recent catches around dawn/dusk.' : '. No catches logged yet—which target species are you aiming for today?'}`
          : `No gear is registered in this demo state. Tap "+" to attach a card or tell me your rod/method and target species!`),
    };
  }

  // Default Use Case 1: 今天適合釣魚嗎？
  return {
    turns: [
      [
        {
          running: isZh ? `查詢 ${waterLabel} ${fc.date} 天氣預報…` : `Checking ${waterLabel} forecast (${fc.date})…`,
          done: isZh ? `已查天氣 · ${fc.temp}°C · ${fc.dirZh} ${fc.wind} m/s · ${fc.pressure} hPa` : `Forecast · ${fc.temp}°C · ${fc.wind} m/s · ${fc.pressure} hPa`,
          status: 'ok',
        },
        {
          running: isZh ? `檢索 ${waterLabel} 附近個人魚獲…` : `Searching catches near ${waterLabel}…`,
          done: hasLogs ? (isZh ? `附近找到 ${list.length} 筆個人魚獲` : `Found ${list.length} nearby catches`) : (isZh ? '附近尚無個人魚獲紀錄（0 筆）' : 'No nearby catches yet (0)'),
          status: hasLogs ? 'ok' : 'empty',
          refIds: topRefs,
        },
      ],
    ],
    reply: isZh
      ? (hasLogs
        ? `今天完全沒雨、氣壓也很穩，算滿好出釣的！只是午後${fc.dirZh}稍微帶點風勢，拋投建議挑背風角，等傍晚風轉弱再擴大搜尋範圍。\n[WEATHER|temp=${fc.lo}–${fc.hi}°C|tempNote=午後最暖|rain=${fc.rain}%|rainNote=${fc.rain <= 20 ? '穩定少雨' : '留意陣雨'}|wind=${fc.wind} m/s|windNote=${fc.dirZh} · 傍晚轉弱]\n[REC|species=線鱧（泰國鱧）|window=現在–16:00|lures=德州釣組,汲頭鉤軟蟲|tip=找背風又有日照的淺灘與水草邊，貼底慢拖搜尋。]\n[REC|species=翹嘴鮊（曲腰）|window=17:00–19:00|lures=米諾,亮片,小型軟蟲|tip=傍晚風弱水面平穩，改搜中上層把握黃昏覓食窗口。]\n想先從哪一種魚下手？需要幫你抓一下配重嗎？`
        : `今天天氣條件還不錯，沒什麼明顯降雨干擾，早晚出門會最舒服！\n[WEATHER|temp=${fc.lo}–${fc.hi}°C|tempNote=午後偏暖|rain=${fc.rain}%|rainNote=${fc.rain <= 20 ? '穩定少雨' : '偶有短暫雨'}|wind=${fc.wind} m/s|windNote=${fc.dirZh}]\n[REC|species=常見掠食淡水魚|window=06:00–08:30|lures=軟蟲釣組,小型米諾|tip=先從背風岸與水草結構邊緣慢速探底。]\n因為你目前還沒登錄個人魚獲，你平常習慣玩路亞還是手竿，今天想鎖定哪種魚？告訴我馬上幫你細調！`)
      : (hasLogs
        ? `Steady pressure and dry skies make today a great window to get out! Start in wind-sheltered shallows while the ${fc.dirEn} blows, then open up as it settles near dusk.\n[WEATHER|temp=${fc.lo}–${fc.hi}°C|tempNote=Warm midday|rain=${fc.rain}%|rainNote=Dry & steady|wind=${fc.wind} m/s|windNote=${fc.dirEn} · calmer late]\n[REC|species=Striped Snakehead|window=Now–16:00|lures=Texas Rig,Jighead Soft Plastic|tip=Work sunlit, wind-sheltered weed edges with a slow bottom drag.]\n[REC|species=Topmouth Culter|window=17:00–19:00|lures=Minnow,Spoon,Small Softbait|tip=Switch to upper-mid column lures as the surface flattens at dusk.]\nWhich one are you targeting first? Happy to help dial in sinker weights!`
        : `Conditions at ${waterLabel} look friendly today—steady skies and comfortable temps.\n[WEATHER|temp=${fc.lo}–${fc.hi}°C|tempNote=Mild afternoon|rain=${fc.rain}%|rainNote=Low rain chance|wind=${fc.wind} m/s|windNote=${fc.dirEn}]\nSince you haven’t logged catches yet, what method and target species are you planning so I can tailor lures for you?`),
  };
}

function sendAiMessage(text, kind = null) {
  const clean = text.trim();
  if (!clean || state.chatStreaming) return;

  // For Use Case 2 quick chip, auto-attach a demo gear card if user hasn't attached one yet
  if (kind === 'uc2' && !state.attachments.length && aiHasGear()) {
    state.attachments.push({ kind: 'gear', id: visibleGears()[0].id });
  }

  const attachedSnapshot = state.attachments.map(a => ({ ...a }));
  state.attachments = [];
  state.attachDeckOpen = false;
  state.attachTouchRevealId = null;

  state.messages.push({ role: 'user', text: clean, attachments: attachedSnapshot });
  const agentMsg = {
    role: 'agent',
    text: '',
    steps: [],
    streaming: true,
    aborted: false,
    traceOpen: true,
  };
  state.messages.push(agentMsg);
  const msgIndex = state.messages.length - 1;
  state.quotaUsed = Math.min(state.quotaLimit, state.quotaUsed + 1);

  const script = buildScenarioScript(clean, kind, attachedSnapshot);
  const streamObj = { msgIndex, timers: [] };
  state.chatStreaming = streamObj;
  render();
  scrollChatToBottom();

  let delay = 140;
  script.turns.forEach(turnSteps => {
    const startOffset = delay;
    streamObj.timers.push(setTimeout(() => {
      if (state.chatStreaming !== streamObj) return;
      turnSteps.forEach(st => {
        agentMsg.steps.push({ label: st.running, status: 'running', refIds: [] });
      });
      refreshAgentBubbleDom(msgIndex, agentMsg);
      scrollChatToBottom();
    }, startOffset));

    delay += 520;
    const endOffset = delay;
    streamObj.timers.push(setTimeout(() => {
      if (state.chatStreaming !== streamObj) return;
      const baseIdx = agentMsg.steps.length - turnSteps.length;
      turnSteps.forEach((st, i) => {
        agentMsg.steps[baseIdx + i] = {
          label: st.done,
          status: st.status,
          refIds: st.refIds || [],
        };
      });
      refreshAgentBubbleDom(msgIndex, agentMsg);
      scrollChatToBottom();
    }, endOffset));
    delay += 180;
  });

  // Stream final answer character-by-character
  streamObj.timers.push(setTimeout(() => {
    if (state.chatStreaming !== streamObj) return;
    const chars = Array.from(script.reply);
    let i = 0;
    const tick = () => {
      if (state.chatStreaming !== streamObj) return;
      i = Math.min(chars.length, i + 4);
      agentMsg.text = chars.slice(0, i).join('');
      const textEl = document.getElementById(`agent-text-${msgIndex}`);
      if (textEl) {
        textEl.innerHTML = renderRichAgentBody(agentMsg.text, true);
        const bubbleEl = textEl.closest('.bubble.agent');
        if (bubbleEl && hasRichChatBlocks(agentMsg.text)) {
          bubbleEl.classList.add('has-rich');
        }
      }
      scrollChatToBottom();
      if (i < chars.length) {
        streamObj.timers.push(setTimeout(tick, 22));
      } else {
        agentMsg.streaming = false;
        agentMsg.traceOpen = false; // Auto-collapse tool trace when done (per 08-e spec)
        state.chatStreaming = null;
        render();
        scrollChatToBottom();
        document.getElementById('chat-input')?.focus({ preventScroll: true });
      }
    };
    tick();
  }, delay));
}

function refreshAgentBubbleDom(msgIndex, agentMsg) {
  const bubble = document.querySelector(`.bubble.agent[data-msg-index="${msgIndex}"]`);
  if (!bubble) return;
  const oldTrace = document.getElementById(`agent-trace-${msgIndex}`);
  const html = renderTraceDisclosure(agentMsg, msgIndex);
  if (oldTrace) {
    oldTrace.outerHTML = html;
  } else {
    bubble.insertAdjacentHTML('afterbegin', html);
  }
}

function scrollChatToBottom() {
  const box = document.getElementById('messages');
  if (box) box.scrollTop = box.scrollHeight;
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
          <div>
            <small class="muted" style="font-size:11px;display:block">${t('gearField')}</small>
            <strong style="font-size:14px">${gear ? esc(loc(gear.name)) : missing}</strong>
            ${gear ? `<small class="muted" style="font-size:11px;display:block;margin-top:2px">${esc(gear.rod)} + ${esc(gear.reel)}${gear.lure ? ` · ${esc(gear.lure)}` : ''}</small>` : ''}
          </div>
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

  openDialog(t('detailTitle'), body, footer, { portraitCatch: true });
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
              <option value="">${t('gearUnbound')}</option>
              ${visibleGears().map(g => `<option value="${g.id}" ${val('gear') === g.id ? 'selected' : ''}>${esc(loc(g.name))}（${esc(g.rod)} + ${esc(g.reel)}）</option>`).join('')}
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
  const brief = activeHomeBrief();
  const steps = brief.data?.steps || [];
  const refIds = [...new Set(steps.flatMap(s => s.refIds || []))];

  const body = steps.length
    ? `<div class="dialog-body stack">
        ${steps.map(st => `<div class="zone-card recessed">
          <div class="row" style="gap:8px">
            <span class="trace-dot ${st.status}"></span>
            <strong>${esc(st.label)}</strong>
          </div>
          ${st.refIds?.length ? `<div class="basis-ref-list">${st.refIds.map(cid => {
            const rec = catches.find(c => c.id === cid);
            return rec ? `<button type="button" class="trace-ref-chip" data-action="catch-detail" data-id="${cid}">${esc(rec.date)} · ${esc(speciesName(rec.species))} ${rec.size}cm</button>` : '';
          }).join('')}</div>` : ''}
        </div>`).join('')}
        ${!refIds.length ? `<span class="muted" style="font-size:12px">${state.language === 'zh' ? '本次建議僅依天氣預報與常見淡水魚種習性推論。' : 'Forecast-only brief (no nearby catches referenced).'}</span>` : ''}
      </div>`
    : `<div class="dialog-body stack">
        <div class="zone-card recessed"><strong>${t('contextWeather')}</strong><span class="muted" style="font-size:13px">${waterShort(state.water)} · ${fc.date} · ${fc.temp}°C · ${fc.pressure} hPa</span></div>
        <div class="zone-card recessed"><strong>${t('contextLogs')}</strong><span class="muted" style="font-size:13px">${aiHasLogs() ? `${visibleCatches().length} ${state.language === 'zh' ? '筆私人實拍魚獲（僅讀登入帳號本人資料）' : 'private catches (owner-only)'}` : t('notRecorded')}</span></div>
      </div>`;

  openDialog(
    t('basisTitle'),
    body,
    `<button type="button" class="btn primary" data-action="discuss-advice"><span>${t('discuss')}</span>${icon('arrow')}</button>`
  );
}

function gearItemForm(category, id = null) {
  const existing = id ? gearItems.find(x => x.id === id) : null;
  const cat = existing?.category || category || 'rod';
  const titleKey = existing
    ? (cat === 'rod' ? 'gearEditRod' : cat === 'reel' ? 'gearEditReel' : 'gearEditLure')
    : (cat === 'rod' ? 'gearAddRod' : cat === 'reel' ? 'gearAddReel' : 'gearAddLure');

  let extraFieldsHtml = '';
  if (cat === 'rod') {
    const rodType = existing?.rodType || 'spinning';
    const previewCm = computeRodLengthCm(existing?.lengthFeet, existing?.lengthInches);
    extraFieldsHtml = `
      <div class="form-field full">
        <span>${t('gearRodType')} *</span>
        <div class="gear-segmented" role="radiogroup" aria-label="${t('gearRodType')}">
          <label class="gear-seg-opt">
            <input type="radio" name="rodType" value="spinning" ${rodType === 'spinning' ? 'checked' : ''} required>
            <span>${t('gearRodSpinning')}</span>
          </label>
          <label class="gear-seg-opt">
            <input type="radio" name="rodType" value="casting" ${rodType === 'casting' ? 'checked' : ''} required>
            <span>${t('gearRodCasting')}</span>
          </label>
        </div>
      </div>

      <div class="form-field full">
        <span>${t('gearRodLength')}</span>
        <div class="gear-length-row">
          <div class="gear-unit-input">
            <input id="rod-length-ft" name="lengthFeet" type="number" inputmode="numeric" min="1" max="30" step="1" value="${existing?.lengthFeet ?? ''}">
            <span class="gear-unit-suffix">ft</span>
          </div>
          <div class="gear-unit-input">
            <input id="rod-length-in" name="lengthInches" type="number" inputmode="numeric" min="0" max="11" step="1" value="${existing?.lengthInches ?? ''}">
            <span class="gear-unit-suffix">in</span>
          </div>
          <output id="rod-length-cm-preview" class="gear-cm-readonly" for="rod-length-ft rod-length-in" aria-live="polite">
            ${previewCm != null ? `${previewCm} cm` : '— cm'}
          </output>
        </div>
      </div>

      <div class="form-field full">
        <span>${t('gearCastWeight')}</span>
        <div class="gear-range-row">
          <div class="gear-unit-input">
            <input name="lureWeightMinG" type="number" inputmode="decimal" min="0.1" max="999" step="0.1" value="${existing?.lureWeightMinG ?? ''}">
            <span class="gear-unit-suffix">g</span>
          </div>
          <span class="gear-range-sep" aria-hidden="true">–</span>
          <div class="gear-unit-input">
            <input name="lureWeightMaxG" type="number" inputmode="decimal" min="0.1" max="999" step="0.1" value="${existing?.lureWeightMaxG ?? ''}">
            <span class="gear-unit-suffix">g</span>
          </div>
        </div>
      </div>

      <label class="form-field full">
        <span>${t('gearPower')}</span>
        <select name="power">
          <option value="">${t('gearPowerUnset')}</option>
          ${ROD_POWERS.map(p => `<option value="${p}" ${existing?.power === p ? 'selected' : ''}>${p}</option>`).join('')}
        </select>
      </label>`;
  } else if (cat === 'lure') {
    const unit = existing?.lengthUnit || 'cm';
    extraFieldsHtml = `
      <div class="form-field">
        <span>${t('gearLureLength')}</span>
        <div class="gear-lure-len-row">
          <input name="lengthValue" type="number" inputmode="decimal" min="0.1" max="999" step="0.1" value="${existing?.lengthValue ?? ''}">
          <select name="lengthUnit" class="gear-unit-select" aria-label="${t('gearLureLength')}">
            <option value="cm" ${unit === 'cm' ? 'selected' : ''}>cm</option>
            <option value="in" ${unit === 'in' ? 'selected' : ''}>in</option>
          </select>
        </div>
      </div>
      <div class="form-field">
        <span>${t('gearLureWeight')}</span>
        <div class="gear-unit-input">
          <input name="weightG" type="number" inputmode="decimal" min="0.1" max="999" step="0.1" value="${existing?.weightG ?? ''}">
          <span class="gear-unit-suffix">g</span>
        </div>
      </div>`;
  } else {
    extraFieldsHtml = `
      <label class="form-field full">
        <span>${t('gearSpec')}</span>
        <input name="spec" maxlength="120" value="${esc(existing?.spec || '')}">
      </label>`;
  }

  openDialog(
    t(titleKey),
    `<form id="gear-item-form" data-id="${existing?.id || ''}" data-category="${cat}" novalidate>
      <div class="dialog-body" style="display:grid;gap:12px">
        <div id="gear-form-error" class="form-alert" role="alert" hidden></div>
        <div class="form-grid">
          <label class="form-field full">
            <span>${t('gearModelName')} *</span>
            <input name="name" maxlength="80" value="${esc(existing?.name || '')}" required>
          </label>
          <label class="form-field full">
            <span>${t('gearBrand')}</span>
            <input name="brand" maxlength="60" value="${esc(existing?.brand || '')}">
          </label>
          ${extraFieldsHtml}
        </div>
      </div>
      <div class="dialog-footer">
        ${existing ? `<button type="button" class="btn caution" data-action="delete-gear-item" data-id="${existing.id}">${icon('trash')}<span>${t('gearDeleteItem')}</span></button>` : ''}
        <span class="spacer"></span>
        <button type="button" class="btn" data-action="close">${t('cancel')}</button>
        <button type="submit" class="btn primary">${t('settingsSave')}</button>
      </div>
    </form>`
  );
}

function gearSetupForm(id = null) {
  const existing = id ? gearSetups.find(x => x.id === id) : null;
  const rods = visibleGearItems('rod');
  const reels = visibleGearItems('reel');
  const lures = visibleGearItems('lure');
  const missingMin = rods.length === 0 || reels.length === 0;

  openDialog(
    t(existing ? 'gearEditSetup' : 'gearNewSetup'),
    `<form id="gear-setup-form" data-id="${existing?.id || ''}" novalidate>
      <div class="dialog-body" style="display:grid;gap:12px">
        <div id="gear-form-error" class="form-alert" role="alert" ${missingMin ? '' : 'hidden'}>${missingMin ? `${icon('alert')}<span>${t('gearSetupNeedMin')}</span>` : ''}</div>
        <div class="form-grid">
          <label class="form-field full">
            <span>${t('gearSetupName')} *</span>
            <input name="name" maxlength="60" value="${esc(existing ? loc(existing.name) : '')}" required>
          </label>
          <label class="form-field full">
            <span>1. ${t('rod')} *</span>
            <select name="rodId" required>
              <option value="">${state.language === 'zh' ? '選擇釣竿' : 'Select a rod'}</option>
              ${rods.map(r => `<option value="${r.id}" ${existing?.rodId === r.id ? 'selected' : ''}>${esc(r.name)}${r.brand ? ` · ${esc(r.brand)}` : ''}</option>`).join('')}
            </select>
          </label>
          <label class="form-field full">
            <span>2. ${t('reel')} *</span>
            <select name="reelId" required>
              <option value="">${state.language === 'zh' ? '選擇捲線器' : 'Select a reel'}</option>
              ${reels.map(r => `<option value="${r.id}" ${existing?.reelId === r.id ? 'selected' : ''}>${esc(r.name)}${r.brand ? ` · ${esc(r.brand)}` : ''}</option>`).join('')}
            </select>
          </label>
          <label class="form-field full">
            <span>3. ${t('lure')}</span>
            <select name="lureId">
              <option value="">${t('gearOptionalLure')}</option>
              ${lures.map(l => `<option value="${l.id}" ${existing?.lureId === l.id ? 'selected' : ''}>${esc(l.name)}${l.brand ? ` · ${esc(l.brand)}` : ''}</option>`).join('')}
            </select>
          </label>
          <label class="row spread full" style="grid-column:1/-1;font-size:13px;padding:4px 2px;cursor:pointer">
            <span>${t('gearSetPrimary')}</span>
            <input type="checkbox" class="switch-input" name="isPrimary" ${existing?.isPrimary ? 'checked' : ''}>
          </label>
        </div>
      </div>
      <div class="dialog-footer">
        ${existing ? `<button type="button" class="btn caution" data-action="delete-gear-setup" data-id="${existing.id}">${icon('trash')}<span>${t('gearDeleteSetup')}</span></button>` : ''}
        <span class="spacer"></span>
        <button type="button" class="btn" data-action="close">${t('cancel')}</button>
        <button type="submit" class="btn primary" ${missingMin ? 'disabled' : ''}>${t('settingsSave')}</button>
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
    if (state.attachDeckOpen && e.target.closest('#attach-deck-panel')) {
      setAttachDeckOpen(false);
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
    case 'open-settings':
      state.accountOpen = false;
      state.styleOpen = false;
      state.settingsLangDraft = state.language;
      state.settingsUsernameDraft = state.username;
      navigate('settings');
      break;
    case 'settings-back':
      state.settingsLangDraft = state.language;
      state.settingsUsernameDraft = state.username;
      navigate('home');
      break;
    case 'settings-save-prompt':
      openSettingsConfirmDialog();
      break;
    case 'settings-confirm-save': {
      try {
        localStorage.setItem(STORAGE_LANG_KEY, state.settingsLangDraft);
      } catch {
        const errEl = dialog.querySelector('#settings-storage-error');
        if (errEl) errEl.hidden = false;
        break;
      }
      document.documentElement.lang = state.settingsLangDraft === 'zh' ? 'zh-Hant' : 'en';
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
      location.reload();
      break;
    }
    case 'sign-out':
      stopDailyBriefStream();
      stopAiChatStream();
      state.accountOpen = false;
      state.loggedIn = false;
      render();
      break;
    case 'google-login':
      state.loggedIn = true;
      render();
      break;
    case 'select-day':
      state.dayIndex = Number(btn.dataset.day);
      state.briefAdviceIndex = 0;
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
      state.briefAdviceIndex = 0;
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
      state.briefCache = {};
      if (state.briefStream) {
        state.briefStream.timers.forEach(clearTimeout);
        state.briefStream = null;
      }
      state.attachments = state.attachments.filter(a => !(a.kind === 'catch' && a.id === id));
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
    case 'new-gear-setup':
      gearSetupForm();
      break;
    case 'edit-gear':
    case 'edit-gear-setup':
      gearSetupForm(id);
      break;
    case 'new-gear-item':
      gearItemForm(btn.dataset.category);
      break;
    case 'edit-gear-item':
      gearItemForm(null, id);
      break;
    case 'delete-gear-item': {
      const target = gearItems.find(i => i.id === id);
      if (!target) break;
      if (target.category === 'rod' || target.category === 'reel') {
        const blockers = gearSetups.filter(s => s.rodId === id || s.reelId === id);
        if (blockers.length) {
          const errEl = dialog.querySelector('#gear-form-error');
          if (errEl) {
            errEl.hidden = false;
            errEl.innerHTML = `${icon('alert')}<span>${t('gearItemInUseErr')}${esc(blockers.map(s => loc(s.name)).join('、'))}</span>`;
          }
          break;
        }
      } else if (target.category === 'lure') {
        gearSetups = gearSetups.map(s => (s.lureId === id ? { ...s, lureId: '' } : s));
      }
      gearItems = gearItems.filter(i => i.id !== id);
      dialog.close();
      render();
      toast(t('gearDeletedToast'));
      break;
    }
    case 'delete-gear-setup': {
      gearSetups = gearSetups.filter(s => s.id !== id);
      catches = catches.map(c => (c.gear === id ? { ...c, gear: '' } : c));
      state.attachments = state.attachments.filter(a => !(a.kind === 'gear' && a.id === id));
      dialog.close();
      render();
      toast(t('gearDeletedToast'));
      break;
    }
    case 'discuss-gear':
      state.gear = id;
      state.context.gear = true;
      if (!isAttached('gear', id) && state.attachments.length < 3) {
        state.attachments.push({ kind: 'gear', id });
      }
      navigate('ai');
      break;
    case 'generate-brief':
      startDailyBriefStream(false);
      break;
    case 'regenerate-brief':
      startDailyBriefStream(true);
      break;
    case 'stop-brief':
      stopDailyBriefStream();
      break;
    case 'brief-advice-prev':
      setBriefAdviceIndex(state.briefAdviceIndex - 1);
      break;
    case 'brief-advice-next':
      setBriefAdviceIndex(state.briefAdviceIndex + 1);
      break;
    case 'brief-advice-dot':
      setBriefAdviceIndex(Number(btn.dataset.index));
      break;
    case 'set-ai-profile':
      state.aiProfileMode = id;
      state.attachments = state.attachments.filter(a => (a.kind === 'catch' ? aiHasLogs() : aiHasGear()));
      state.attachDeckIndex = 0;
      render();
      break;
    case 'clear-chat':
      state.messages = [];
      state.chatClearedManually = true;
      render();
      toast(t('clearChatToast'));
      break;
    case 'stop-chat':
      stopAiChatStream();
      break;
    case 'toggle-trace': {
      const targetMsg = state.messages[Number(id)];
      if (targetMsg) {
        targetMsg.traceOpen = !targetMsg.traceOpen;
        render();
      }
      break;
    }
    case 'toggle-attach-deck':
      setAttachDeckOpen(!state.attachDeckOpen);
      break;
    case 'attach-tab':
      state.attachDeckTab = id;
      state.attachDeckIndex = 0;
      state.attachTouchRevealId = null;
      syncAttachDeckDom({ rebuildTab: true });
      break;
    case 'deck-prev': {
      const items = deckItemsForTab(state.attachDeckTab);
      if (items.length) {
        state.attachDeckIndex = (state.attachDeckIndex - 1 + items.length) % items.length;
        state.attachTouchRevealId = null;
        syncAttachDeckDom();
      }
      break;
    }
    case 'deck-next': {
      const items = deckItemsForTab(state.attachDeckTab);
      if (items.length) {
        state.attachDeckIndex = (state.attachDeckIndex + 1) % items.length;
        state.attachTouchRevealId = null;
        syncAttachDeckDom();
      }
      break;
    }
    case 'deck-card-click': {
      const clickedIndex = Number(btn.dataset.index);
      const kind = btn.dataset.kind;
      const items = deckItemsForTab(state.attachDeckTab);
      const currentCenter = items.length ? ((state.attachDeckIndex % items.length) + items.length) % items.length : 0;
      const cardKey = `${kind}:${id}`;
      if (clickedIndex !== currentCenter) {
        // Clicking any flanking card smoothly glides it to center focus in place
        state.attachDeckIndex = clickedIndex;
        state.attachTouchRevealId = cardKey;
      } else {
        // Clicking the center focused card toggles attachment in place
        toggleAttachment(kind, id);
        state.attachTouchRevealId = cardKey;
      }
      syncAttachDeckDom();
      break;
    }
    case 'deck-toggle-center': {
      const items = deckItemsForTab(state.attachDeckTab);
      if (items.length) {
        const idx = ((state.attachDeckIndex % items.length) + items.length) % items.length;
        toggleAttachment(items[idx].kind, items[idx].id);
        syncAttachDeckDom();
      }
      break;
    }
    case 'remove-attachment':
      state.attachments = state.attachments.filter(
        a => !(a.kind === btn.dataset.kind && a.id === id)
      );
      if (state.attachDeckOpen) syncAttachDeckDom();
      else syncComposerAttachmentsDom();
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
  if (!['catch-form', 'gear-item-form', 'gear-setup-form', 'chat-form', 'settings-profile-form'].includes(form.id)) return;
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

    // Invalidate daily brief cache when personal catches change (mirrors backend catch_logs_fingerprint)
    state.briefCache = {};
    if (state.briefStream) {
      state.briefStream.timers.forEach(clearTimeout);
      state.briefStream = null;
    }

    document.getElementById('editor').close();
    render();
    toast(t('savedToast'));
    catchDetail(record.id);
    return;
  }

  if (form.id === 'settings-profile-form') {
    const nextName = state.settingsUsernameDraft.trim().slice(0, 40);
    if (!nextName || nextName === state.username) return;
    state.username = nextName;
    state.settingsUsernameDraft = nextName;
    try {
      localStorage.setItem(STORAGE_USERNAME_KEY, nextName);
    } catch {
      // Non-fatal in demo
    }
    render();
    toast(t('settingsProfileSaved'));
    return;
  }

  if (form.id === 'gear-item-form') {
    const data = Object.fromEntries(new FormData(form).entries());
    const errEl = document.getElementById('gear-form-error');
    const showGearErr = msg => {
      if (errEl) {
        errEl.hidden = false;
        errEl.innerHTML = `${icon('alert')}<span>${msg}</span>`;
      }
    };
    const name = String(data.name || '').trim();
    if (!name) { showGearErr(`${t('gearModelName')} *`); return; }

    const cat = form.dataset.category || 'rod';
    const base = {
      id: form.dataset.id || `local-gi-${Date.now()}`,
      category: cat,
      name,
      brand: String(data.brand || '').trim(),
    };

    let item = base;
    if (cat === 'rod') {
      const rodType = String(data.rodType || '');
      if (rodType !== 'spinning' && rodType !== 'casting') {
        showGearErr(t('gearRodTypeRequired'));
        return;
      }
      const rawMin = String(data.lureWeightMinG || '').trim();
      const rawMax = String(data.lureWeightMaxG || '').trim();
      const minG = rawMin === '' ? null : Number(rawMin);
      const maxG = rawMax === '' ? null : Number(rawMax);
      if (
        (minG !== null && (!Number.isFinite(minG) || minG < 0.1 || minG > 999)) ||
        (maxG !== null && (!Number.isFinite(maxG) || maxG < 0.1 || maxG > 999)) ||
        (minG !== null && maxG !== null && minG > maxG)
      ) {
        showGearErr(t('gearCastWeightInvalid'));
        return;
      }
      const rawFt = String(data.lengthFeet || '').trim();
      const rawIn = String(data.lengthInches || '').trim();
      const lengthFeet = rawFt === '' ? null : Number(rawFt);
      const lengthInches = rawIn === '' ? (lengthFeet !== null ? 0 : null) : Number(rawIn);
      if (
        (lengthFeet === null && lengthInches !== null) ||
        (lengthFeet !== null && (!Number.isInteger(lengthFeet) || lengthFeet < 1 || lengthFeet > 30)) ||
        (lengthInches !== null && (!Number.isInteger(lengthInches) || lengthInches < 0 || lengthInches > 11))
      ) {
        showGearErr(t('gearRodLengthInvalid'));
        return;
      }
      const power = String(data.power || '').trim() || null;
      item = { ...base, rodType, lureWeightMinG: minG, lureWeightMaxG: maxG, lengthFeet, lengthInches, power };
    } else if (cat === 'lure') {
      const rawLen = String(data.lengthValue || '').trim();
      const rawW = String(data.weightG || '').trim();
      const lengthValue = rawLen === '' ? null : Number(rawLen);
      const lengthUnit = lengthValue !== null ? (String(data.lengthUnit || 'cm') === 'in' ? 'in' : 'cm') : null;
      const weightG = rawW === '' ? null : Number(rawW);
      if (
        (lengthValue !== null && (!Number.isFinite(lengthValue) || lengthValue <= 0 || lengthValue > 999)) ||
        (weightG !== null && (!Number.isFinite(weightG) || weightG < 0.1 || weightG > 999))
      ) {
        showGearErr(t('gearLureSpecInvalid'));
        return;
      }
      item = { ...base, lengthValue, lengthUnit, weightG };
    } else {
      item = { ...base, spec: String(data.spec || '').trim() };
    }

    if (form.dataset.id) gearItems = gearItems.map(i => (i.id === item.id ? item : i));
    else gearItems.push(item);
    document.getElementById('editor').close();
    render();
    toast(t('gearSavedToast'));
    return;
  }

  if (form.id === 'gear-setup-form') {
    const fd = new FormData(form);
    const name = String(fd.get('name') || '').trim();
    const rodId = String(fd.get('rodId') || '');
    const reelId = String(fd.get('reelId') || '');
    const lureId = String(fd.get('lureId') || '');
    const isPrimary = fd.get('isPrimary') === 'on';
    const errEl = document.getElementById('gear-form-error');
    if (!name || !rodId || !reelId) {
      if (errEl) {
        errEl.hidden = false;
        errEl.innerHTML = `${icon('alert')}<span>${t('gearSetupNeedMin')}</span>`;
      }
      return;
    }
    const existing = form.dataset.id ? gearSetups.find(s => s.id === form.dataset.id) : null;
    const setup = {
      id: existing?.id || `local-gs-${Date.now()}`,
      name: [name, name],
      rodId,
      reelId,
      lureId,
      isPrimary,
    };
    if (isPrimary) {
      gearSetups = gearSetups.map(s => ({ ...s, isPrimary: false }));
    }
    if (existing) gearSetups = gearSetups.map(s => (s.id === setup.id ? setup : s));
    else gearSetups.unshift(setup);
    state.gear = setup.id;
    document.getElementById('editor').close();
    render();
    toast(t('gearSavedToast'));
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
  if (e.target.id === 'settings-username-input') {
    state.settingsUsernameDraft = e.target.value;
    const saveBtn = document.getElementById('settings-profile-save');
    if (saveBtn) saveBtn.disabled = !isSettingsProfileDirty();
  }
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
  if (e.target.id === 'settings-username-input') {
    state.settingsUsernameDraft = e.target.value;
    const saveBtn = document.getElementById('settings-profile-save');
    if (saveBtn) saveBtn.disabled = !isSettingsProfileDirty();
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
  if (e.target.id === 'chat-input' && e.key === 'Enter' && !e.shiftKey && !isComposing) {
    e.preventDefault();
    sendAiMessage(e.target.value || '');
    return;
  }

  if (state.attachDeckOpen && state.view === 'ai' && !isComposing) {
    const tag = e.target?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (e.key === 'Escape') {
      e.preventDefault();
      setAttachDeckOpen(false);
      return;
    }
    if (!isTyping && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const items = deckItemsForTab(state.attachDeckTab);
      if (items.length) {
        e.preventDefault();
        const delta = e.key === 'ArrowRight' ? 1 : -1;
        state.attachDeckIndex = (state.attachDeckIndex + delta + items.length) % items.length;
        state.attachTouchRevealId = null;
        syncAttachDeckDom();
        return;
      }
    }
  }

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

document.addEventListener('input', e => {
  if (e.target.id === 'rod-length-ft' || e.target.id === 'rod-length-in') {
    const ftEl = document.getElementById('rod-length-ft');
    const inEl = document.getElementById('rod-length-in');
    const outEl = document.getElementById('rod-length-cm-preview');
    if (outEl && ftEl && inEl) {
      const cm = computeRodLengthCm(ftEl.value.trim(), inEl.value.trim());
      outEl.textContent = cm != null ? `${cm} cm` : '— cm';
    }
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'empty-toggle') {
    stopDailyBriefStream();
    stopAiChatStream();
    state.empty = e.target.checked;
    state.messages = [];
    state.attachments = [];
    state.attachDeckOpen = false;
    state.briefCache = {};
    state.query = '';
    state.logFilter = 'all';
    render();
  }
  if (e.target.dataset.context) {
    state.context[e.target.dataset.context] = e.target.checked;
  }
  if (e.target.id === 'settings-lang-select') {
    state.settingsLangDraft = e.target.value === 'en' ? 'en' : 'zh';
    const saveBtn = document.getElementById('settings-lang-save');
    if (saveBtn) saveBtn.disabled = state.settingsLangDraft === state.language;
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
  const nextView = ['home', 'map', 'logs', 'gear', 'ai', 'settings'].includes(v) ? v : 'home';
  if (nextView !== state.view) {
    state.settingsLangDraft = state.language;
    state.settingsUsernameDraft = state.username;
  }
  state.view = nextView;
  if (state.view === 'ai' && !state.messages.length && !state.empty && !state.chatClearedManually) {
    state.messages = buildSeededChatDemo();
  }
  render();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', handleHash);
window.addEventListener('pagehide', () => {
  for (const u of ownedUrls) URL.revokeObjectURL(u);
  ownedUrls.clear();
});

let deckTouchStartX = null;
let briefAdviceTouchStartX = null;
document.addEventListener('touchstart', e => {
  const card = e.target.closest?.('.deck-card');
  if (card) {
    document.querySelectorAll('.deck-card.touch-revealed').forEach(el => {
      if (el !== card) el.classList.remove('touch-revealed');
    });
    card.classList.add('touch-revealed');
    state.attachTouchRevealId = `${card.dataset.kind}:${card.dataset.id}`;
  }
  const stage = e.target.closest?.('#attach-deck-stage');
  if (stage && e.touches?.length === 1) {
    deckTouchStartX = e.touches[0].clientX;
  }
  const adviceViewport = e.target.closest?.('#home-brief-advice-viewport');
  if (adviceViewport && e.touches?.length === 1) {
    briefAdviceTouchStartX = e.touches[0].clientX;
  }
}, { passive: true });

document.addEventListener('touchend', e => {
  if (briefAdviceTouchStartX !== null) {
    const endX = e.changedTouches?.[0]?.clientX ?? briefAdviceTouchStartX;
    const dx = endX - briefAdviceTouchStartX;
    briefAdviceTouchStartX = null;
    if (Math.abs(dx) >= 32) {
      setBriefAdviceIndex(state.briefAdviceIndex + (dx < 0 ? 1 : -1));
    }
  }
  if (deckTouchStartX === null) return;
  const endX = e.changedTouches?.[0]?.clientX ?? deckTouchStartX;
  const dx = endX - deckTouchStartX;
  deckTouchStartX = null;
  if (Math.abs(dx) < 36) return;
  const items = deckItemsForTab(state.attachDeckTab);
  if (!items.length) return;
  state.attachDeckIndex = (state.attachDeckIndex + (dx < 0 ? 1 : -1) + items.length) % items.length;
  state.attachTouchRevealId = null;
  syncAttachDeckDom();
}, { passive: true });

applyStyle(state.style);
handleHash();
