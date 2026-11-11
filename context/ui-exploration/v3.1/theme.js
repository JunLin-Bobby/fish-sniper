/* V3：Night Ops。黑綠點陣視覺；所有狀態與回覆仍為本機示意。 */
Object.assign(words.zh, {
  greeting:'讀懂水域，累積你的優勢。',greetingSub:'天氣、足跡、裝備。讓每一次出釣都有自己的依據。',
  adviceLabel:'戰術簡報 / AI 示意',adviceTitle:'鎖定結構。<br>放慢你的節奏。',adviceEmptyTitle:'第一筆紀錄，<br>就是你的起點。',
  watersTitle:'你的私人水域',recent:'近期魚獲紀錄',discuss:'進入戰情室',
  footer:'V3.1 / NIGHT WATERS · LOCAL PROTOTYPE',issue:'個人釣魚策略終端',
  demoMode:'示意模式',loadout:'目前裝備組合',gearAction:'查看裝備',mapAction:'開啟私人水域',
  fieldNote:'經驗不會重置。',fieldNoteText:'記下位置、釣法與現場觀察，把零散的魚獲連成自己的策略。',
  contextLink:'參考資料',dataSample:'示意數據，非即時監測',compare:'切換設計版本',
  pixelView:'點陣水域示意，非真實地圖',openFile:'開啟紀錄',privateSignal:'PRIVATE / 只有你',
  toMap:'查閱水域紀錄',dateLabel:'示意日期',
});
Object.assign(words.en, {
  greeting:'Read the water. Build your edge.',greetingSub:'Conditions. Catches. Tackle. Every trip starts with your own context.',
  adviceLabel:'TACTICAL BRIEF / AI CONCEPT',adviceTitle:'Find the cover.<br>Control the pace.',adviceEmptyTitle:'Your first record.<br>Your starting point.',
  watersTitle:'Your private waters',recent:'Recent catch records',discuss:'Enter strategy room',
  footer:'V3.1 / NIGHT WATERS · LOCAL PROTOTYPE',issue:'PERSONAL FISHING STRATEGY TERMINAL',
  demoMode:'DEMO MODE',loadout:'CURRENT LOADOUT',gearAction:'View equipment',mapAction:'Open private waters',
  fieldNote:'Experience stays with you.',fieldNoteText:'Record the location, method and what you noticed. Turn individual catches into your own perspective.',
  contextLink:'REFERENCE DATA',dataSample:'Sample data, not live monitoring',compare:'Switch design version',
  pixelView:'Pixel water schematic, not a geographic map',openFile:'Open record',privateSignal:'PRIVATE / ONLY YOU',
  toMap:'Review water records',dateLabel:'SAMPLE DATE',
});

// 小尺寸魚形像素標誌只用 SVG 方塊繪製，不影響正文的可讀性。
function pixelFish(){
  const grid=['0000011111000000','0011111111110000','0111111111011000','1111111111111101','0011111111111111','1111111111111101','0111111111110000','0000111100000000'];
  return `<svg class="pixel-fish" viewBox="0 0 64 32" shape-rendering="crispEdges" aria-hidden="true">${grid.map((row,y)=>[...row].map((cell,x)=>cell==='1'?`<rect x="${x*4}" y="${y*4}" width="4" height="4" fill="currentColor"/>`:'').join('')).join('')}</svg>`;
}

// 以規則格點生成虛構水域紋理，視覺元素不表示感測結果或成功率。
function pixelLandscape(index=0){
  let cells='';
  for(let y=0;y<30;y++)for(let x=0;x<60;x++){
    const center=28+Math.sin(y*.18+index*.65)*9;
    const distance=Math.abs(x-center);
    let color=distance<7?'#0c342f':distance<9?'#1d5c43':'#071322';
    if(distance<7&&(x+y*7)%11===0)color='#237c5c';
    if(distance>=9&&(x*7+y*11)%17===0)color='#19492f';
    if(distance>=9&&(x*3+y*5)%29===0)color='#103327';
    if(color!=='#071322')cells+=`<rect x="${x*10}" y="${y*10}" width="9" height="9" fill="${color}"/>`;
  }
  return `<svg class="pixel-landscape" viewBox="0 0 600 300" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" role="img" aria-label="${t('pixelView')}"><rect width="600" height="300" fill="#071322"/><g>${cells}</g><g fill="#3dff8a"><rect x="214" y="90" width="8" height="8"/><rect x="210" y="94" width="16" height="4"/><rect x="394" y="194" width="6" height="6"/></g><g stroke="#3dff8a" stroke-width="1" fill="none" opacity=".4"><rect x="200" y="80" width="36" height="36"/><path d="M187 98h-9m76 0h-9M218 67v-9m0 77v-9"/></g><path d="M40 230h100v-40h55v-45h60" fill="none" stroke="#8ab9a1" stroke-width="1" stroke-dasharray="3 5" opacity=".4"/></svg>`;
}

