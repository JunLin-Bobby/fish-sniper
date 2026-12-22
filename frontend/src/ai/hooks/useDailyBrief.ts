import { useCallback, useEffect, useRef, useState } from 'react'
import { HttpStatusError, RequestAbortedError } from '../../api/http.ts'
import type { SelectedLocation } from '../../weather/api/weatherTypes.ts'
import { fetchDailyBriefCache, streamDailyBrief } from '../api/aiApi.ts'
import type {
  AiLocale,
  LiveToolStep,
  QuotaSnapshot,
  ToolUiTrace,
} from '../api/aiTypes.ts'
import { parseAiErrorPayload } from '../lib/sseParser.ts'

export type DailyBriefStatus = 'no_location' | 'idle' | 'streaming' | 'ready' | 'error'

export interface DailyBriefErrorState {
  code: string
  messageKey: string
  retryAfterSeconds?: number
}

export interface DailyBriefState {
  status: DailyBriefStatus
  content: string
  trace: ToolUiTrace[]
  liveSteps: LiveToolStep[]
  cached: boolean
  quota: QuotaSnapshot | null
  error: DailyBriefErrorState | null
  generate: (forceRefresh?: boolean) => Promise<void>
  stop: () => void
}

function appendOrUpdateStep(steps: LiveToolStep[], next: LiveToolStep): LiveToolStep[] {
  const index = steps.findIndex(item => item.key === next.key)
  if (index === -1) return [...steps, next]
  return steps.map((item, i) => (i === index ? next : item))
}

