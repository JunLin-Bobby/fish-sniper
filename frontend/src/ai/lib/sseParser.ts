import type { DailyWeather } from '../../weather/api/weatherTypes.ts'
import type {
  AiErrorPayload,
  AiLocale,
  AiStreamEvent,
  DailyBriefParsed,
  QuotaSnapshot,
  RecommendationTier,
  SpeciesAdviceItem,
  ToolStatus,
  ToolUiTrace,
} from '../api/aiTypes.ts'

const validToolStatuses: ReadonlySet<string> = new Set([
  'ok',
  'empty',
  'error',
  'invalid_args',
  'timeout',
  'missing_location',
])

const validTiers: ReadonlySet<string> = new Set(['low', 'medium', 'high', 'peak'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

function parseToolStatus(value: unknown): ToolStatus {
  return typeof value === 'string' && validToolStatuses.has(value) ? (value as ToolStatus) : 'error'
}

function parseQuotaSnapshot(value: unknown): QuotaSnapshot | null {
  if (!isRecord(value)) return null
  if (
    typeof value.used !== 'number' ||
    typeof value.limit !== 'number' ||
    typeof value.remaining !== 'number' ||
    typeof value.resets_at !== 'string'
  ) {
    return null
  }
  return {
    used: value.used,
    limit: value.limit,
    remaining: value.remaining,
    resets_at: value.resets_at,
  }
}

function parseToolTrace(value: unknown): ToolUiTrace | null {
  if (!isRecord(value)) return null
  if (typeof value.tool_name !== 'string' || typeof value.i18n_key !== 'string') return null
  return {
    tool_name: value.tool_name,
    status: parseToolStatus(value.status),
    i18n_key: value.i18n_key,
    display_data: isRecord(value.display_data) ? value.display_data : {},
    referenced_catch_log_ids: asStringArray(value.referenced_catch_log_ids),
  }
}

// 驗證並轉換單一 SSE 訊框的 JSON payload，避免外部未知結構直接進入前端狀態。
export function parseSseEventFrame(eventName: string, rawData: string): AiStreamEvent | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawData)
  } catch {
    return null
  }
  if (!isRecord(parsed)) return null

  if (eventName === 'tool_started') {
    if (
      typeof parsed.step !== 'number' ||
      typeof parsed.tool_name !== 'string' ||
      typeof parsed.i18n_key !== 'string'
    ) {
      return null
    }
    return {
      event: 'tool_started',
      step: parsed.step,
      tool_name: parsed.tool_name,
      i18n_key: parsed.i18n_key,
      params_summary: isRecord(parsed.params_summary) ? parsed.params_summary : {},
    }
  }

  if (eventName === 'tool_finished') {
    if (
      typeof parsed.step !== 'number' ||
      typeof parsed.tool_name !== 'string' ||
      typeof parsed.i18n_key !== 'string'
    ) {
      return null
    }
    return {
      event: 'tool_finished',
      step: parsed.step,
      tool_name: parsed.tool_name,
      status: parseToolStatus(parsed.status),
      i18n_key: parsed.i18n_key,
      display_data: isRecord(parsed.display_data) ? parsed.display_data : {},
      referenced_catch_log_ids: asStringArray(parsed.referenced_catch_log_ids),
    }
  }

  if (eventName === 'text_delta') {
    if (typeof parsed.text !== 'string') return null
    return { event: 'text_delta', text: parsed.text }
  }

  if (eventName === 'done') {
    const rawTrace = Array.isArray(parsed.trace) ? parsed.trace : []
    const trace = rawTrace.map(parseToolTrace).filter((item): item is ToolUiTrace => item !== null)
    return {
      event: 'done',
      message_id: typeof parsed.message_id === 'string' ? parsed.message_id : null,
      cached: Boolean(parsed.cached),
      trace,
      quota: parseQuotaSnapshot(parsed.quota),
    }
  }

  if (eventName === 'error') {
    if (typeof parsed.code !== 'string' || typeof parsed.message_key !== 'string') return null
    return {
      event: 'error',
      code: parsed.code,
      message_key: parsed.message_key,
      retry_after_seconds:
        typeof parsed.retry_after_seconds === 'number' ? parsed.retry_after_seconds : undefined,
    }
  }

  return null
}

// 建立可跨分段緩衝的漸進式 SSE 解析器，正確處理 TCP 拆包與 \r\n 換行。
export function createSseFrameParser() {
  let buffer = ''

  function drainBlocks(flushTail: boolean): AiStreamEvent[] {
    const normalized = buffer.replace(/\r\n/g, '\n')
    const events: AiStreamEvent[] = []
    let cursor = 0

    while (true) {
      const boundary = normalized.indexOf('\n\n', cursor)
      if (boundary === -1) break
      const block = normalized.slice(cursor, boundary).trim()
      cursor = boundary + 2
      if (!block) continue
      const parsed = parseBlock(block)
      if (parsed) events.push(parsed)
    }

    buffer = normalized.slice(cursor)
    if (flushTail && buffer.trim()) {
      const tail = parseBlock(buffer.trim())
      if (tail) events.push(tail)
      buffer = ''
    }
    return events
  }

  function parseBlock(block: string): AiStreamEvent | null {
    let eventName = ''
    const dataLines: string[] = []
    for (const rawLine of block.split('\n')) {
      if (!rawLine || rawLine.startsWith(':')) continue
      if (rawLine.startsWith('event:')) {
        eventName = rawLine.slice(6).trim()
      } else if (rawLine.startsWith('data:')) {
        dataLines.push(rawLine.slice(5).trim())
      }
    }
    if (!eventName || dataLines.length === 0) return null
    return parseSseEventFrame(eventName, dataLines.join('\n'))
  }

  return {
    push(chunk: string): AiStreamEvent[] {
      buffer += chunk
      return drainBlocks(false)
    },
    flush(): AiStreamEvent[] {
      return drainBlocks(true)
    },
  }
}

