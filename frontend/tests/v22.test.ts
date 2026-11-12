import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { DailyWeather, WeatherHour } from '../src/weather/api/weatherTypes.ts'
import { representativeHour, weatherIconName } from '../src/weather/lib/weatherCardPresentation.ts'
import { recentCatchRange } from '../src/catch-logs/lib/catchLogFilters.ts'

// 使用與裝置不同的預報時區，驗證當日代表時段與缺值。
test('weather card selects the latest elapsed forecast hour in the forecast timezone', () => {
  const hours = [0, 8, 12, 23].map(hour => ({ time: `2026-11-10T${String(hour).padStart(2, '0')}:00:00+08:00`, temperature_c: null }) as WeatherHour)
  const weather = { date: '2026-11-10', timezone: 'Asia/Taipei', hours } as DailyWeather
  assert.equal(representativeHour(weather, new Date('2026-11-10T01:15:00Z')), hours[1])
  assert.equal(representativeHour(weather, new Date('2026-11-09T17:00:00Z')), hours[0])
  assert.equal(representativeHour(weather, new Date('2026-11-10T01:15:00Z'))?.temperature_c, null)
})

// 非當日只選中午；缺中午資料時不可偷用另一時段。
test('future forecast uses local noon and missing hours stay missing', () => {
  const noon = { time: '2026-11-11T12:00:00+08:00' } as WeatherHour
  const weather = { date: '2026-11-11', timezone: 'Asia/Taipei', hours: [noon] } as DailyWeather
  assert.equal(representativeHour(weather, new Date('2026-11-10T01:00:00Z')), noon)
  assert.equal(representativeHour({ ...weather, hours: [] }, new Date('2026-11-10T01:00:00Z')), undefined)
})

// 不可將夜間、雨天與未知天氣顯示為固定晴天圖示。
test('weather glyphs preserve night, precipitation and unknown conditions', () => {
  assert.equal(weatherIconName(0, false), 'moon')
  assert.equal(weatherIconName(63, true), 'rain')
  assert.equal(weatherIconName(73, true), 'snow')
  assert.equal(weatherIconName(95, true), 'storm')
  assert.equal(weatherIconName(null, null), 'unknown')
  assert.equal(weatherIconName(999, true), 'unknown')
})

// 夏令時間結束的一週為 169 小時，仍須從當地六天前午夜開始。
test('last seven days uses browser calendar dates across a DST change', () => {
  const previous = process.env.TZ
  process.env.TZ = 'America/Los_Angeles'
  try {
    assert.deepEqual(recentCatchRange(new Date('2026-11-03T12:00:00-08:00')), {
      caught_from: '2026-10-28T07:00:00.000Z', caught_before: '2026-11-04T08:00:00.000Z',
    })
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})
