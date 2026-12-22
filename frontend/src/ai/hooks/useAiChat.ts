import { useCallback, useEffect, useRef, useState } from 'react'
import { HttpStatusError, RequestAbortedError } from '../../api/http.ts'
import type { SelectedLocation } from '../../weather/api/weatherTypes.ts'
import { clearAiMessages, fetchAiMessages, streamAiChat } from '../api/aiApi.ts'
import type {
  AiLocale,
  AiMessageItem,
  LiveToolStep,
  QuotaSnapshot,
  ToolUiTrace,
} from '../api/aiTypes.ts'
import { parseAiErrorPayload } from '../lib/sseParser.ts'

export interface ChatBubbleItem {
  id: string
  role: 'user' | 'assistant'
  content: string
  trace: ToolUiTrace[]
  liveSteps?: LiveToolStep[]
  streaming?: boolean
  aborted?: boolean
  attachedCatchLogIds?: string[]
  createdAt: string
}

export interface ChatErrorState {
  code: string
  messageKey: string
  retryAfterSeconds?: number
}

export interface AiChatState {
  messages: ChatBubbleItem[]
  hasMore: boolean
  isLoadingHistory: boolean
  isLoadingMore: boolean
  isStreaming: boolean
  isClearing: boolean
  quota: QuotaSnapshot | null
  error: ChatErrorState | null
  attachedCatchLogIds: string[]
  toggleAttachment: (logId: string) => { limitReached: boolean }
  removeAttachment: (logId: string) => void
  clearAttachments: () => void
  loadMore: () => Promise<void>
  sendMessage: (rawText: string) => Promise<void>
  stop: () => void
  clearHistory: () => Promise<boolean>
  dismissError: () => void
}

const maxAttachments = 3
const pageSize = 20

function toChatBubble(item: AiMessageItem): ChatBubbleItem {
  return {
    id: item.id,
    role: item.role,
    content: item.content,
    trace: item.trace,
    createdAt: item.created_at,
  }
}

function upsertStep(steps: LiveToolStep[], next: LiveToolStep): LiveToolStep[] {
  const index = steps.findIndex(item => item.key === next.key)
  if (index === -1) return [...steps, next]
  return steps.map((item, i) => (i === index ? next : item))
}

