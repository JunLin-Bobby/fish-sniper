import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createSseFrameParser,
  parseAiErrorPayload,
  parseDailyBriefContent,
} from '../src/ai/lib/sseParser.ts'
import {
  hasRichChatBlocks,
  parseInlineSegments,
  parseRichChatBlocks,
} from '../src/ai/lib/chatBlocksParser.ts'
import type { DailyWeather } from '../src/weather/api/weatherTypes.ts'

function sampleWeather(overrides?: { rain?: number; wind?: number }): DailyWeather {
  return {
    date: '2026-12-21',
    timezone: 'Asia/Taipei',
    source: 'open_meteo',
    summary: {
      weather_code: 2,
      temperature_min_c: 19,
      temperature_max_c: 25,
      precipitation_probability_max_pct: overrides?.rain ?? 20,
      wind_speed_max_mps: overrides?.wind ?? 2.4,
      wind_gusts_max_mps: 4.5,
    },
    hours: [
      {
        time: '2026-12-21T06:00:00+08:00',
        temperature_c: 20,
        pressure_hpa: 1015,
        weather_code: 2,
        precipitation_probability_pct: 10,
        wind_speed_mps: 1.8,
        wind_direction_deg: 45,
        wind_gusts_mps: 3.1,
        is_day: true,
      },
      {
        time: '2026-12-21T16:00:00+08:00',
        temperature_c: 23,
        pressure_hpa: 1013,
        weather_code: 2,
        precipitation_probability_pct: 20,
        wind_speed_mps: 2.2,
        wind_direction_deg: 60,
        wind_gusts_mps: 3.8,
        is_day: true,
      },
    ],
  }
}

test('SSE parser handles fragmented chunks, CRLF newlines, and all 5 AI event types', () => {
  const parser = createSseFrameParser()
  const chunk1 =
    ': keep-alive\r\n\r\n' +
    'event: tool_started\r\n' +
    'data: {"step":1,"tool_name":"get_weather_forecast","i18n_key":"ai.trace.weather","params_summary":{"day":"2026-12-21"}}\r\n\r\n' +
    'event: tool_finished\n' +
    'data: {"step":1,"tool_name":"get_weather_forecast","status":"ok","i18n_key":"ai.trace.weather",'
  const chunk2 =
    '"display_data":{"date":"2026-12-21"},"referenced_catch_log_ids":[]}\n\n' +
    'event: text_delta\ndata: {"text":"今日適合"}\n\n' +
    'event: done\ndata: {"message_id":"msg-1","cached":false,"trace":[{"tool_name":"get_weather_forecast","status":"ok","i18n_key":"ai.trace.weather","display_data":{},"referenced_catch_log_ids":[]}],"quota":{"used":1,"limit":100,"remaining":99,"resets_at":"2026-12-22T00:00:00+08:00"}}\n\n' +
    'event: error\ndata: {"code":"timeout","message_key":"ai.error.timeout","retry_after_seconds":15}'

  const first = parser.push(chunk1)
  assert.equal(first.length, 1)
  assert.equal(first[0].event, 'tool_started')

  const second = parser.push(chunk2)
  assert.deepEqual(
    second.map(e => e.event),
    ['tool_finished', 'text_delta', 'done'],
  )
  assert.equal(second[0].event === 'tool_finished' && second[0].status, 'ok')
  assert.equal(second[2].event === 'done' && second[2].quota?.remaining, 99)

  const tail = parser.flush()
  assert.equal(tail.length, 1)
  assert.equal(tail[0].event, 'error')
  assert.equal(tail[0].event === 'error' && tail[0].retry_after_seconds, 15)
})

test('SSE parser ignores malformed JSON frames safely without throwing', () => {
  const parser = createSseFrameParser()
  const events = parser.push('event: text_delta\ndata: {not-valid-json\n\nevent: text_delta\ndata: {"text":"ok"}\n\n')
  assert.equal(events.length, 1)
  assert.equal(events[0].event === 'text_delta' && events[0].text, 'ok')
})

test('parseAiErrorPayload parses 429 quota and 503 service_unconfigured payloads', () => {
  const quotaErr = parseAiErrorPayload(
    JSON.stringify({
      code: 'quota_exceeded',
      message_key: 'ai.error.quota_exceeded',
      retry_after_seconds: 3600,
      quota: { used: 100, limit: 100, remaining: 0, resets_at: '2026-12-22T00:00:00+08:00' },
    }),
  )
  assert.equal(quotaErr?.code, 'quota_exceeded')
  assert.equal(quotaErr?.retry_after_seconds, 3600)
  assert.equal(quotaErr?.quota?.remaining, 0)

  const unconfigured = parseAiErrorPayload(
    JSON.stringify({ code: 'service_unconfigured', message_key: 'ai.error.service_unconfigured' }),
  )
  assert.equal(unconfigured?.code, 'service_unconfigured')
  assert.equal(parseAiErrorPayload('plain text'), null)
})

