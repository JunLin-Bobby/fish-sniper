// 隔離 Chrome 與模擬 API，驗證正式 React 前端；不寫入遠端私人資料。
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const baseUrl=process.env.FISHSNIPER_BROWSER_URL || 'http://localhost:5173';
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true});
const ctx=await browser.newContext({permissions:['geolocation'],geolocation:{latitude:25,longitude:121},reducedMotion:'reduce',timezoneId:'America/Los_Angeles'});
const page=await ctx.newPage();page.setDefaultTimeout(5000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const owner='11111111-1111-4111-8111-111111111111';
await ctx.addInitScript(({owner})=>{localStorage.setItem('fishsniper.accessToken','test.'+btoa(JSON.stringify({sub:owner,exp:9999999999}))+'.test');localStorage.setItem('fishsniper.language','zh-TW');},{owner});
const species={id:'f1000000-0000-4000-8000-000000000001',name_zh_tw:'大嘴黑鱸',name_en:'Largemouth bass',alias_zh_tw:null,is_active:true,is_unknown:false};
let logs=Array.from({length:25},(_,i)=>({id:`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`,user_id:owner,species_id:species.id,species,fishing_method:'lure',length_cm:34,weight_g:650,notes:'測試紀錄',caught_at:new Date(Date.now()-i*3600000).toISOString(),created_at:new Date().toISOString(),updated_at:new Date().toISOString()}));
const capturedAt='2026-11-11T01:04:00+08:00';
let failDelete=false;let failPhotoDelete=false;let photoFixtures=false;let photoIds=['one','two'];let failList=false;let failWeather=false;let failPhoto=false;let creates=0;let delayed=false;let releasePost;let releaseResolve;let savedId;const requests=[];
await ctx.route('**/qa-photo/*', async route => {
  if (failPhoto) { await route.abort('failed'); return; }
  const photo = new URL(route.request().url()).pathname.split('/').at(-1);
  const [width,height] = {one:[720,400],two:[405,720],portrait:[540,720],square:[600,600]}[photo];
  await route.fulfill({
    contentType: 'image/svg+xml',
    body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#27506f"/><circle cx="50%" cy="50%" r="100" fill="#8bb398"/></svg>`,
  });
});
await ctx.route('**/api/v1/**',async route=>{const req=route.request(),u=new URL(req.url()),p=u.pathname;requests.push({p,query:u.search,method:req.method()});let data;
if((failWeather&&p.includes('/weather/hourly'))||(failList&&p==='/api/v1/catch-logs')){await route.fulfill({status:503,body:'{}',contentType:'application/json'});return;}
if(p.endsWith('/me'))data={id:owner,email:'test@example.com',google_sub:'test'};
else if(p.includes('/fish-species'))data=[species];
else if(p.includes('/weather/hourly')){const date=u.searchParams.get('date');data={date,timezone:'Asia/Taipei',source:'open_meteo',summary:{weather_code:2,temperature_min_c:21,temperature_max_c:26,precipitation_probability_max_pct:20,wind_speed_max_mps:4,wind_gusts_max_mps:7},hours:Array.from({length:24},(_,h)=>({time:`${date}T${String(h).padStart(2,'0')}:00:00+08:00`,temperature_c:24,weather_code:2,pressure_hpa:1014,precipitation_probability_pct:20,wind_speed_mps:2.4,wind_direction_deg:45,wind_gusts_mps:5,is_day:true}))};}
else if(p.includes('/photos/')&&req.method()==='DELETE'){if(failPhotoDelete){await route.fulfill({status:503,json:{}});return;}photoIds=photoIds.filter(id=>id!==p.split('/').at(-1));await route.fulfill({status:204});return;}
else if(p.endsWith('/photos'))data=photoFixtures?photoIds.map((id,i)=>({id,photo_order:i+1,width:1,height:1,url:`${baseUrl}/qa-photo/${id}`,expires_at:new Date(Date.now()+3600000).toISOString(),metadata:{captured_at:id==='two'?capturedAt:null,local_captured_at:null,latitude:null,longitude:null}})):[];
else if(p.endsWith('/resolve')){await new Promise(resolve=>{releaseResolve=resolve});data={status:'ready',log_id:savedId,retry_after_ms:0};}
else if(p.endsWith('/with-photos')){creates++;const record={...logs[0],id:'22222222-2222-4222-8222-222222222222'};record.id=`22222222-2222-4222-8222-${String(creates).padStart(12,'0')}`;savedId=record.id;logs.unshift(record);data=record;if(delayed){await new Promise(resolve=>{releasePost=resolve});await route.abort('failed');return;}}
else if(p==='/api/v1/catch-logs'){const offset=Number(u.searchParams.get('offset')||0),limit=Number(u.searchParams.get('limit')||20);const rows=u.searchParams.get('q')==='none'?[]:logs;data={items:rows.slice(offset,offset+limit),limit,offset,has_more:offset+limit<rows.length};}
else if(p.startsWith('/api/v1/catch-logs/')){const id=p.split('/')[4];if(req.method()==='DELETE'){if(failDelete){await route.fulfill({status:503,json:{}});return;}logs=logs.filter(l=>l.id!==id);await route.fulfill({status:204});return;}data=logs.find(l=>l.id===id)||logs[0];if(req.method()==='PATCH'){Object.assign(data,req.postDataJSON());}}
else data=[];
await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
});
await page.goto(baseUrl);await page.locator('.recent-list .catch-card').first().waitFor();
let count=0;
for(const lang of ['zh','en']){
 if(lang==='en')await page.locator('.language-button:visible').click();
 for(const width of [320,390,479,480,699,700,959,960,1199,1200,1440,1920]){
  await page.setViewportSize({width,height:900});
  for(const section of ['home','map','logs','gear','ai']){
   await page.locator(`.workspace-nav:visible a[href="#${section}"]`).click();
   await page.waitForTimeout(35);
   const sizes=await page.evaluate(()=>({client:innerWidth,scroll:document.documentElement.scrollWidth}));assert(sizes.scroll<=sizes.client,`${lang} ${width} ${section} ${JSON.stringify(sizes)}`);count++;
  }
 }
}
await page.setViewportSize({width:1440,height:1000});await page.locator('a[href="#home"]').first().click();await page.screenshot({path:'/tmp/fish-v22-implemented-desktop.png',fullPage:true});
const dialog=page.locator('dialog[open]');
const recentCard=page.locator('.recent-list .catch-card').first();
await recentCard.click();
await dialog.locator('.catch-section').getByText('Largemouth bass',{exact:true}).waitFor();
await dialog.getByText('No photo',{exact:true}).waitFor();
await page.keyboard.press('Escape');
assert(await recentCard.evaluate(el=>el===document.activeElement));
await page.locator('.create-catch:visible').click();await dialog.waitFor();await dialog.getByRole('combobox').first().fill('Largemouth');await page.getByRole('option').first().click();await dialog.locator('select').selectOption('lure');await dialog.getByRole('button',{name:'Save catch',exact:true}).click();await dialog.locator('.catch-section').getByText('Largemouth bass',{exact:true}).waitFor();assert.equal(creates,1);await page.keyboard.press('Escape');
await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/fish-v22-implemented-mobile.png',fullPage:true});
await page.locator('.create-catch:visible').click();await page.screenshot({path:'/tmp/fish-v22-implemented-form.png',fullPage:true});await page.keyboard.press('Escape');
await page.locator('.workspace-nav:visible a[href="#logs"]').click();await page.getByRole('searchbox').fill('none');await page.waitForTimeout(400);assert(await page.getByText('No matching catches').isVisible());assert(requests.some(r=>r.query.includes('q=none')));
// Pagination, calendar filtering, editing, and deletion preserve the same workspace.
await page.getByRole('searchbox').fill('');await page.waitForTimeout(400);
await page.getByRole('button',{name:'Next',exact:true}).click();await page.waitForTimeout(150);
assert(requests.some(r=>r.query.includes('offset=20')));
await page.getByRole('button',{name:'Last 7 days',exact:true}).click();await page.waitForTimeout(150);
assert(requests.some(r=>r.query.includes('caught_from=')&&r.query.includes('caught_before=')&&r.query.includes('offset=0')));
const firstCard = page.locator('.catch-grid .catch-card').first();
await firstCard.click();
await dialog.getByRole('button',{name:'Edit catch',exact:true}).click();
await dialog.locator('textarea').fill('cancel this edit');
await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
await dialog.locator('.catch-section').getByText('Largemouth bass',{exact:true}).waitFor();
assert.equal(await dialog.getByText('cancel this edit',{exact:true}).count(), 0);
await dialog.getByRole('button',{name:'Edit catch',exact:true}).click();
await dialog.locator('textarea').fill('edited note');await dialog.getByRole('button',{name:'Save catch',exact:true}).click();
await dialog.getByText('edited note',{exact:true}).waitFor();
await dialog.getByRole('button',{name:'Delete',exact:true}).click();await dialog.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await dialog.count(),1);
await dialog.getByRole('button',{name:'Delete',exact:true}).click();
failDelete=true;
await dialog.getByRole('button',{name:'Confirm deletion',exact:true}).click();
await dialog.getByRole('alert').waitFor();
assert(await dialog.getByText('edited note',{exact:true}).isVisible());
failDelete=false;
await dialog.getByRole('button',{name:'Confirm deletion',exact:true}).click();
await dialog.waitFor({state:'hidden'});
assert.equal(await page.evaluate(()=>document.activeElement.id), 'workspace-main');
// Language and viewport changes preserve selected files and text, with modal focus containment.
await page.locator('.create-catch:visible').click();await dialog.locator('textarea').fill('保持輸入');
await dialog.locator('input[type=file]').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aY1sAAAAASUVORK5CYII=','base64')});
await dialog.locator('.dialog-language').click();assert.equal(await dialog.locator('textarea').inputValue(),'保持輸入');assert.equal(await dialog.locator('img').count(),1);
for(const width of [320,479,480,959,960]){await page.setViewportSize({width,height:844});assert.equal(await dialog.locator('textarea').inputValue(),'保持輸入');assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));}
await dialog.locator('.dialog-language').click();
for(let i=0;i<18;i++){await page.keyboard.press('Tab');assert(await page.evaluate(()=>!!document.activeElement.closest('dialog')));}
await page.keyboard.press('Escape');assert.equal(await dialog.count(),0);
// Draft photos can be added, switched and removed without changing the form or writing to the API.
await page.locator('.create-catch:visible').click();
await dialog.locator('textarea').fill('Keep the draft');
const fileInput = dialog.locator('input[type=file]');
const fixture = file => require('node:path').join(__dirname, '../fixtures', file);
await fileInput.setInputFiles(fixture('first.jpg'));
await dialog.locator('.catch-detail-photo img').waitFor();
const chooserEvent = page.waitForEvent('filechooser');
await dialog.getByRole('button',{name:'Add photo',exact:true}).click();
await (await chooserEvent).setFiles(fixture('second.heic'));
await dialog.getByRole('button',{name:'Photo 2',pressed:true,exact:true}).waitFor();
await dialog.locator('.catch-detail-photo img').waitFor();
assert.equal(await dialog.getByRole('button',{name:'Add photo',exact:true}).count(),0);
await dialog.getByRole('button',{name:'Photo 1',exact:true}).click();
await dialog.getByRole('button',{name:'View full photo',exact:true}).click();
await dialog.getByRole('heading',{name:'Full photo',exact:true}).waitFor();
await page.keyboard.press('Escape');
assert.equal(await dialog.locator('textarea').inputValue(),'Keep the draft');
await page.setViewportSize({width:390,height:844});
await dialog.locator('.dialog-content').evaluate(el=>el.scrollTop=0);
await page.screenshot({path:'/tmp/fish-v22-photo-form.png'});
await dialog.getByRole('button',{name:'Remove photo',exact:true}).click();
await dialog.getByRole('button',{name:'Add photo',exact:true}).waitFor();
await dialog.getByRole('button',{name:'Remove photo',exact:true}).click();
await dialog.getByRole('button',{name:'Add photo',exact:true}).waitFor();
assert.equal(await dialog.locator('.catch-photo-thumbnails').count(),0);
assert.equal(await dialog.locator('textarea').inputValue(),'Keep the draft');
await page.keyboard.press('Escape');
// Detail charts reuse the already loaded forecast and retain date selection.
await page.locator('.workspace-nav:visible a[href="#home"]').click();
const weatherRequests=requests.filter(r=>r.p.includes('/weather/hourly')).length;
await page.locator('.weather-more').click();assert.equal(await dialog.locator('thead th').count(),25);
const weatherViewport = page.viewportSize();
await page.setViewportSize({width:320,height:720});
const tableRegion = dialog.locator('[role="region"][tabindex="0"]');
assert(await tableRegion.evaluate(region => {
  const secondHour = region.querySelector('thead th:nth-child(3)');
  return secondHour.getBoundingClientRect().right <= region.getBoundingClientRect().right;
}), '320px shows the metric and two full hours');
await page.setViewportSize(weatherViewport);
await dialog.locator('summary').last().click();await page.waitForTimeout(100);assert.equal(requests.filter(r=>r.p.includes('/weather/hourly')).length,weatherRequests);
await page.keyboard.press('Escape');
// POST is locked; uncertain completion can be hidden and late success must not open a modal.
delayed=true;await page.locator('.create-catch:visible').click();await dialog.getByRole('combobox').first().fill('Largemouth');await page.getByRole('option').first().click();await dialog.locator('select').selectOption('lure');await dialog.getByRole('button',{name:'Save catch',exact:true}).click();
await page.waitForTimeout(100);await page.keyboard.press('Escape');assert.equal(await dialog.count(),1);assert(await dialog.getByRole('button',{name:'Close',exact:true}).isDisabled());
releasePost();await dialog.getByRole('button',{name:'Hide progress',exact:true}).waitFor();await dialog.getByRole('button',{name:'Hide progress',exact:true}).click();
await page.locator('.workspace-nav:visible a[href="#gear"]').click();assert(await page.locator('.create-catch:visible').isDisabled());
await page.waitForFunction(()=>document.querySelector('.submission-notice'));releaseResolve();await page.getByRole('button',{name:'View catch',exact:true}).waitFor();assert.equal(new URL(page.url()).hash,'#gear');assert.equal(await dialog.count(),0);assert.equal(creates,2);
const viewCatch = page.getByRole('button',{name:'View catch',exact:true});
await viewCatch.click();
await dialog.locator('.catch-section').getByText('Largemouth bass',{exact:true}).waitFor();
await page.keyboard.press('Escape');
assert(await viewCatch.evaluate(el=>el===document.activeElement));
// Legacy hashes and browser history resolve to a real workspace.
await page.evaluate(()=>{location.hash='spots'});await page.waitForTimeout(100);assert.equal(new URL(page.url()).hash,'#map');
await page.locator('.workspace-nav:visible a[href="#logs"]').click();await page.goBack();assert.equal(new URL(page.url()).hash,'#map');await page.goForward();assert.equal(new URL(page.url()).hash,'#logs');
// Failed list data has a retry state rather than an empty-state claim.
failList=true;await page.getByRole('searchbox').fill('error');await page.getByRole('alert').waitFor();
failList=false;await page.getByRole('button',{name:'Try again',exact:true}).click();await page.locator('.catch-grid .catch-card').first().waitFor();
// 以跨日時區、直式照片與長備註檢查詳情的實際閱讀流程。
const opener = page.locator('.catch-grid .catch-card').first();
logs[0].notes = 'Long catch note. '.repeat(100);
logs[0].species = { ...species, name_en:'Largemouth bass with a long name for the detail layout', name_zh_tw:'用於詳情版面測試的長名稱大嘴黑鱸' };
photoFixtures = true;
failPhoto = true;
await opener.click();
await dialog.getByText('Photo unavailable',{exact:true}).waitFor();
failPhoto = false;
await dialog.getByRole('button',{name:'Try again',exact:true}).click();
const mainPhoto = dialog.locator('.catch-detail-photo img');
// 以內容座標量測資訊卡，排除鍵盤聚焦與點擊帶來的捲動差異。
const photoLayout = () => dialog.evaluate(el => {
  const body = el.querySelector('.dialog-content');
  const {width,height} = el.querySelector('.catch-detail-photo').getBoundingClientRect();
  const top = el.querySelector('.catch-sections').getBoundingClientRect().top;
  return {width,height,top:Math.round(top-body.getBoundingClientRect().top+body.scrollTop)};
});
await mainPhoto.waitFor();
const horizontalLayout = await photoLayout();
assert((await mainPhoto.getAttribute('src')).endsWith('/one'));
await dialog.getByRole('button',{name:'Photo 2',exact:true}).focus();
await page.keyboard.press('Enter');
await dialog.getByRole('button',{name:'Photo 2',exact:true,pressed:true}).waitFor();
await page.waitForFunction(()=>document.querySelector('.catch-detail-photo img')?.naturalHeight === 720);
assert.equal(await mainPhoto.evaluate(el=>getComputedStyle(el).objectFit), 'cover');
assert.deepEqual(await photoLayout(),horizontalLayout);
assert(Math.abs(horizontalLayout.height/horizontalLayout.width-4/3)<.01);
const photoEntry = dialog.getByRole('button',{name:'View full photo'});
await photoEntry.focus();
await dialog.locator('.dialog-content').evaluate(el=>{el.scrollTop=180});
const scrollBefore = await dialog.locator('.dialog-content').evaluate(el=>el.scrollTop);
await page.keyboard.press('Enter');
await dialog.getByRole('heading',{name:'Full photo',exact:true}).waitFor();
assert.equal(await page.locator('dialog[open]').count(),1);
assert(await dialog.locator('.catch-detail-full-photo img').evaluate(el=>Math.abs(el.clientWidth/el.clientHeight-405/720)<.01));
await dialog.locator('.dialog-language').click();
await dialog.getByRole('heading',{name:'完整照片',exact:true}).waitFor();
await page.keyboard.press('Escape');
await dialog.getByRole('heading',{name:'漁獲詳情',exact:true}).waitFor();
assert.equal(await dialog.locator('.dialog-content').evaluate(el=>el.scrollTop),scrollBefore);
assert(await dialog.getByRole('button',{name:'查看完整照片'}).evaluate(el=>el===document.activeElement));
assert((await mainPhoto.getAttribute('src')).endsWith('/two'));
await dialog.locator('.dialog-language').click();