// 管理 #ai 單一聊天視窗的歷史分頁、SSE 多輪串流、最多 3 筆魚獲附件、停止生成與帳號隔離。
export function useAiChat(params: {
  apiBaseUrl: string
  ownerId: string | undefined
  locale: AiLocale
  selectedLocation: SelectedLocation | null
  selectedDate: string
  onUnauthorized: () => void
}): AiChatState {
  const { apiBaseUrl, ownerId, locale, selectedLocation, selectedDate, onUnauthorized } = params

  const [messages, setMessages] = useState<ChatBubbleItem[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [isStreaming, setIsStreaming] = useState(false)
  const [isClearing, setIsClearing] = useState(false)
  const [quota, setQuota] = useState<QuotaSnapshot | null>(null)
  const [error, setError] = useState<ChatErrorState | null>(null)
  const [attachedCatchLogIds, setAttachedCatchLogIds] = useState<string[]>([])

  const streamControllerRef = useRef<AbortController | null>(null)
  const activeRunIdRef = useRef(0)
  const activeAssistantIdRef = useRef<string | null>(null)

  const abortStream = useCallback(() => {
    streamControllerRef.current?.abort()
    streamControllerRef.current = null
  }, [])

  // 切換帳號或登出時立即中止串流並徹底清空記憶體對話與附件狀態。
  useEffect(() => {
    abortStream()
    activeRunIdRef.current += 1
    const currentRun = activeRunIdRef.current

    setMessages([])
    setHasMore(false)
    setIsStreaming(false)
    setIsClearing(false)
    setError(null)
    setAttachedCatchLogIds([])
    setQuota(null)

    if (!ownerId) {
      setIsLoadingHistory(false)
      return
    }

    setIsLoadingHistory(true)
    const controller = new AbortController()

    fetchAiMessages(apiBaseUrl, { limit: pageSize }, controller.signal)
      .then(result => {
        if (controller.signal.aborted || activeRunIdRef.current !== currentRun) return
        setMessages(result.items.map(toChatBubble))
        setHasMore(result.has_more)
        setQuota(result.quota)
      })
      .catch(err => {
        if (controller.signal.aborted || err instanceof RequestAbortedError) return
        if (activeRunIdRef.current !== currentRun) return
        if (err instanceof HttpStatusError && err.status === 401) {
          onUnauthorized()
          return
        }
        setError({ code: 'history_load_failed', messageKey: 'ai.error.historyLoadFailed' })
      })
      .finally(() => {
        if (!controller.signal.aborted && activeRunIdRef.current === currentRun) {
          setIsLoadingHistory(false)
        }
      })

    return () => {
      controller.abort()
      abortStream()
    }
  }, [abortStream, apiBaseUrl, onUnauthorized, ownerId])

  const toggleAttachment = useCallback((logId: string): { limitReached: boolean } => {
    let limitReached = false
    setAttachedCatchLogIds(prev => {
      if (prev.includes(logId)) {
        return prev.filter(id => id !== logId)
      }
      if (prev.length >= maxAttachments) {
        limitReached = true
        return prev
      }
      return [...prev, logId]
    })
    return { limitReached }
  }, [])

  const removeAttachment = useCallback((logId: string) => {
    setAttachedCatchLogIds(prev => prev.filter(id => id !== logId))
  }, [])

  const clearAttachments = useCallback(() => {
    setAttachedCatchLogIds([])
  }, [])

  const loadMore = useCallback(async () => {
    if (!ownerId || isLoadingMore || !hasMore || messages.length === 0) return
    const oldestId = messages[0].id
    setIsLoadingMore(true)
    try {
      const result = await fetchAiMessages(apiBaseUrl, { limit: pageSize, beforeId: oldestId })
      setQuota(result.quota)
      setHasMore(result.has_more)
      setMessages(prev => {
        const existing = new Set(prev.map(m => m.id))
        const older = result.items.filter(item => !existing.has(item.id)).map(toChatBubble)
        return [...older, ...prev]
      })
    } catch (err) {
      if (err instanceof HttpStatusError && err.status === 401) {
        onUnauthorized()
        return
      }
      setError({ code: 'history_load_failed', messageKey: 'ai.error.historyLoadFailed' })
    } finally {
      setIsLoadingMore(false)
    }
  }, [apiBaseUrl, hasMore, isLoadingMore, messages, onUnauthorized, ownerId])

  const stop = useCallback(() => {
    const targetId = activeAssistantIdRef.current
    activeRunIdRef.current += 1
    abortStream()
    setIsStreaming(false)
    activeAssistantIdRef.current = null
    if (targetId) {
      setMessages(prev =>
        prev.map(item =>
          item.id === targetId
            ? {
                ...item,
                streaming: false,
                aborted: true,
                liveSteps: item.liveSteps?.map(step =>
                  step.status === 'running' ? { ...step, status: 'empty' } : step,
                ),
              }
            : item,
        ),
      )
    }
  }, [abortStream])

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim()
      if (!ownerId || !trimmed || isStreaming) return

      const attachmentSnapshot = [...attachedCatchLogIds]
      setAttachedCatchLogIds([])
      setError(null)

      const nowIso = new Date().toISOString()
      const tempUserId = `local-user-${Date.now()}`
      const tempAssistantId = `local-assistant-${Date.now()}`

      setMessages(prev => [
        ...prev,
        {
          id: tempUserId,
          role: 'user',
          content: trimmed,
          trace: [],
          attachedCatchLogIds: attachmentSnapshot,
          createdAt: nowIso,
        },
        {
          id: tempAssistantId,
          role: 'assistant',
          content: '',
          trace: [],
          liveSteps: [],
          streaming: true,
          createdAt: nowIso,
        },
      ])

      activeRunIdRef.current += 1
      const currentRun = activeRunIdRef.current
      activeAssistantIdRef.current = tempAssistantId
      const controller = new AbortController()
      streamControllerRef.current = controller
      setIsStreaming(true)

      let receivedDone = false
      let receivedError = false

      const markAssistantFailed = (errState: ChatErrorState) => {
        setError(errState)
        setMessages(prev =>
          prev
            .map(item => {
              if (item.id !== tempAssistantId) return item
              if (!item.content.trim() && !(item.liveSteps && item.liveSteps.length > 0)) {
                return null
              }
              return { ...item, streaming: false, aborted: true }
            })
            .filter((item): item is ChatBubbleItem => item !== null),
        )
      }

      try {
        await streamAiChat(
          apiBaseUrl,
          {
            message: trimmed,
            locale,
            selected_location: selectedLocation
              ? {
                  latitude: selectedLocation.latitude,
                  longitude: selectedLocation.longitude,
                  name: selectedLocation.name || null,
                }
              : null,
            selected_date: selectedDate || null,
            attached_catch_log_ids: attachmentSnapshot,
          },
          event => {
            if (activeRunIdRef.current !== currentRun) return
            if (event.event === 'tool_started') {
              setMessages(prev =>
                prev.map(item =>
                  item.id === tempAssistantId
                    ? {
                        ...item,
                        liveSteps: upsertStep(item.liveSteps ?? [], {
                          key: `${event.step}:${event.tool_name}`,
                          step: event.step,
                          toolName: event.tool_name,
                          i18nKey: event.i18n_key,
                          status: 'running',
                          displayData: event.params_summary,
                          referencedCatchLogIds: [],
                        }),
                      }
                    : item,
                ),
              )
            } else if (event.event === 'tool_finished') {
              setMessages(prev =>
                prev.map(item =>
                  item.id === tempAssistantId
                    ? {
                        ...item,
                        liveSteps: upsertStep(item.liveSteps ?? [], {
                          key: `${event.step}:${event.tool_name}`,
                          step: event.step,
                          toolName: event.tool_name,
                          i18nKey: event.i18n_key,
                          status: event.status,
                          displayData: event.display_data,
                          referencedCatchLogIds: event.referenced_catch_log_ids,
                        }),
                      }
                    : item,
                ),
              )
            } else if (event.event === 'text_delta') {
              setMessages(prev =>
                prev.map(item =>
                  item.id === tempAssistantId
                    ? { ...item, content: item.content + event.text }
                    : item,
                ),
              )
            } else if (event.event === 'done') {
              receivedDone = true
              if (event.quota) setQuota(event.quota)
              setMessages(prev =>
                prev.map(item =>
                  item.id === tempAssistantId
                    ? {
                        ...item,
                        id: event.message_id ?? item.id,
                        trace: event.trace,
                        liveSteps: undefined,
                        streaming: false,
                      }
                    : item,
                ),
              )
            } else if (event.event === 'error') {
              receivedError = true
              markAssistantFailed({
                code: event.code,
                messageKey: event.message_key,
                retryAfterSeconds: event.retry_after_seconds,
              })
            }
          },
          controller.signal,
        )

        if (activeRunIdRef.current === currentRun && !receivedDone && !receivedError) {
          markAssistantFailed({ code: 'stream_interrupted', messageKey: 'ai.error.network' })
        }
      } catch (err) {
        if (err instanceof RequestAbortedError || controller.signal.aborted) return
        if (activeRunIdRef.current !== currentRun) return
        if (err instanceof HttpStatusError) {
          if (err.status === 401) {
            onUnauthorized()
            return
          }
          const payload = parseAiErrorPayload(err.responseText)
          if (payload) {
            if (payload.quota) setQuota(payload.quota)
            markAssistantFailed({
              code: payload.code,
              messageKey: payload.message_key,
              retryAfterSeconds: payload.retry_after_seconds,
            })
          } else {
            markAssistantFailed({
              code: `http_${err.status}`,
              messageKey: err.status === 503 ? 'ai.error.service_unconfigured' : 'ai.error.internal_error',
            })
          }
          return
        }
        markAssistantFailed({ code: 'network', messageKey: 'ai.error.network' })
      } finally {
        if (streamControllerRef.current === controller) {
          streamControllerRef.current = null
        }
        if (activeRunIdRef.current === currentRun) {
          setIsStreaming(false)
          activeAssistantIdRef.current = null
        }
      }
    },
    [
      apiBaseUrl,
      attachedCatchLogIds,
      isStreaming,
      locale,
      onUnauthorized,
      ownerId,
      selectedDate,
      selectedLocation,
    ],
  )

  const clearHistory = useCallback(async (): Promise<boolean> => {
    if (!ownerId || isClearing) return false
    abortStream()
    activeRunIdRef.current += 1
    setIsStreaming(false)
    setIsClearing(true)
    setError(null)
    try {
      await clearAiMessages(apiBaseUrl)
      setMessages([])
      setHasMore(false)
      return true
    } catch (err) {
      if (err instanceof HttpStatusError && err.status === 401) {
        onUnauthorized()
        return false
      }
      setError({ code: 'clear_failed', messageKey: 'ai.error.clearFailed' })
      return false
    } finally {
      setIsClearing(false)
    }
  }, [abortStream, apiBaseUrl, isClearing, onUnauthorized, ownerId])

  const dismissError = useCallback(() => setError(null), [])

  return {
    messages,
    hasMore,
    isLoadingHistory,
    isLoadingMore,
    isStreaming,
    isClearing,
    quota,
    error,
    attachedCatchLogIds,
    toggleAttachment,
    removeAttachment,
    clearAttachments,
    loadMore,
    sendMessage,
    stop,
    clearHistory,
    dismissError,
  }
}