// 管理首頁 AI 當日策略的靜默快取讀取、點擊串流、取消中止與帳號／地點／魚獲變動同步。
export function useDailyBrief(params: {
  apiBaseUrl: string
  ownerId: string | undefined
  location: SelectedLocation | null
  forecastDate: string
  locale: AiLocale
  catchRevision: number
  onUnauthorized: () => void
}): DailyBriefState {
  const { apiBaseUrl, ownerId, location, forecastDate, locale, catchRevision, onUnauthorized } = params

  const [status, setStatus] = useState<DailyBriefStatus>(location ? 'idle' : 'no_location')
  const [content, setContent] = useState('')
  const [trace, setTrace] = useState<ToolUiTrace[]>([])
  const [liveSteps, setLiveSteps] = useState<LiveToolStep[]>([])
  const [cached, setCached] = useState(false)
  const [quota, setQuota] = useState<QuotaSnapshot | null>(null)
  const [error, setError] = useState<DailyBriefErrorState | null>(null)

  const streamControllerRef = useRef<AbortController | null>(null)
  const runIdRef = useRef(0)

  const abortActiveStream = useCallback(() => {
    streamControllerRef.current?.abort()
    streamControllerRef.current = null
  }, [])

  // 切換帳號、地點、日期、語系或魚獲異動時中止舊串流，並靜默查詢有效快取（不扣額度）。
  useEffect(() => {
    abortActiveStream()
    runIdRef.current += 1
    const currentRun = runIdRef.current

    setContent('')
    setTrace([])
    setLiveSteps([])
    setCached(false)
    setError(null)

    if (!ownerId || !location) {
      setStatus('no_location')
      if (!ownerId) setQuota(null)
      return
    }

    setStatus('idle')
    const lookupController = new AbortController()

    fetchDailyBriefCache(
      apiBaseUrl,
      {
        latitude: location.latitude,
        longitude: location.longitude,
        forecastDate,
        locale,
      },
      lookupController.signal,
    )
      .then(result => {
        if (lookupController.signal.aborted || runIdRef.current !== currentRun) return
        setQuota(result.quota)
        if (result.brief) {
          setContent(result.brief.content)
          setTrace(result.brief.trace)
          setCached(true)
          setStatus('ready')
        } else {
          setStatus('idle')
        }
      })
      .catch(err => {
        if (lookupController.signal.aborted || err instanceof RequestAbortedError) return
        if (runIdRef.current !== currentRun) return
        if (err instanceof HttpStatusError && err.status === 401) {
          onUnauthorized()
          return
        }
        // 快取靜默查詢失敗時維持閒置可點擊狀態，不阻擋首頁其他卡片。
        setStatus('idle')
      })

    return () => {
      lookupController.abort()
      abortActiveStream()
    }
  }, [
    abortActiveStream,
    apiBaseUrl,
    catchRevision,
    forecastDate,
    locale,
    location?.latitude,
    location?.longitude,
    onUnauthorized,
    ownerId,
  ])

  const stop = useCallback(() => {
    runIdRef.current += 1
    abortActiveStream()
    setStatus(location ? 'idle' : 'no_location')
    setLiveSteps([])
    setContent('')
  }, [abortActiveStream, location])

  const generate = useCallback(
    async (forceRefresh = false) => {
      if (!ownerId || !location) return

      abortActiveStream()
      runIdRef.current += 1
      const currentRun = runIdRef.current
      const controller = new AbortController()
      streamControllerRef.current = controller

      setStatus('streaming')
      setError(null)
      setContent('')
      setTrace([])
      setLiveSteps([])
      setCached(false)

      let receivedDone = false
      let receivedError = false

      try {
        await streamDailyBrief(
          apiBaseUrl,
          {
            location: {
              latitude: location.latitude,
              longitude: location.longitude,
              name: location.name || null,
            },
            forecast_date: forecastDate,
            locale,
            force_refresh: forceRefresh,
          },
          event => {
            if (runIdRef.current !== currentRun) return
            if (event.event === 'tool_started') {
              setLiveSteps(prev =>
                appendOrUpdateStep(prev, {
                  key: `${event.step}:${event.tool_name}`,
                  step: event.step,
                  toolName: event.tool_name,
                  i18nKey: event.i18n_key,
                  status: 'running',
                  displayData: event.params_summary,
                  referencedCatchLogIds: [],
                }),
              )
            } else if (event.event === 'tool_finished') {
              setLiveSteps(prev =>
                appendOrUpdateStep(prev, {
                  key: `${event.step}:${event.tool_name}`,
                  step: event.step,
                  toolName: event.tool_name,
                  i18nKey: event.i18n_key,
                  status: event.status,
                  displayData: event.display_data,
                  referencedCatchLogIds: event.referenced_catch_log_ids,
                }),
              )
            } else if (event.event === 'text_delta') {
              setContent(prev => prev + event.text)
            } else if (event.event === 'done') {
              receivedDone = true
              setCached(event.cached)
              setTrace(event.trace)
              if (event.quota) setQuota(event.quota)
              setStatus('ready')
            } else if (event.event === 'error') {
              receivedError = true
              setError({
                code: event.code,
                messageKey: event.message_key,
                retryAfterSeconds: event.retry_after_seconds,
              })
              setStatus('error')
            }
          },
          controller.signal,
        )

        if (runIdRef.current === currentRun && !receivedDone && !receivedError) {
          setError({ code: 'stream_interrupted', messageKey: 'ai.error.network' })
          setStatus('error')
        }
      } catch (err) {
        if (err instanceof RequestAbortedError || controller.signal.aborted) return
        if (runIdRef.current !== currentRun) return
        if (err instanceof HttpStatusError) {
          if (err.status === 401) {
            onUnauthorized()
            return
          }
          const payload = parseAiErrorPayload(err.responseText)
          if (payload) {
            if (payload.quota) setQuota(payload.quota)
            setError({
              code: payload.code,
              messageKey: payload.message_key,
              retryAfterSeconds: payload.retry_after_seconds,
            })
          } else {
            setError({
              code: `http_${err.status}`,
              messageKey: err.status === 503 ? 'ai.error.service_unconfigured' : 'ai.error.internal_error',
            })
          }
          setStatus('error')
          return
        }
        setError({ code: 'network', messageKey: 'ai.error.network' })
        setStatus('error')
      } finally {
        if (streamControllerRef.current === controller) {
          streamControllerRef.current = null
        }
      }
    },
    [abortActiveStream, apiBaseUrl, forecastDate, locale, location, onUnauthorized, ownerId],
  )

  return {
    status,
    content,
    trace,
    liveSteps,
    cached,
    quota,
    error,
    generate,
    stop,
  }
}