for (const language of ['en','zh-TW']) {
  if (language === 'zh-TW') await dialog.locator('.dialog-language').click();
  for (const width of [320,390,400,480,1440]) {
    await page.setViewportSize({width,height:844});
    const position = await dialog.evaluate(el => {
      const body = el.querySelector('.dialog-content');
      const header = el.querySelector('.dialog-heading');
      const footer = el.querySelector('.dialog-footer');
      body.scrollTop = 0;
      const start = [header.getBoundingClientRect().top,footer.getBoundingClientRect().bottom];
      body.scrollTop = body.scrollHeight;
      const end = [header.getBoundingClientRect().top,footer.getBoundingClientRect().bottom];
      const grid = el.querySelector('.catch-field-pair');
      const photo = el.querySelector('.catch-detail-photo');
      return { start, end, scrolled:body.scrollTop>0, fits:el.scrollWidth<=el.clientWidth && body.scrollWidth<=body.clientWidth,
        width:el.clientWidth, columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length,
        ratio:photo.clientHeight/photo.clientWidth };

    });
    assert.deepEqual(position.start, position.end);
    assert(position.scrolled && position.fits, `${language} ${width}px detail`);
    assert(position.width<=(width>=480?420:width));
    assert.equal(position.columns,width===320?1:2);
    assert(Math.abs(position.ratio-4/3)<.01);
    assert((await mainPhoto.getAttribute('src')).endsWith('/two'));
  }
}
await dialog.locator('.dialog-language').click();
await dialog.locator('.catch-photo-options summary').click();
await dialog.getByRole('button',{name:'Use this photo time as catch time',exact:true}).click();
await page.waitForFunction(value=>document.querySelector('.catch-values time')?.dateTime===value,capturedAt);
assert.match(await dialog.locator('.catch-values time').first().textContent(), /Nov 10, 2026/);
assert.match(await dialog.locator('.catch-values time').last().textContent(), /PST/);
assert((await mainPhoto.getAttribute('src')).endsWith('/two'));