test('parseDailyBriefContent parses meta tags and caps species recommendations at 2', () => {
  const raw =
    '[META|tier=peak|window=06:00-08:30|alt_window=16:00-17:40]\n' +
    '[SPECIES|大嘴黑鱸|個人紀錄 · 路亞主攻]\n' +
    '優先慢拖木棧橋墩陰影，停頓 2 秒誘咬。\n' +
    '[SPECIES|線鱧|氣象適配 · 草岸結構]\n' +
    '沿水草邊緣使用水面系慢拖製造水花。\n' +
    '[SPECIES|吳郭魚|多餘第三種]\n' +
    '這筆應被上限截斷。'

  const parsed = parseDailyBriefContent(raw, sampleWeather(), 'zh-TW')
  assert.equal(parsed.tier, 'peak')
  assert.equal(parsed.bestWindow, '06:00–08:30')
  assert.equal(parsed.altWindow, '16:00–17:40')
  assert.equal(parsed.speciesAdvice.length, 2)
  assert.equal(parsed.speciesAdvice[0].species, '大嘴黑鱸')
  assert.equal(parsed.speciesAdvice[0].tag, '個人紀錄 · 路亞主攻')
  assert.match(parsed.speciesAdvice[0].advice, /木棧橋墩/)
  assert.equal(parsed.speciesAdvice[1].species, '線鱧')
})

test('parseDailyBriefContent hides partial streaming tags and falls back cleanly on untagged text', () => {
  const streamingPartial =
    '[META|tier=high|window=06:00-08:30|alt_window=16:00-17:40]\n' +
    '[SPECIES|大嘴黑鱸|路亞]\n正在輸出中[SPECIES|線'
  const partialParsed = parseDailyBriefContent(streamingPartial, sampleWeather(), 'zh-TW')
  assert.equal(partialParsed.speciesAdvice.length, 1)
  assert.equal(partialParsed.speciesAdvice[0].advice, '正在輸出中')

  const untagged = parseDailyBriefContent(
    '今天降雨偏高，請留意岸邊安全。',
    sampleWeather({ rain: 70, wind: 4.5 }),
    'zh-TW',
  )
  assert.equal(untagged.tier, 'low')
  assert.equal(untagged.speciesAdvice.length, 1)
  assert.equal(untagged.speciesAdvice[0].species, '今日綜合策略')
  assert.equal(untagged.speciesAdvice[0].advice, '今天降雨偏高，請留意岸邊安全。')
})

test('parseRichChatBlocks parses weather strip, capped species/lure cards, and prose in order', () => {
  const raw = [
    '今天完全沒雨，算滿好出釣的！',
    '[WEATHER|temp=14.9–23.0°C|tempNote=12–15時最暖|rain=0%|rainNote=氣壓穩定|wind=4.2–5.0 m/s|windNote=東南風 · 18時轉弱]',
    '[REC|species=線鱧（泰國鱧）|window=現在–16:00|lures=德州釣組,汲頭鉤軟蟲|tip=挑背風淺灘慢拖。]',
    '[REC|species=翹嘴鮊（曲腰）|window=17:00–19:00|lures=米諾、亮片,小型軟蟲|tip=傍晚改搜中上層。]',
    '[REC|species=吳郭魚|window=全天|lures=手竿|tip=應被上限 2 張截斷]',
    '需要幫你抓配重嗎？',
  ].join('\n')

  const blocks = parseRichChatBlocks(raw, false)
  assert.equal(hasRichChatBlocks(blocks), true)
  assert.equal(blocks.length, 4)
  assert.equal(blocks[0].type, 'prose')
  assert.equal(blocks[1].type, 'weather')
  if (blocks[1].type === 'weather') {
    assert.equal(blocks[1].temp, '14.9–23.0°C')
    assert.equal(blocks[1].tempNote, '12–15時最暖')
    assert.equal(blocks[1].rain, '0%')
    assert.equal(blocks[1].wind, '4.2–5.0 m/s')
  }
  assert.equal(blocks[2].type, 'recs')
  if (blocks[2].type === 'recs') {
    assert.equal(blocks[2].items.length, 2)
    assert.deepEqual(blocks[2].items[0].lures, ['德州釣組', '汲頭鉤軟蟲'])
    assert.deepEqual(blocks[2].items[1].lures, ['米諾', '亮片', '小型軟蟲'])
  }
  assert.equal(blocks[3].type, 'prose')
  if (blocks[3].type === 'prose') {
    assert.equal(blocks[3].text, '需要幫你抓配重嗎？')
  }
})

test('parseRichChatBlocks hides incomplete streaming tags and degrades cleanly for pure text', () => {
  const streamingRaw =
    '今天風稍微大一點。\n[WEATHER|temp=15–22°C|rain=10'
  const partialBlocks = parseRichChatBlocks(streamingRaw, true)
  assert.equal(hasRichChatBlocks(partialBlocks), false)
  assert.equal(partialBlocks.length, 1)
  assert.equal(partialBlocks[0].type, 'prose')
  if (partialBlocks[0].type === 'prose') {
    assert.equal(partialBlocks[0].text, '今天風稍微大一點。')
  }

  const pureChat = parseRichChatBlocks('### 建議配重\n建議用 **7g 子彈鉛** 比較抗風。', false)
  assert.equal(hasRichChatBlocks(pureChat), false)
  assert.equal(pureChat.length, 1)
  if (pureChat[0].type === 'prose') {
    assert.equal(pureChat[0].text, '建議配重\n建議用 **7g 子彈鉛** 比較抗風。')
  }

  assert.deepEqual(parseInlineSegments('建議用 **7g 子彈鉛** 抗風'), [
    { text: '建議用 ', bold: false },
    { text: '7g 子彈鉛', bold: true },
    { text: ' 抗風', bold: false },
  ])
})
