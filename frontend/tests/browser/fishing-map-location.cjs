// 本機 Chrome 使用合成照片與模擬 API，驗證定位授權、相機距離和照片選點。
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const baseUrl = process.env.FISHSNIPER_BROWSER_URL || 'http://127.0.0.1:5187'
const owner = '11111111-1111-4111-8111-111111111111'
const species = { id: 'f1000000-0000-4000-8000-000000000001', name_en: 'Largemouth bass',
  name_zh_tw: '大嘴黑鱸', alias_zh_tw: null, is_active: true, is_unknown: false }
const style = { version: 8, sources: {}, layers: [
  { id: 'background', type: 'background', paint: { 'background-color': '#18384e' } },
] }

// 以請求四邊界近似計算中心與橫向地理距離。
function viewport(query) {
  const west = Number(query.get('west')), east = Number(query.get('east'))
  const latitude = (Number(query.get('south')) + Number(query.get('north'))) / 2
  return { latitude, longitude: (west + east) / 2,
    meters: (east - west) * 111319.490793 * Math.cos(latitude * Math.PI / 180) }
}

;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
    await context.addInitScript(({ owner }) => {
      localStorage.setItem('fishsniper.accessToken', 'test.' + btoa(JSON.stringify({ sub: owner, exp: 9999999999 })) + '.test')
      localStorage.setItem('fishsniper.language', 'en')
      const permission = new EventTarget()
      permission.state = sessionStorage.getItem('qa.permission') || 'prompt'
      const pending = []
      window.geoTest = {
        calls: 0,
        respond(latitude = 25, longitude = 121, accuracy = 20) {
          for (const callbacks of pending.splice(0)) callbacks.success({ coords: { latitude, longitude, accuracy } })
        },
        reject(code) {
          for (const callbacks of pending.splice(0)) callbacks.failure({ code })
        },
        permission(state) { permission.state = state; permission.dispatchEvent(new Event('change')) },
      }
      Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {
        getCurrentPosition(success, failure) {
          window.geoTest.calls++
          if (permission.state === 'throws') throw new Error('Position unavailable')
          pending.push({ success, failure })
        },
      } })
      if (permission.state === 'unsupported') Object.defineProperty(navigator, 'geolocation', { value: undefined })
      Object.defineProperty(navigator.permissions, 'query', { configurable: true, value: async () => {
        if (permission.state === 'query-unavailable') throw new Error('Permission query unavailable')
        return permission
      } })
    }, { owner })
    const views = []
    const apiRequests = []
    let mapRequests = 0
    let saved = null
    await context.route(/https:\/\/[^/]*mapbox\.com\//, route => {
      mapRequests++
      return route.fulfill({ json: new URL(route.request().url()).pathname.startsWith('/styles/v1/') ? style : {} })
    })
    await context.route('**/api/v1/**', async route => {
      const request = route.request(), url = new URL(request.url()), name = url.pathname
      apiRequests.push(name)
      let result = []
      if (name.endsWith('/me')) result = { id: owner, email: 'test@example.com', google_sub: 'test' }
      else if (name.endsWith('/fish-species')) result = [species]
      else if (name.endsWith('/map-markers')) {
        views.push(viewport(url.searchParams))
        result = { items: [], limit: 100, offset: 0, has_more: false }
      } else if (name.endsWith('/locations/search')) {
        result = [{ name: 'Test City', latitude: 35, longitude: 139, country: 'Japan', region: 'Test' }]
      } else if (name.endsWith('/with-photos')) {
        const input = JSON.parse(request.postData().match(/name="payload"\r\n\r\n([^\r\n]*)/)[1])
        saved = { ...input, species, id: '22222222-2222-4222-8222-222222222222', user_id: owner,
          created_at: '2026-11-17T12:00:00Z', updated_at: '2026-11-17T12:00:00Z' }
        return route.fulfill({ status: 201, json: saved })
      } else if (name.endsWith('/photos')) result = []
      else if (name.endsWith('/catch-logs')) result = { items: saved ? [saved] : [], limit: 20, offset: 0, has_more: false }
      else if (saved && name.endsWith(saved.id)) result = saved
      else return route.fulfill({ status: 503, json: {} })
      return route.fulfill({ json: result })
    })
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(baseUrl + '/#map')
    await page.getByRole('button', { name: 'Get my location', exact: true }).waitFor()
    assert.equal(await page.evaluate(() => window.geoTest.calls), 0)
    assert.equal(await page.locator('canvas.mapboxgl-canvas').count(), 0)
    assert.equal(mapRequests, 0)
    assert(!apiRequests.some(name => name.endsWith('/map-markers')))
    await page.screenshot({ path: '/tmp/fish-map-qa/location-fog.png' })
    await page.getByRole('button', { name: 'Get my location', exact: true }).click()
    await page.getByRole('button', { name: 'Getting your location…', exact: true }).waitFor()
    assert.equal(await page.evaluate(() => window.geoTest.calls), 1)
    await page.evaluate(() => window.geoTest.respond())
    await page.locator('.fishing-map-tools').waitFor()
    await page.getByText('No catch locations in this view.', { exact: false }).waitFor()
    assert(Math.abs(views.at(-1).longitude - 121) < .001)
    assert(Math.abs(views.at(-1).meters - 5000) < 100)
    for (const width of [320, 440]) {
      await page.setViewportSize({ width, height: 844 })
      await page.getByRole('button', { name: 'My location', exact: true }).click()
      await page.evaluate(() => window.geoTest.respond())
      await page.waitForTimeout(80)
      assert(Math.abs(views.at(-1).meters - 5000) < 100)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    await page.getByRole('button', { name: 'My location', exact: true }).click()
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
    await page.waitForTimeout(200)
    const beforeLatePosition = views.at(-1).longitude
    await page.evaluate(() => window.geoTest.respond(40, -80))
    await page.waitForTimeout(100)
    assert.equal(views.at(-1).longitude, beforeLatePosition)

    // 有照片 GPS 時略過定位入口，取消與換圖保留手動確認的位置。
    await page.locator('.create-catch:visible').click()
    const dialog = page.locator('dialog[open]')
    await dialog.getByRole('combobox').first().fill('Largemouth')
    await dialog.getByRole('option').first().click()
    await dialog.locator('select').selectOption('lure')
    await dialog.locator('textarea').fill('retained form')
    await dialog.locator('input[type=file]').setInputFiles(path.join(__dirname, '../fixtures/gps-no-time.jpg'))
    const chooseLocation = dialog.getByRole('button', { name: 'Choose catch location' })
    await chooseLocation.scrollIntoViewIfNeeded()
    const scrollTop = await dialog.locator('.dialog-content').evaluate(el => el.scrollTop)
    await chooseLocation.click()
    await dialog.getByText('Pin suggested from the first photo. Confirm or move it.').waitFor()
    await dialog.getByRole('button', { name: 'Use map center' }).waitFor()
    assert.match(await dialog.locator('.fishing-map-coordinates:visible').textContent(), /-25.05000.*-121.50000/)
    await page.keyboard.press('Escape')
    assert.equal(await dialog.locator('textarea').inputValue(), 'retained form')
    assert.equal(await dialog.locator('.dialog-content').evaluate(el => el.scrollTop), scrollTop)
    assert(await chooseLocation.evaluate(el => el === document.activeElement))
    await dialog.getByRole('button', { name: 'Choose catch location' }).click()
    await dialog.getByRole('button', { name: 'Confirm location' }).click()
    await dialog.locator('input[type=file]').setInputFiles(path.join(__dirname, '../fixtures/no-time.png'))
    await dialog.getByRole('button', { name: 'Remove photo', exact: true }).click()
    await dialog.getByText('Location set', { exact: true }).waitFor()
    await dialog.getByRole('button', { name: 'Save catch', exact: true }).click()
    await dialog.getByRole('button', { name: 'Show on map' }).waitFor()
    assert.deepEqual(saved.location, { latitude: -25.05, longitude: -121.5 })
    await dialog.getByRole('button', { name: 'Show on map' }).click()
    await page.waitForTimeout(150)
    assert(Math.abs(views.at(-1).meters - 1000) < 100)
    assert(Math.abs(views.at(-1).longitude + 121.5) < .001)

    // 拒絕授權後可恢復相同帳號的視野；清空暫存則改走既有城市搜尋。
    await page.reload()
    await page.getByRole('button', { name: 'Get my location', exact: true }).click()
    await page.evaluate(() => window.geoTest.reject(1))
    await page.getByText('Location access is blocked.', { exact: false }).waitFor()
    await page.getByRole('button', { name: 'Skip, browse manually' }).click()
    await page.getByRole('button', { name: 'My location', exact: true }).waitFor()
    await page.evaluate(() => sessionStorage.clear())
    await page.reload()
    await page.getByRole('button', { name: 'Get my location', exact: true }).click()
    await page.getByRole('button', { name: 'Skip, browse manually' }).click()
    await page.getByRole('searchbox').fill('Test City')
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await page.getByRole('button', { name: /Test City/ }).click()
    await page.locator('canvas.mapboxgl-canvas').waitFor()
    await page.evaluate(() => window.geoTest.respond(55, 20))
    await page.getByRole('button', { name: 'My location', exact: true }).waitFor()
    await page.waitForTimeout(150)
    assert(Math.abs(views.at(-1).longitude - 139) < .001)
    await page.screenshot({ path: '/tmp/fish-map-qa/location-manual.png' })
    // 已授權會自動取得一次位置。大誤差需完整顯示，無權限 API 也可手動觸發。
    await page.evaluate(() => sessionStorage.setItem('qa.permission', 'granted'))
    await page.reload()
    await page.waitForFunction(() => window.geoTest.calls === 1)
    await page.evaluate(() => window.geoTest.respond(25, 121, 20000))
    await page.locator('.fishing-map-tools').waitFor()
    await page.getByText('No catch locations in this view.', { exact: false }).waitFor()
    assert(views.at(-1).meters > 40000)
    for (const [state, code, message] of [
      ['prompt', 3, 'Getting your location timed out.'],
      ['prompt', 2, 'Your location is unavailable.'],
      ['denied', null, 'Location access is blocked.'],
      ['unsupported', null, 'Location is unavailable in this browser.'],
      ['throws', true, 'Your location is unavailable.'],
    ]) {
      await page.evaluate(state => sessionStorage.setItem('qa.permission', state), state)
      await page.reload()
      if (code) {
        await page.getByRole('button', { name: 'Get my location', exact: true }).click()
        if (code !== true) await page.evaluate(code => window.geoTest.reject(code), code)
      }
      await page.getByText(message, { exact: false }).waitFor()
      assert.equal(await page.locator('canvas.mapboxgl-canvas').count(), 0)
      assert(await page.getByRole('button', { name: 'Skip, browse manually' }).isEnabled())
    }
    await page.evaluate(() => sessionStorage.setItem('qa.permission', 'query-unavailable'))
    await page.reload()
    await page.getByRole('button', { name: 'Get my location', exact: true }).click()
    await page.evaluate(() => window.geoTest.respond())
    await page.locator('.fishing-map-tools').waitFor()
    assert.deepEqual(errors, [])
    console.log('Passed fog, shared permission, 5 km mobile camera, late location, photo GPS, confirmation, 1 km focus, skip and manual region.')
    await context.close()
  } finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
