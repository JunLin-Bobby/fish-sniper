import {
  deleteResource,
  getJson,
  HttpStatusError,
  NetworkRequestError,
  RequestAbortedError,
} from '../../api/http.ts'
import { readAccessTokenFromStorage } from '../../auth/lib/tokenStorage.ts'
import { createSseFrameParser } from '../lib/sseParser.ts'
import type {
  AiLocale,
  AiMessagesResponse,
  AiStreamEvent,
  ChatStreamPayload,
  DailyBriefCacheResponse,
  DailyBriefStreamPayload,
} from './aiTypes.ts'

const aiBasePath = '/api/v1/ai'

// 僅讀取目前座標、日期與語系的有效快取，不呼叫 LLM、不扣額度。
export function fetchDailyBriefCache(
  apiBaseUrl: string,
  params: { latitude: number; longitude: number; forecastDate: string; locale: AiLocale },
  signal?: AbortSignal,
): Promise<DailyBriefCacheResponse> {
  const query = new URLSearchParams({
    latitude: String(params.latitude),
    longitude: String(params.longitude),
    forecast_date: params.forecastDate,
    locale: params.locale,
  })
  return getJson<DailyBriefCacheResponse>({
    apiBaseUrl,
    path: `${aiBasePath}/daily-brief?${query}`,
    signal,
  })
}

// 讀取單一聊天視窗的歷史對話與剩餘額度，支援 before_id 向上分頁。
export function fetchAiMessages(
  apiBaseUrl: string,
  options: { limit?: number; beforeId?: string | null } = {},
  signal?: AbortSignal,
): Promise<AiMessagesResponse> {
  const query = new URLSearchParams()
  if (options.limit !== undefined) query.set('limit', String(options.limit))
  if (options.beforeId) query.set('before_id', options.beforeId)
  const suffix = query.toString() ? `?${query}` : ''
  return getJson<AiMessagesResponse>({
    apiBaseUrl,
    path: `${aiBasePath}/messages${suffix}`,
    signal,
  })
}

// 清空登入帳號於單一聊天視窗的對話紀錄（204 No Content，不影響每日額度）。
export function clearAiMessages(apiBaseUrl: string, signal?: AbortSignal): Promise<void> {
  return deleteResource({
    apiBaseUrl,
    path: `${aiBasePath}/messages`,
    signal,
  })
}

// 共用 fetch + Authorization: Bearer + ReadableStream 解析 SSE，絕不把 JWT 放進查詢字串。
async function streamSsePost(
  apiBaseUrl: string,
  path: string,
  body: unknown,
  onEvent: (event: AiStreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  }
  const accessToken = readAccessTokenFromStorage()
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }

  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    })
  } catch (error) {
    if (signal.aborted) throw new RequestAbortedError()
    if (error instanceof TypeError) throw new NetworkRequestError(error)
    throw error
  }

  if (!response.ok) {
    const responseText = await response.text()
    throw new HttpStatusError(response.status, responseText)
  }

  if (!response.body) {
    throw new NetworkRequestError(new Error('Streaming response body is unavailable.'))
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder('utf-8')
  const parser = createSseFrameParser()

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (value) {
        const text = decoder.decode(value, { stream: true })
        for (const event of parser.push(text)) {
          onEvent(event)
        }
      }
    }
    const tailText = decoder.decode()
    for (const event of parser.push(tailText)) {
      onEvent(event)
    }
    for (const event of parser.flush()) {
      onEvent(event)
    }
  } catch (error) {
    if (signal.aborted) throw new RequestAbortedError()
    if (error instanceof TypeError) throw new NetworkRequestError(error)
    throw error
  } finally {
    try {
      await reader.cancel()
    } catch {
      // 串流已正常結束或中止時忽略 cancel 錯誤。
    }
    reader.releaseLock()
  }
}

// 觸發首頁 AI 當日策略 SSE 串流（命中快取時後端直接回傳 cached: true 且不扣額度）。
export function streamDailyBrief(
  apiBaseUrl: string,
  payload: DailyBriefStreamPayload,
  onEvent: (event: AiStreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  return streamSsePost(apiBaseUrl, `${aiBasePath}/daily-brief/stream`, payload, onEvent, signal)
}

// 觸發 #ai 戰術對話 SSE 串流（附帶最多 3 筆個人魚獲 UUID，由後端驗權預載純文字）。
export function streamAiChat(
  apiBaseUrl: string,
  payload: ChatStreamPayload,
  onEvent: (event: AiStreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  return streamSsePost(apiBaseUrl, `${aiBasePath}/chat/stream`, payload, onEvent, signal)
}
