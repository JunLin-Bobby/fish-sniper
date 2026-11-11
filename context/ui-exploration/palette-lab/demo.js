/* 共用首頁與彈窗：沿用 v1 行為，僅替換色彩、地景及本輪工作區入口。 */
'use strict';
const demoQuery = new URLSearchParams(location.search);
let currentPalette = applyPalette(demoQuery.get('palette') || document.documentElement.dataset.palette);
state.language = demoQuery.get('lang') === 'en' ? 'en' : 'zh';
state.empty = demoQuery.get('empty') === '1';
const fieldworkRender = render;

// 取得這一輪比較工具的雙語文案，不混入正式產品翻譯。
function labText(zh, en) { return state.language === 'zh' ? zh : en; }

// 共用地景使用相同構圖與主題角色，避免不同圖片左右配色比較。
landscape = function paletteLandscape(index = 0, hero = false) {
  const riverWidth = index === 1 ? 55 : 125;
  return `<svg viewBox="0 0 600 260" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${t('schematic')}">
    <rect width="600" height="260" fill="var(--${hero ? 'accent-soft' : 'surface-alt'})"/>
    <g fill="none" stroke="var(--muted)" opacity=".25" stroke-width="1.2">
      <path d="M-20 55C75-25 169 89 218 56S288-4 333 2M-20 69C75-11 169 103 218 70S288 10 333 16M-20 83C75 3 169 117 218 84S288 24 333 30"/>
      <path d="M421 112C480 70 522 119 625 58M421 127C480 85 522 134 625 73M421 142C480 100 522 149 625 88M422 157C480 115 522 164 625 103"/>
      <path d="M-20 224C77 142 136 225 235 188M-20 239C77 157 136 240 235 203M-20 254C77 172 136 255 235 218"/>
    </g>
    <path d="M350-30C455 55 222 87 302 167S400 237 350 300" fill="none" stroke="var(--muted)" stroke-opacity=".45" stroke-width="${riverWidth + 5}"/>
    <path d="M350-30C455 55 222 87 302 167S400 237 350 300" fill="none" stroke="var(--accent-soft)" stroke-width="${riverWidth}"/>
    <g stroke="var(--muted)" stroke-width="1.5" opacity=".5"><path d="M307 125h33m-23 8h19m22-67h22m-13 7h23M341 228h38M177 146v-24m0 19-8-12m8 6 7-15M467 202v-25m0 18-8-10m8 6 7-14"/></g>
    <g fill="var(--accent)" opacity=".7"><circle cx="180" cy="100" r="3"/><circle cx="488" cy="163" r="3"/><circle cx="148" cy="208" r="2"/></g>
  </svg>`;
};

// 使用共同圖表色與零度氣溫基線，深淺主題只調整可讀性。
miniChart = function paletteChart(pressure) {
  const points = pressure ? 'M50 84 140 70 230 84 320 104 410 120 500 108' : 'M50 68 140 64 230 60 320 56 410 52 500 48';
  const colour = pressure ? 'var(--pressure)' : 'var(--temperature)';
  const values = pressure ? ['1016','1014','1012','1011'] : ['30','20','10','0'];
  return `<svg class="chart" viewBox="0 0 520 180" role="img" aria-label="${t(pressure ? 'pressure' : 'temperature')} ${t('demo')}">
    <text x="5" y="14">${t(pressure ? 'pressure' : 'temperature')} ${pressure ? 'hPa' : '°C'}</text>
    <path d="M50 35H505M50 80H505M50 125H505M50 150H505" fill="none" stroke="var(--border)"/>
    ${values.map((value, index) => `<text x="7" y="${[39,84,129,154][index]}">${value}</text>`).join('')}
    <path d="${points}L500 150H50Z" fill="${colour}" fill-opacity=".15"/>
    <path d="${points}" fill="none" stroke="${colour}" stroke-width="2.5"/>
    <text x="50" y="173">06:00</text><text x="230" y="173">08:00</text><text x="410" y="173">10:00</text>
  </svg>`;
};