// 單張刪除保留確認目標，失敗重試後同步首張縮圖。
await dialog.getByRole('button',{name:'Photo 1',exact:true}).click();
const deletePhoto = dialog.getByRole('button',{name:'Delete photo',exact:true});
const confirmPhoto = dialog.getByRole('button',{name:'Confirm deletion',exact:true});
await deletePhoto.click();
await dialog.locator('.catch-photo-confirm').getByRole('button',{name:'Cancel',exact:true}).click();
assert.equal(photoIds.length,2);
await deletePhoto.click();
failPhotoDelete = true;
await confirmPhoto.click();
await dialog.getByRole('alert').waitFor();
assert.equal(photoIds.length,2);
failPhotoDelete = false;
await confirmPhoto.click();
await page.waitForFunction(()=>document.querySelector('.catch-detail-photo img')?.src.endsWith('/two'));
assert.deepEqual(photoIds,['two']);
assert.equal(await dialog.getByRole('button',{name:'Photo 2',exact:true}).count(),0);
await page.keyboard.press('Escape');
await dialog.waitFor({state:'hidden'});
assert(await opener.evaluate(el=>el===document.activeElement));
await page.waitForFunction(()=>document.querySelector('.catch-grid .catch-thumbnail img')?.src.endsWith('/two'));
await opener.click();
await dialog.getByRole('button',{name:'Edit catch',exact:true}).click();
await dialog.getByRole('button',{name:'Delete photo',exact:true}).waitFor();
assert.equal(await dialog.locator('input[type=file]').count(),0);
await dialog.locator('textarea').fill('Keep unsaved edit');
await deletePhoto.click();
await dialog.getByText('Delete this photo now? Cancelling the edit will not restore it.',{exact:true}).waitFor();
await dialog.locator('.catch-photo-confirm').getByRole('button',{name:'Cancel',exact:true}).click();
assert.deepEqual(photoIds,['two']);
await deletePhoto.click();
await confirmPhoto.click();
await dialog.getByText('No photo',{exact:true}).waitFor();
assert.deepEqual(photoIds,[]);
assert.equal(await dialog.locator('textarea').inputValue(),'Keep unsaved edit');
await dialog.locator('.dialog-footer').getByRole('button',{name:'Cancel',exact:true}).click();
await dialog.getByRole('heading',{name:'Catch details',exact:true}).waitFor();
await dialog.getByText('No photo',{exact:true}).waitFor();
await page.keyboard.press('Escape');
Object.assign(logs[0], {species:null,species_id:null,length_cm:null,weight_g:null,fishing_method:null,notes:null});
await opener.click();
await dialog.locator('.catch-section').getByText('Species not recorded',{exact:true}).waitFor();
assert.equal(await dialog.getByText('Not recorded',{exact:true}).count(),7);
await page.keyboard.press('Escape');
photoIds=['portrait','square'];
await opener.click();
await page.waitForFunction(()=>document.querySelector('.catch-detail-photo img')?.naturalWidth===540);
const portraitLayout = await photoLayout();
await dialog.getByRole('button',{name:'Photo 2',exact:true}).click();
await page.waitForFunction(()=>document.querySelector('.catch-detail-photo img')?.naturalWidth===600);
assert.deepEqual(await photoLayout(),portraitLayout);
await page.keyboard.press('Escape');
// Weather failure is isolated and can be retried without affecting global create.
await page.locator('.workspace-nav:visible a[href="#home"]').click();await page.locator('.weather-more').click();failWeather=true;
await dialog.locator('[role=group] button').nth(1).click();await dialog.getByRole('button',{name:'Retry',exact:true}).waitFor();failWeather=false;await dialog.getByRole('button',{name:'Retry',exact:true}).click();await dialog.locator('table').waitFor();for(const width of [320,390,480,1440]){await page.setViewportSize({width,height:844});assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));}await page.keyboard.press('Escape');assert(await page.locator('.create-catch:visible').isEnabled());
assert.deepEqual(errors,[]);console.log(JSON.stringify({layouts:count,creates,errors,requests:requests.length}));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