// 解析 429／503 結構化錯誤 JSON，缺欄位時回傳 null 讓上層走通用錯誤文案。
export function parseAiErrorPayload(responseText: string): AiErrorPayload | null {
  try {
    const parsed: unknown = JSON.parse(responseText)
    if (!isRecord(parsed)) return null
    if (typeof parsed.code !== 'string' || typeof parsed.message_key !== 'string') return null
    return {
      code: parsed.code,
      message_key: parsed.message_key,
      retry_after_seconds:
        typeof parsed.retry_after_seconds === 'number' ? parsed.retry_after_seconds : undefined,
      quota: parseQuotaSnapshot(parsed.quota) ?? undefined,
    }
  } catch {
    return null
  }
}

// 依真實 Open-Meteo 天氣摘要推算備援推薦等級，供未帶標記或串流初期使用。
export function deriveFallbackTierFromWeather(weather: DailyWeather | null): RecommendationTier {
  const rain = weather?.summary.precipitation_probability_max_pct ?? 20
  const wind = weather?.summary.wind_speed_max_mps ?? 2.2
  if (rain <= 15 && wind <= 2.2) return 'peak'
  if (rain <= 30 && wind <= 2.8) return 'high'
  if (rain <= 50 && wind <= 3.8) return 'medium'
  return 'low'
}

// 依逐時降雨推算備援主力與次佳時段。
export function deriveFallbackWindows(weather: DailyWeather | null): {
  bestWindow: string
  altWindow: string
} {
  const hours = weather?.hours ?? []
  const morning = hours.filter(h => {
    const hr = Number(h.time.slice(11, 13))
    return hr >= 5 && hr <= 9
  })
  const evening = hours.filter(h => {
    const hr = Number(h.time.slice(11, 13))
    return hr >= 15 && hr <= 18
  })
  const avgRain = (items: typeof hours) => {
    const valid = items
      .map(i => i.precipitation_probability_pct)
      .filter((v): v is number => typeof v === 'number')
    return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0
  }
  if (morning.length && evening.length && avgRain(morning) > avgRain(evening) + 10) {
    return { bestWindow: '15:30–17:40', altWindow: '06:00–08:30' }
  }
  return { bestWindow: '06:00–08:30', altWindow: '16:00–17:40' }
}

// 即時解析首頁當日建議結構化標記（[META|...] 與最多 2 組 [SPECIES|...]），未帶標記時平滑降級。
export function parseDailyBriefContent(
  rawText: string,
  weather: DailyWeather | null,
  locale: AiLocale,
): DailyBriefParsed {
  const fallbackTier = deriveFallbackTierFromWeather(weather)
  const fallbackWindows = deriveFallbackWindows(weather)
  let tier: RecommendationTier = fallbackTier
  let bestWindow = fallbackWindows.bestWindow
  let altWindow = fallbackWindows.altWindow

  // 隱藏串流末尾尚未收尾的半截方括號標記，避免畫面閃出原始標籤。
  const cleaned = rawText.replace(/\r\n/g, '\n').replace(/\[(?:META|SPECIES)[^\]]*$/i, '')

  let body = cleaned
  const metaMatch = cleaned.match(/^\s*\[META\|([^\]]+)\]\s*/i)
  if (metaMatch) {
    body = cleaned.slice(metaMatch[0].length)
    for (const part of metaMatch[1].split('|')) {
      const [rawKey, ...rest] = part.split('=')
      const key = rawKey.trim().toLowerCase()
      const value = rest.join('=').trim()
      if (!value) continue
      if (key === 'tier' && validTiers.has(value.toLowerCase())) {
        tier = value.toLowerCase() as RecommendationTier
      } else if (key === 'window') {
        bestWindow = value.replace('-', '–')
      } else if (key === 'alt_window') {
        altWindow = value.replace('-', '–')
      }
    }
  }

  const speciesRegex = /\[SPECIES\|([^|\]]+)(?:\|([^\]]*))?\]/gi
  const matches = Array.from(body.matchAll(speciesRegex))
  const speciesAdvice: SpeciesAdviceItem[] = []

  if (matches.length > 0) {
    for (let i = 0; i < Math.min(matches.length, 2); i += 1) {
      const current = matches[i]
      const start = (current.index ?? 0) + current[0].length
      const end = i + 1 < matches.length ? (matches[i + 1].index ?? body.length) : body.length
      const advice = body.slice(start, end).trim()
      speciesAdvice.push({
        species: current[1].trim(),
        tag: (current[2] ?? '').trim(),
        advice,
      })
    }
  } else {
    const trimmed = body.trim()
    if (trimmed) {
      speciesAdvice.push({
        species: locale === 'en' ? 'Daily Tactics' : '今日綜合策略',
        tag: locale === 'en' ? 'AI Summary' : 'AI 策略摘要',
        advice: trimmed,
      })
    }
  }

  return {
    tier,
    bestWindow,
    altWindow,
    speciesAdvice,
  }
}
