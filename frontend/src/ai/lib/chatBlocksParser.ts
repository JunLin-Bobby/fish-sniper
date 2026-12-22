// 解析聊天室助理回覆中的行級結構化標記（[WEATHER|...]、[REC|...]）與自然對話段落。
// 純函式無 DOM 依賴，支援 SSE 串流中隱藏未閉合標記與無標記純文字優雅降級。

export interface ChatWeatherBlock {
  type: 'weather'
  temp: string
  tempNote: string
  rain: string
  rainNote: string
  wind: string
  windNote: string
}

export interface ChatSpeciesRecommendation {
  species: string
  window: string
  lures: string[]
  tip: string
}

export interface ChatRecsBlock {
  type: 'recs'
  items: ChatSpeciesRecommendation[]
}

export interface ChatProseBlock {
  type: 'prose'
  text: string
}

export type ChatMessageBlock = ChatWeatherBlock | ChatRecsBlock | ChatProseBlock

export interface InlineSegment {
  text: string
  bold: boolean
}

const WEATHER_LINE_RE = /^\[WEATHER\|(.+)\]$/i
const REC_LINE_RE = /^\[REC\|(.+)\]$/i
const PARTIAL_TAG_LINE_RE = /^\[(W|WE|WEA|WEAT|WEATH|WEATHE|WEATHER|R|RE|REC)(\||$)/i

function parseKeyValuePairs(body: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const part of body.split('|')) {
    const eqIndex = part.indexOf('=')
    if (eqIndex <= 0) continue
    const key = part.slice(0, eqIndex).trim().toLowerCase()
    const value = part.slice(eqIndex + 1).trim()
    if (key) result[key] = value
  }
  return result
}

function cleanProseLine(line: string): string {
  // 去除裸露的 Markdown 標題井號與開頭孤立星號條列符號，保持聊天氣泡乾淨易讀。
  return line
    .replace(/^#{1,6}\s+/, '')
    .replace(/^\*\s+/, '• ')
    .trim()
}

// 判斷文字中是否包含至少一個完整解析的結構化卡片區塊，供外層調整氣泡寬度。
export function hasRichChatBlocks(blocks: readonly ChatMessageBlock[]): boolean {
  return blocks.some(block => block.type === 'weather' || block.type === 'recs')
}

// 將單行純文字拆分為普通與粗體片段（安全處理 **重點**，不執行任何 HTML 解析）。
export function parseInlineSegments(line: string): InlineSegment[] {
  const segments: InlineSegment[] = []
  const boldPattern = /\*\*([^*\n]+)\*\*/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = boldPattern.exec(line)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: line.slice(lastIndex, match.index), bold: false })
    }
    segments.push({ text: match[1], bold: true })
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < line.length) {
    segments.push({ text: line.slice(lastIndex), bold: false })
  }
  return segments.length > 0 ? segments : [{ text: line, bold: false }]
}

// 將 SSE 累加文字或歷史訊息內容逐行解析為有序的元件區塊陣列。
export function parseRichChatBlocks(rawContent: string, streaming = false): ChatMessageBlock[] {
  const normalized = (rawContent || '').replace(/\r\n/g, '\n')
  if (!normalized.trim()) return []

  const lines = normalized.split('\n')
  const blocks: ChatMessageBlock[] = []
  let proseBuffer: string[] = []
  let recBuffer: ChatSpeciesRecommendation[] = []

  const flushProse = () => {
    const text = proseBuffer.join('\n').trim()
    if (text) blocks.push({ type: 'prose', text })
    proseBuffer = []
  }

  const flushRecs = () => {
    if (recBuffer.length > 0) {
      blocks.push({ type: 'recs', items: recBuffer.slice(0, 2) })
      recBuffer = []
    }
  }

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim()
    const isLastLine = index === lines.length - 1

    // 串流進行中若尾行是尚未閉合的標記前綴，暫時隱藏避免螢幕閃現原始標記。
    if (streaming && isLastLine && PARTIAL_TAG_LINE_RE.test(line) && !line.endsWith(']')) {
      return
    }

    const weatherMatch = WEATHER_LINE_RE.exec(line)
    if (weatherMatch) {
      flushProse()
      flushRecs()
      const kv = parseKeyValuePairs(weatherMatch[1])
      blocks.push({
        type: 'weather',
        temp: kv.temp || '—',
        tempNote: kv.tempnote || '',
        rain: kv.rain || '—',
        rainNote: kv.rainnote || '',
        wind: kv.wind || '—',
        windNote: kv.windnote || '',
      })
      return
    }

    const recMatch = REC_LINE_RE.exec(line)
    if (recMatch) {
      flushProse()
      const kv = parseKeyValuePairs(recMatch[1])
      const species = kv.species || ''
      if (species) {
        const lures = (kv.lures || '')
          .split(/[,，、/]/)
          .map(item => item.trim())
          .filter(Boolean)
          .slice(0, 4)
        recBuffer.push({
          species,
          window: kv.window || '',
          lures,
          tip: kv.tip || '',
        })
      }
      return
    }

    flushRecs()
    if (!line) {
      if (proseBuffer.length > 0 && proseBuffer[proseBuffer.length - 1] !== '') {
        proseBuffer.push('')
      }
      return
    }

    // 略過不小心夾雜的空程式碼圍欄行（```）。
    if (/^```/.test(line)) return
    proseBuffer.push(cleanProseLine(line))
  })

  flushRecs()
  flushProse()
  return blocks
}
