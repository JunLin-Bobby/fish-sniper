// 定義 AI 當日策略與戰術對話前後端共用的資料契約與 SSE 事件型別。

export type AiLocale = 'zh-TW' | 'en'

export type ToolStatus = 'ok' | 'empty' | 'error' | 'invalid_args' | 'timeout' | 'missing_location'

export type RecommendationTier = 'low' | 'medium' | 'high' | 'peak'

export interface QuotaSnapshot {
  used: number
  limit: number
  remaining: number
  resets_at: string
}

export interface ToolUiTrace {
  tool_name: string
  status: ToolStatus
  i18n_key: string
  display_data: Record<string, unknown>
  referenced_catch_log_ids: string[]
}

export interface DailyBriefResponseItem {
  content: string
  trace: ToolUiTrace[]
  forecast_date: string
  locale: AiLocale
  cached: boolean
  created_at: string
  expires_at: string
}

export interface DailyBriefCacheResponse {
  brief: DailyBriefResponseItem | null
  quota: QuotaSnapshot
}

export interface AiMessageItem {
  id: string
  role: 'user' | 'assistant'
  content: string
  trace: ToolUiTrace[]
  created_at: string
}

export interface AiMessagesResponse {
  items: AiMessageItem[]
  has_more: boolean
  quota: QuotaSnapshot
}

export interface AiErrorPayload {
  code: string
  message_key: string
  retry_after_seconds?: number
  quota?: QuotaSnapshot
}

export interface AiLocationPayload {
  latitude: number
  longitude: number
  name?: string | null
}

export interface DailyBriefStreamPayload {
  location: AiLocationPayload
  forecast_date: string
  locale: AiLocale
  force_refresh?: boolean
}

export interface ChatStreamPayload {
  message: string
  locale: AiLocale
  selected_location?: AiLocationPayload | null
  selected_date?: string | null
  attached_catch_log_ids?: string[]
}

export interface SseToolStartedEvent {
  event: 'tool_started'
  step: number
  tool_name: string
  i18n_key: string
  params_summary: Record<string, unknown>
}

export interface SseToolFinishedEvent {
  event: 'tool_finished'
  step: number
  tool_name: string
  status: ToolStatus
  i18n_key: string
  display_data: Record<string, unknown>
  referenced_catch_log_ids: string[]
}

export interface SseTextDeltaEvent {
  event: 'text_delta'
  text: string
}

export interface SseDoneEvent {
  event: 'done'
  message_id: string | null
  cached: boolean
  trace: ToolUiTrace[]
  quota: QuotaSnapshot | null
}

export interface SseErrorEvent {
  event: 'error'
  code: string
  message_key: string
  retry_after_seconds?: number
}

export type AiStreamEvent =
  | SseToolStartedEvent
  | SseToolFinishedEvent
  | SseTextDeltaEvent
  | SseDoneEvent
  | SseErrorEvent

export interface LiveToolStep {
  key: string
  step: number
  toolName: string
  i18nKey: string
  status: 'running' | ToolStatus
  displayData: Record<string, unknown>
  referencedCatchLogIds: string[]
}

export interface SpeciesAdviceItem {
  species: string
  tag: string
  advice: string
}

export interface DailyBriefParsed {
  tier: RecommendationTier
  bestWindow: string
  altWindow: string
  speciesAdvice: SpeciesAdviceItem[]
}
