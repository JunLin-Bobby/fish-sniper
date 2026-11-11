'use strict';
const initialGalleryQuery = new URLSearchParams(location.search);
const galleryState = {
  language: initialGalleryQuery.get('lang') === 'en' ? 'en' : 'zh',
  device: initialGalleryQuery.get('device') === 'mobile' ? 'mobile' : 'desktop',
  batch: ['1','2','3','4','5'].includes(initialGalleryQuery.get('batch')) ? initialGalleryQuery.get('batch') : 'all',
  mode: ['light','dark','mixed'].includes(initialGalleryQuery.get('mode')) ? initialGalleryQuery.get('mode') : 'all',
};
const conceptColours = ['#658875','#B0965E','#698AA0','#967989'];
const englishDescriptions = [
  'Quiet riverbank greens, clear grey-white surfaces and small tackle-coloured details.',
  'Cool streamstone surfaces and copper controls, with water as a supporting colour.',
  'Sunlit sand, terracotta controls and reed-green accents in an entirely light interface.',
  'Charcoal equipment panels and warm yellow labels, made for decisive actions.',
  'Stone-white surfaces and oxide-red controls, inspired by outdoor instruments.',
  'Khaki, olive and deep brown: familiar tackle-box colours with a playful edge.',
  'White and neutral grey with restrained lake-blue controls. Information comes first.',
  'Neutral graphite, mist-blue controls and clay accents for calm evening planning.',
  'Soft violet-grey surfaces and plum controls: an alternative to blue and green.',
  'Grey-green handheld colours and berry buttons, with clear, friendly menu states.',
  'Warm charcoal, peach controls and cool water accents for a light RPG atmosphere.',
  'Deep-water panels and coral controls, balancing nature with tactical play.',
];

// 提供比較頁自己的雙語文字，不依賴產品頁面狀態。
function galleryText(zh, en) { return galleryState.language === 'zh' ? zh : en; }

// 將主題模式正規化為篩選值。
function modeKey(palette) { return ({'深色':'dark','淺色':'light','混合':'mixed'})[palette.mode]; }

// 產生相同條件的預覽卡，所有候選擁有相同尺寸和資訊密度。
function paletteCard(palette) {
  const index = palettes.indexOf(palette);
  const image = `previews/${palette.id}-${galleryState.language}-${galleryState.device}.png`;
  const fullImage = image.replace('.png','-full.png');
  const href = `${palette.id}.html?lang=${galleryState.language}`;
  const name = galleryText(palette.name, palette.english);
  const mode = galleryText(palette.mode, {light:'Light',dark:'Dark',mixed:'Mixed'}[modeKey(palette)]);
  const concepts = galleryText(['釣魚','戶外','分析','Gaming'], ['Fishing','Outdoor','Analysis','Gaming']);
  return `<article class="palette-card" data-id="${palette.id}">
    <div class="card-top"><strong>${palette.id.toUpperCase()}</strong><span class="mode-badge">${mode}</span></div>
    <a class="preview-stage" href="${href}" target="_blank" rel="noopener" aria-label="${galleryText('開啟','Open')} ${palette.id.toUpperCase()} ${name}"><img src="${image}" alt="${palette.id.toUpperCase()} ${name} · ${galleryState.device}" loading="lazy" width="${galleryState.device === 'desktop' ? 1440 : 390}" height="${galleryState.device === 'desktop' ? 1100 : 844}"></a>
    <div class="card-body"><h2>${name}</h2><p class="english-name">${galleryText(palette.english,palette.name)}</p>
      <p class="palette-description">${galleryText(palette.description,englishDescriptions[index] || palette.english)}</p>
      <div class="swatches" aria-label="${galleryText('主題色票','Theme colours')}">${['canvas','surface','nav','primary','accent'].map(key => `<span class="swatch" style="background:${palette.tokens[key]}" title="${key} ${palette.tokens[key]}"></span>`).join('')}</div>
      ${palette.weights ? `<div class="weight-track" aria-hidden="true">${(palette.weights || []).map((weight,i) => `<span style="flex:${weight};background:${conceptColours[i]}"></span>`).join('')}</div>
      <div class="weight-labels">${(palette.weights || []).map((weight,i) => `<span>${concepts[i]}<b>${weight}%</b></span>`).join('')}</div>` : `<p class="english-name">${palette.design === "restrained" ? galleryText("深色 × 操作色比例", "Dark × accent hierarchy") : palette.design ? galleryText("遊戲 × 工具 · 造型與材質", "Game × tool · form & material") : galleryText("Light / Dark 配色探索", "Light / Dark palette study")}</p>`}
      <div class="card-actions"><a class="control open-demo" href="${href}" target="_blank" rel="noopener">${galleryText('開啟互動 Demo','Open interactive demo')} ↗</a><a class="png-link" href="${fullImage}" target="_blank" rel="noopener">${galleryText('完整截圖','Full PNG')}</a></div>
    </div>
  </article>`;
}