// 將選中的主題、語言與空帳號狀態寫入網址；file:// 不允許時仍可操作。
function updateDemoUrl() {
  const url = new URL(location.href);
  url.searchParams.set('palette', currentPalette.id);
  url.searchParams.set('lang', state.language);
  if (state.empty) url.searchParams.set('empty', '1'); else url.searchParams.delete('empty');
  try { history.replaceState(null, '', url); } catch { /* 本地檔案的瀏覽器政策不影響配色功能。 */ }
}

// 在產品之外提供一致的比較工具列，切換主題不重設頁面與表單。
function renderLabBar() {
  const number = palettes.indexOf(currentPalette) + 1;
  document.getElementById('lab-bar').innerHTML = `<div class="lab-bar" role="region" aria-label="${labText('配色比較工具', 'Palette comparison tools')}">
    <a href="index.html?lang=${state.language}&device=${innerWidth <= 700 ? 'mobile' : 'desktop'}">← ${labText('配色總覽', 'All palettes')}</a>
    <label><span class="lab-label">${labText('配色', 'Palette')}</span><select id="palette-select" aria-label="${labText('選擇配色', 'Select palette')}">${palettes.map(palette => `<option value="${palette.id}" ${palette === currentPalette ? 'selected' : ''}>${palette.id.toUpperCase()} · ${state.language === 'zh' ? palette.name : palette.english}</option>`).join('')}</select></label>
    <button class="lab-step" data-lab="previous" aria-label="${labText('上一組配色', 'Previous palette')}">←</button>
    <button class="lab-step" data-lab="next" aria-label="${labText('下一組配色', 'Next palette')}">→</button>
    <span class="lab-count">${String(number).padStart(2, '0')} / ${palettes.length}</span>
    <span class="lab-scope">${labText('首頁配色探索 · 固定示意資料', 'Home colour study · fixed sample content')}</span>
  </div>`;
}

// 首頁只由 v1 的共用模板產生；所有方案的幾何、字體和資料相同。
render = function renderPaletteHome() {
  const activeAction = document.activeElement?.dataset.action;
  const wasEmptyToggle = document.activeElement?.id === 'empty-toggle';
  state.view = 'home';
  words.zh.footer = `${currentPalette.id.toUpperCase()} · ${currentPalette.name}`;
  words.en.footer = `${currentPalette.id.toUpperCase()} · ${currentPalette.english}`;
  fieldworkRender();
  document.title = `${currentPalette.id.toUpperCase()} · ${state.language === 'zh' ? currentPalette.name : currentPalette.english} · FishSniper`;
  document.querySelector('.prototype').textContent = labText('首頁配色探索', 'Home palette study');
  renderLabBar();
  updateDemoUrl();
  if (activeAction === 'language') document.querySelector('[data-action="language"]').focus({preventScroll:true});
  if (wasEmptyToggle) document.getElementById('empty-toggle').focus({preventScroll:true});
};

// 只更新 CSS 變數與標記，保留使用者的滾動、選址和當頁示意紀錄。
function selectPalette(id, focusId = 'palette-select') {
  currentPalette = applyPalette(id);
  words.zh.footer = `${currentPalette.id.toUpperCase()} · ${currentPalette.name}`;
  words.en.footer = `${currentPalette.id.toUpperCase()} · ${currentPalette.english}`;
  document.querySelector('.footer > span:first-child').innerHTML = `${icon('lock')}${t('footer')}`;
  document.title = `${currentPalette.id.toUpperCase()} · ${state.language === 'zh' ? currentPalette.name : currentPalette.english} · FishSniper`;
  renderLabBar();
  updateDemoUrl();
  const target = focusId === 'palette-select' ? document.getElementById(focusId) : document.querySelector(`[data-lab="${focusId}"]`);
  target?.focus({preventScroll:true});
}