// 使用窄側欄與狀態列；不把示意狀態標成真實服務 online。
render = function renderNight(){
  document.documentElement.lang=state.language==='zh'?'zh-Hant':'en';
  document.title=`FishSniper · ${t(state.view)} · Night Waters v3.1`;
  document.body.dataset.view=state.view;
  document.getElementById('app').innerHTML=`<aside class="ops-rail"><a class="ops-mark" href="#home" aria-label="FishSniper">${pixelFish()}<small>FS / 3.1</small></a><nav class="ops-navigation" aria-label="${t('workspace')}">${navigation()}</nav><div class="rail-bottom"><span class="rail-square"></span><span>${t('demoMode')}</span>${icon('lock')}</div></aside>
    <div class="ops-shell"><header class="ops-header"><a href="#home" class="ops-brand">${pixelFish()}<span>FISH<span>SNIPER</span><small>NIGHT WATERS / PERSONAL INTELLIGENCE</small></span></a><div class="ops-breadcrumb"><span>//</span> ${t(state.view)}</div><div class="top-actions"><button class="lang" data-action="language" aria-label="${state.language==='zh'?'Switch to English':'切換為繁體中文'}">${state.language==='zh'?'EN':'中文'}</button><button class="btn primary" data-action="new-catch" aria-label="${t('record')}">${icon('plus')}<span>${t('record')}</span></button></div></header>
    <div class="ops-status"><span><i class="status-square"></i>${t('demoMode')} <span class="status-description">/ ${t('dataSample')}</span></span><div class="row status-controls"><label class="scenario" data-short="${t('newShort')}"><input id="empty-toggle" type="checkbox" aria-label="${t('newAccount')}" ${state.empty?'checked':''}><span>${t('newAccount')}</span></label><nav class="variant-links" aria-label="${t('compare')}"><a href="../v1.1/fieldwork.html">V1.1</a><a href="../v3/index.html">V3</a><a href="index.html" aria-current="page">V3.1</a></nav></div></div>
    <main id="main" tabindex="-1"><div class="page">${renderPage()}</div><footer class="footer"><span>${t('footer')}</span><span>${t('footerNote')}</span><span class="row">${icon('lock')}${t('private')}</span></footer></main></div>
    <nav class="bottom-nav" aria-label="${t('workspace')}">${navigation(true)}</nav>`;
  syncPondScene();
};

// 相同資訊層級以戰術簡報與天氣儀表呈現，而非製造沒有依據的評分。
homePage = function nightHome(){
  const list=visibleCatches();
  const selected=visibleGears().find(gear=>gear.id===state.gear)||visibleGears()[0];
  return `<div class="ops-intro"><div><div class="eyebrow"><span class="index-label">00</span>${t('issue')}</div><h1>${t('greeting')}</h1><p>${t('greetingSub')}</p></div><div class="ops-date"><span>${t('dateLabel')}</span><strong>11<span>/</span>02</strong><small>2026 // MONDAY</small></div></div>
    <div class="ops-overview"><section class="ops-brief panel"><div class="brief-topline"><span>${icon('ai')}${t('adviceLabel')}</span><span class="mono">BRIEF_001</span></div><div class="brief-art">${pixelLandscape(0)}</div><div class="brief-copy"><span class="micro-label">PATTERN → PRACTICE</span><h2>${t(list.length?'adviceTitle':'adviceEmptyTitle')}</h2><p>${t(list.length?'adviceText':'adviceEmptyText')}</p><div class="brief-evidence">${t(list.length?'evidence':'noEvidence')}</div><div class="row wrap"><button class="btn primary" data-action="discuss-advice">${t('discuss')}${icon('arrow')}</button>${list.length?`<button class="text-link" data-action="basis">${t('basis')}${icon('plus')}</button>`:''}</div></div><div class="brief-bottom"><span>${t('privateSignal')}</span><span>${t('pixelView')}</span></div></section>${nightWeather()}</div>
    <section class="ops-waters"><div class="section-head"><div class="ops-section-title"><span class="section-number">01</span><div><div class="section-kicker">PERSONAL ATLAS</div><h2>${t('watersTitle')}</h2></div></div><div class="row"><a class="text-link" href="#map">${t('mapAction')}${icon('arrow')}</a>${list.length?`<div class="arrow-controls"><button class="btn icon-only" data-action="water-prev" aria-label="${t('prev')}">${icon('left')}</button><button class="btn icon-only" data-action="water-next" aria-label="${t('next')}">${icon('right')}</button></div>`:''}</div></div>${list.some(record=>record.water!=='')?`<div id="water-strip" class="water-strip">${waters.map(waterCard).join('')}</div>`:emptyPanel('noWaters','noWatersText')}</section>
    <div class="ops-bottom"><section class="ops-log-panel"><div class="section-head"><div class="ops-section-title"><span class="section-number">02</span><div><div class="section-kicker">CATCH ARCHIVE</div><h2>${t('recent')}</h2></div></div><a class="text-link" href="#logs">${t('allLogs')}${icon('arrow')}</a></div>${list.length?list.slice(0,3).map(recentRow).join(''):emptyPanel('noRecords','noRecordsText')}</section><aside class="ops-loadout panel"><div class="row spread"><span class="eyebrow">03 / ${t('loadout')}</span>${icon('gear')}</div><div class="gear-art">${gearArt()}</div><h2>${selected?escapeHtml(localized(selected.name)):t('gearAddTitle')}</h2><p>${selected?escapeHtml(selected.rod)+' · '+escapeHtml(selected.line):t('gearAddText')}</p><div class="row spread"><a href="#gear" class="text-link">${t('gearAction')}${icon('arrow')}</a>${selected?`<button class="btn ghost" data-action="discuss-gear" data-id="${selected.id}">${icon('ai')}${t('useGear')}</button>`:''}</div></aside></div>`;
};