// 重畫比較內容並保留目前篩選在網址，方便重新開啟相同比較條件。
function renderGallery() {
  const visible = palettes.filter(palette => (galleryState.mode === 'all' || modeKey(palette) === galleryState.mode) && (galleryState.batch === 'all' || (Number(palette.id.slice(1)) <= 12 ? '1' : Number(palette.id.slice(1)) <= 22 ? '2' : Number(palette.id.slice(1)) <= 32 ? '3' : Number(palette.id.slice(1)) <= 34 ? '4' : '5') === galleryState.batch));
  document.documentElement.lang = galleryState.language === 'zh' ? 'zh-Hant' : 'en';
  document.title = galleryText('FishSniper · 39 組首頁設計比較','FishSniper · 39 home designs');
  document.getElementById('gallery-app').innerHTML = `<div class="gallery-shell">
    <header class="masthead"><div class="wordmark">FishSniper <span>DESIGN EXPLORATION / 01</span></div><button class="control" data-gallery="language">${galleryText('English','繁體中文')}</button></header>
    <div class="intro"><div><p class="eyebrow">39 DESIGNS. ONE FAMILIAR PLACE.</p><h1>${galleryText('找到想每天打開的那一款。','Find the one you’d open every day.')}</h1><p>${galleryText('相同首頁、相同資料，39 種色彩與材質方向。先比較整體感受，再開啟操作；每款都能看天氣、記錄示意魚獲及切換配色。','Same home, same content. Thirty-nine colour and material directions. Compare the feel, then explore the weather, sample catch form and palette switcher.')}</p></div>
    <div class="legend"><p>${galleryText('概念權重 · 不是畫面面積占比','Concept weights · not screen coverage')}</p>${galleryText(['釣魚','戶外','分析','Gaming'],['Fishing','Outdoor','Analysis','Gaming']).map((name,i) => `<span><i style="background:${conceptColours[i]}"></i>${name}</span>`).join('')}</div></div>
    <p><a class="control" href="?batch=5&amp;lang=${galleryState.language}&amp;device=${galleryState.device}&amp;mode=all">${galleryText("查看最新 P37–P41 →", "See latest P37–P41 →")}</a></p>
    <div class="toolbar" role="region" aria-label="${galleryText('預覽設定','Preview settings')}"><div class="segmented"><button data-gallery="desktop" aria-pressed="${galleryState.device === 'desktop'}">${galleryText('桌面','Desktop')}</button><button data-gallery="mobile" aria-pressed="${galleryState.device === 'mobile'}">${galleryText('手機','Mobile')}</button></div>
    <div class="mode-select"><label for="mode-filter">${galleryText('明暗','Appearance')}</label><select id="mode-filter" aria-label="${galleryText('篩選明暗模式','Filter appearance')}">${['all','light','mixed','dark'].map((key,i) => `<option value="${key}" ${galleryState.mode === key ? 'selected' : ''}>${galleryText(['全部模式','淺色','混合','深色'][i],['All modes','Light','Mixed','Dark'][i])}</option>`).join('')}</select></div>
    <div class="mode-select"><label for="batch-filter">${galleryText("批次","Batch")}</label><select id="batch-filter" aria-label="${galleryText("探索批次","Design batch")}">${["all","1","2","3","4","5"].map((key,i)=>`<option value="${key}" ${galleryState.batch===key?"selected":""}>${[galleryText("全部批次","All batches"),"P01–P12","P13–P22","P23–P32","P33–P34","P37–P41"][i]}</option>`).join("")}</select></div><span class="shown" role="status">${visible.length} / ${palettes.length} · ${galleryState.device === 'desktop' ? '1440 px' : '390 px'} · ${galleryText('固定示意資料','Fixed sample content')}</span></div>
    <main id="gallery" class="palette-grid" data-device="${galleryState.device}" tabindex="-1">${visible.map(paletteCard).join('')}</main>
    <footer class="gallery-footer"><span>${galleryText('先挑 2–3 款，再說說你喜歡哪個部分。','Shortlist 2–3. Tell us which parts feel right.')}</span><a href="../design-generate-guide.md">${galleryText('設計指南與色票','Design guide & colour tokens')} ↗</a><span>${galleryText('本機視覺探索 · 無服務連線','Local design study · no service connections')}</span></footer>
  </div>`;
  const url = new URL(location.href);
  Object.entries({lang:galleryState.language,device:galleryState.device,mode:galleryState.mode,batch:galleryState.batch}).forEach(([key,value]) => url.searchParams.set(key,value));
  try { history.replaceState(null,'',url); } catch { /* file:// 預覽仍可使用所有比較控制。 */ }
}

// 切換預覽尺寸或語言後，把鍵盤焦點放回剛使用的控制。
function handleGalleryClick(event) {
  const button = event.target.closest('[data-gallery]');
  if (!button) return;
  const action = button.dataset.gallery;
  if (action === 'language') galleryState.language = galleryState.language === 'zh' ? 'en' : 'zh';
  else galleryState.device = action;
  renderGallery();
  document.querySelector(`[data-gallery="${action}"]`).focus({preventScroll:true});
}

// 明暗篩選不改變候選的原始順序，避免暗示特定方案更值得選。
function handleGalleryFilter(event) {
  if (!['mode-filter','batch-filter'].includes(event.target.id)) return;
  const control = event.target.id;
  galleryState[control === 'mode-filter' ? 'mode' : 'batch'] = event.target.value;
  renderGallery();
  document.getElementById(control).focus({preventScroll:true});
}

document.addEventListener('click', handleGalleryClick);
document.addEventListener('change', handleGalleryFilter);
renderGallery();