// 共用的次要工作區以彈窗示意，避免導向未完成配色的舊版頁面。
function openSampleWorkspace(view) {
  const scope = `<p class="scope-note">${labText('首頁配色探索：以下為共用內容示意，未連接地圖、裝備或 AI 服務。','Home palette study: shared sample content. No map, gear or AI service is connected.')}</p>`;
  const list = visibleCatches();
  let body = '';
  if (view === 'map') {
    const records = list.filter(record => Number(record.water) === state.water && record.water !== '');
    body = `<h3>${waterName(state.water)}</h3><div class="sample-map">${landscape(state.water)}${records[0] ? `<button class="sample-pin" data-action="catch-detail" data-id="${records[0].id}" aria-label="${t('showCatch')}">${icon('pin')}</button>` : ''}</div><p class="scope-note">${t('schematic')} · ${t('private')}</p>${records.length ? records.map(recentRow).join('') : `<p>${t('noRecords')}</p>`}`;
  } else if (view === 'logs') {
    body = list.length ? list.map(recentRow).join('') : `<p>${t('noRecords')}</p>`;
  } else if (view === 'gear') {
    body = visibleGears().length ? visibleGears().map(gear => `<section class="sample-gear"><h3>${escapeHtml(localized(gear.name))}</h3><dl class="detail-kv">${['rod','reel','line','lure'].map(key => `<div><dt>${t(key)}</dt><dd>${escapeHtml(gear[key])}</dd></div>`).join('')}</dl></section>`).join('') : `<p>${t('noData')}</p>`;
  } else {
    body = `<h3>${t('hello')}</h3><p>${t('helloText')}</p><div class="sample-options">${['ask1','ask2','ask3'].map((key, index) => `<button class="btn" data-lab="reply" data-index="${index}">${t(key)}</button>`).join('')}</div><div class="sample-reply" id="sample-reply" role="status">${t('mockAi')}</div>`;
  }
  openDialog(t(view), `<div class="dialog-body stack">${scope}${body}</div>`, `<button class="btn" data-action="close">${t('close')}</button>`, t('demo'));
}

// 導覽永遠保留同一首頁；非首頁入口打開具體的共用示意內容。
navigate = function navigatePalette(view) {
  if (view === 'home') {
    document.getElementById('editor').close();
    window.scrollTo({top:0, behavior:'instant'});
    document.getElementById('main').focus({preventScroll:true});
  } else openSampleWorkspace(view);
};

// 攔截本輪工作區連結及比較工具，不干擾原本表單、天氣與魚獲操作。
function handleLabClick(event) {
  const control = event.target.closest('[data-lab]');
  if (control) {
    const action = control.dataset.lab;
    if (action === 'reply') {
      document.getElementById('sample-reply').textContent = t(!visibleCatches().length ? 'emptyChat' : ['mockResponse','mockGear','mockReview'][Number(control.dataset.index)]);
    } else {
      const offset = action === 'next' ? 1 : -1;
      selectPalette(palettes[(palettes.indexOf(currentPalette) + offset + palettes.length) % palettes.length].id, action);
    }
    return;
  }
  const link = event.target.closest('a[href^="#"]');
  if (!link || link.getAttribute('href') === '#main') return;
  const view = link.getAttribute('href').slice(1);
  if (!['home','map','logs','gear','ai'].includes(view)) return;
  event.preventDefault();
  navigate(view);
}

// 下拉切換只改視覺設定，讓手機也能比較所有主題。
function handlePaletteChange(event) {
  if (event.target.id === 'palette-select') selectPalette(event.target.value);
}

// 將刪除確認與一般主要操作分開，避免紅色系主題造成語意混淆。
const originalConfirmDelete = confirmDelete;
confirmDelete = function confirmPaletteDelete(id) {
  originalConfirmDelete(id);
  document.querySelector('[data-action="confirm-delete"]').classList.add('danger');
};

window.removeEventListener('hashchange', handleNavigation);
document.addEventListener('click', handleLabClick);
document.addEventListener('change', handlePaletteChange);
render();