// 保留可核對的數值與單位；點陣條形只作裝飾，不假裝更新訊號。
function nightWeather(){return `<section class="ops-weather panel"><div class="row spread"><span class="eyebrow">WEATHER / ${t('forecast')}</span>${icon('sun')}</div><button class="location-button" data-action="location">${icon('pin')}${waterName(state.water)}${icon('right')}</button><div class="ops-temperature"><strong class="mono">24<span>°</span></strong><div>${t('overcast')}<small>21° — 26° C</small></div></div><div class="ops-weather-metrics"><div><span>${t('rain')}</span><strong>20<span>%</span></strong></div><div><span>${t('wind')}</span><strong>2.4 <span>m/s</span></strong></div><div><span>${t('pressure')}</span><strong>1014 <span>hPa</span></strong></div></div><button class="text-link" data-action="weather">${t('hourly')}${icon('arrow')}</button><small class="weather-source">${t('weatherSource')}</small></section>`;}

// 每張水域卡使用像素底圖；紀錄數與同一份示意資料同步。
waterCard = function nightWater(water,index){
  const records=visibleCatches().filter(record=>record.water!==''&&Number(record.water)===index);
  if(!records.length)return '';
  return `<button class="water-card" data-action="open-water" data-id="${index}"><div class="water-art">${pixelLandscape(index)}<span class="water-number">SECTOR_0${index+1}</span><span class="water-tag">${localized(water.kind)}</span><span class="pixel-map-label">SCHEMATIC</span></div><div class="water-info"><div class="row spread"><h3>${waterName(index)}</h3>${icon('arrow')}</div><p><span class="mono">0${records.length}</span> ${t('records')} <span class="muted">// ${records[0].date.slice(5).replace('-','.')}</span></p></div></button>`;
};

// 魚獲插畫轉為像素風占位，但仍明確不是照片。
fishArt = function nightFishArt(){return `<div class="pixel-catch" role="img" aria-label="${t('illustration')}">${pixelFish()}<span>SPECIMEN / DEMO</span></div>`;};

// 概覽以外的地圖、表單等沿用成熟互動，只對 SVG 的色彩重新著色。
const baseMapPage=mapPage;
mapPage = function nightMap(){return baseMapPage().replaceAll('#e3e5d5','#071322').replaceAll('#bcc7a7','#284336').replaceAll('#c3d2bc','#133e31').replaceAll('#9dbbb1','#0d2c2a').replaceAll('#e1ebe0','#3dff8a').replaceAll('#fffdf1','#1f4935').replaceAll('#c8b99a','#3dff8a').replaceAll('#82966d','#296d43').replaceAll('#7d9177','#80b49a');};
const baseGearArt=gearArt;
gearArt = function nightGear(){return baseGearArt().replaceAll('#55674a','#82b49b').replaceAll('#a68a61','#3dff8a').replaceAll('#6f795c','#497860').replaceAll('#b2b69c','#10291e').replaceAll('#938561','#5b8b73').replaceAll('#b94724','#3dff8a');};
const baseMiniChart=miniChart;
miniChart = function nightChart(pressure){return baseMiniChart(pressure).replaceAll('#dddfd4','#20352e').replaceAll('#709a9e','#38d6ff').replaceAll('#c68b48','#fbbf24').replaceAll('#54838a','#38d6ff').replaceAll('#ba753b','#fbbf24');};

handleNavigation();
