import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  MapPin,
  RotateCcw,
  Sparkles,
  Square,
  Wind,
} from 'lucide-react'
import { Button } from '../../components/ui/button.tsx'
import { Card } from '../../components/ui/card.tsx'
import type { DailyWeather, SelectedLocation } from '../../weather/api/weatherTypes.ts'
import type { AiLocale } from '../api/aiTypes.ts'
import type { DailyBriefState } from '../hooks/useDailyBrief.ts'
import { parseDailyBriefContent } from '../lib/sseParser.ts'
import '../ai.css'

function formatCoordinates(location: SelectedLocation): string {
  const latDir = location.latitude >= 0 ? 'N' : 'S'
  const lonDir = location.longitude >= 0 ? 'E' : 'W'
  return `${Math.abs(location.latitude).toFixed(4)}°${latDir}, ${Math.abs(location.longitude).toFixed(4)}°${lonDir}`
}

function rainNoteKey(rainPct: number | null | undefined): string {
  if (rainPct === null || rainPct === undefined) return 'ai.brief.weatherPending'
  if (rainPct <= 20) return 'ai.brief.rainLow'
  if (rainPct <= 45) return 'ai.brief.rainMid'
  return 'ai.brief.rainHigh'
}

function windNoteKey(windMps: number | null | undefined): string {
  if (windMps === null || windMps === undefined) return 'ai.brief.weatherPending'
  if (windMps <= 2.2) return 'ai.brief.windSmooth'
  if (windMps <= 3.6) return 'ai.brief.windBreezy'
  return 'ai.brief.windGusty'
}

// 呈現 09-a 首頁 AI 當日策略卡片（結構化指標與雙魚種左右輪播建議；推薦程度徽章暫時隱藏）。
export function DailyBriefCard(props: {
  brief: DailyBriefState
  location: SelectedLocation | null
  forecastDate: string
  weather: DailyWeather | null
  locale: AiLocale
  onOpenBasis: () => void
}) {
  const { t } = useTranslation()
  const { brief, location, forecastDate, weather, locale, onOpenBasis } = props
  const [adviceIndex, setAdviceIndex] = useState(0)
  const swipeStartXRef = useRef<number | null>(null)

  const parsed = useMemo(
    () => parseDailyBriefContent(brief.content, weather, locale),
    [brief.content, locale, weather],
  )

  // 地點、日期或重新生成內容改變時，將魚種建議輪播重設回第一頁。
  useEffect(() => {
    setAdviceIndex(0)
  }, [location?.latitude, location?.longitude, forecastDate, brief.status])

  const rainPct = weather?.summary.precipitation_probability_max_pct ?? null
  const windMps = weather?.summary.wind_speed_max_mps ?? null
  const coordsLabel = location ? formatCoordinates(location) : ''

  const nearbyCount = useMemo(() => {
    const traces = brief.status === 'streaming'
      ? brief.liveSteps.map(s => ({ tool_name: s.toolName, display_data: s.displayData }))
      : brief.trace
    const catchTrace = traces.find(
      item => item.tool_name === 'get_nearby_catch_logs' || item.tool_name === 'search_my_catch_logs',
    )
    const count = catchTrace?.display_data?.count
    return typeof count === 'number' ? count : null
  }, [brief.liveSteps, brief.status, brief.trace])

  const slideCount = parsed.speciesAdvice.length
  const safeSlideIndex = slideCount > 0 ? ((adviceIndex % slideCount) + slideCount) % slideCount : 0

  function shiftSlide(delta: number) {
    if (slideCount <= 1) return
    setAdviceIndex(prev => ((prev + delta) % slideCount + slideCount) % slideCount)
  }

  function renderStructuredHeaderAndKpis() {
    if (!location) return null
    const catchBadgeText =
      nearbyCount !== null && nearbyCount > 0
        ? t('ai.brief.refCatches', { count: nearbyCount })
        : t('ai.brief.forecastOnlyTag')

    return (
      <>
        <div className="ai-brief-hero">
          <div className="ai-brief-spot">
            <span className="ai-brief-spot-icon" aria-hidden="true">
              <MapPin size={16} />
            </span>
            <div className="ai-brief-spot-copy">
              <div className="ai-brief-spot-row">
                <span className="ai-brief-spot-label">{t('ai.brief.spotLabel')}</span>
                <span className="ai-brief-spot-tag">{catchBadgeText}</span>
              </div>
              <strong className="ai-brief-coords">{coordsLabel}</strong>
              <span className="ai-brief-spot-sub">{t('ai.brief.spotPendingName')}</span>
            </div>
          </div>
        </div>

        <div className="ai-brief-kpis">
          <div className="ai-kpi-tile">
            <span className="ai-kpi-label">
              <Droplets aria-hidden="true" />
              {t('ai.brief.rainLabel')}
            </span>
            <strong className="ai-kpi-value">{rainPct !== null ? `${Math.round(rainPct)}%` : '—'}</strong>
            <span className="ai-kpi-sub">{t(rainNoteKey(rainPct))}</span>
          </div>
          <div className="ai-kpi-tile">
            <span className="ai-kpi-label">
              <Wind aria-hidden="true" />
              {t('ai.brief.windLabel')}
            </span>
            <strong className="ai-kpi-value">{windMps !== null ? `${windMps.toFixed(1)} m/s` : '—'}</strong>
            <span className="ai-kpi-sub">{t(windNoteKey(windMps))}</span>
          </div>
          <div className="ai-kpi-tile is-window">
            <div>
              <span className="ai-kpi-label">
                <Clock aria-hidden="true" />
                {t('ai.brief.windowLabel')}
              </span>
              <strong className="ai-kpi-value">{parsed.bestWindow}</strong>
            </div>
            <span className="ai-kpi-sub">
              {t('ai.brief.altWindow', { window: parsed.altWindow })}
            </span>
          </div>
        </div>
      </>
    )
  }

  return (
    <Card asChild className="panel-card ai-daily-brief">
      <section aria-label={t('v22.daily')}>
        <div className="ai-brief-head">
          <div className="ai-brief-head-left">
            <span className="ai-pill">
              <Sparkles size={13} aria-hidden="true" />
              {t('ai.brief.tag')}
            </span>
            {brief.status === 'ready' && brief.cached && (
              <span className="ai-cached-pill">
                <Check size={12} aria-hidden="true" />
                {t('ai.brief.cached')}
              </span>
            )}
          </div>
          <button type="button" className="text-action" onClick={onOpenBasis}>
            {t('v22.basis')}
          </button>
        </div>

        {brief.status === 'no_location' && (
          <>
            <p className="ai-stream-text" style={{ color: 'var(--fs-muted)' }}>
              {t('ai.brief.noLocation')}
            </p>
            <div className="ai-brief-foot">
              <div className="ai-brief-actions">
                <Button type="button" disabled>
                  <Sparkles size={15} aria-hidden="true" />
                  {t('ai.brief.generate')}
                </Button>
                <Button asChild variant="secondary">
                  <a href="#ai">{t('v22.plan')} →</a>
                </Button>
              </div>
            </div>
          </>
        )}

        {brief.status === 'idle' && location && (
          <>
            <div>
              <h3 style={{ fontSize: 17, marginBottom: 4 }}>{t('ai.brief.idleTitle')}</h3>
              <p className="ai-stream-text" style={{ color: 'var(--fs-muted)' }}>
                {t('ai.brief.idleText')}
              </p>
            </div>
            <div className="ai-idle-preview" aria-hidden="true">
              <div className="ai-idle-slot">
                <small><Droplets size={12} />{t('ai.brief.rainLabel')}</small>
                <span>{rainPct !== null ? `${Math.round(rainPct)}%` : '— %'}</span>
              </div>
              <div className="ai-idle-slot">
                <small><Wind size={12} />{t('ai.brief.windLabel')}</small>
                <span>{windMps !== null ? `${windMps.toFixed(1)} m/s` : '— m/s'}</span>
              </div>
              <div className="ai-idle-slot is-window">
                <small><Clock size={12} />{t('ai.brief.windowLabel')}</small>
                <span>— : —</span>
              </div>
            </div>
            <span className="ai-idle-coord">
              <MapPin size={13} aria-hidden="true" />
              <span>{coordsLabel} · {forecastDate}</span>
            </span>
            <div className="ai-brief-foot">
              <div className="ai-brief-actions">
                <Button type="button" onClick={() => void brief.generate(false)}>
                  <Sparkles size={15} aria-hidden="true" />
                  {t('ai.brief.generate')}
                </Button>
                <Button asChild variant="secondary">
                  <a href="#ai">{t('v22.plan')} →</a>
                </Button>
              </div>
            </div>
          </>
        )}

        {brief.status === 'streaming' && (
          <>
            {brief.liveSteps.length > 0 && (
              <div className="ai-trace-pills" aria-live="polite">
                {brief.liveSteps.map(step => (
                  <span key={step.key} className="ai-trace-pill">
                    <span className={`ai-trace-dot ${step.status}`} />
                    {t(step.i18nKey, { defaultValue: step.toolName })}
                  </span>
                ))}
              </div>
            )}
            {brief.content.length > 0 && renderStructuredHeaderAndKpis()}
            <div className="ai-brief-advice">
              <div className="ai-advice-head">
                <span className="ai-advice-title">{t('ai.brief.adviceSectionTitle')}</span>
              </div>
              {parsed.speciesAdvice[0] && (
                <div className="ai-species-row">
                  <span className="ai-species-badge">{t('ai.brief.recSpeciesLabel')}</span>
                  <strong className="ai-species-name">{parsed.speciesAdvice[0].species}</strong>
                  {parsed.speciesAdvice[0].tag && (
                    <span className="ai-species-meta">{parsed.speciesAdvice[0].tag}</span>
                  )}
                </div>
              )}
              <p className="ai-stream-text">
                {parsed.speciesAdvice[0]?.advice || ''}
                <span className="ai-stream-cursor" aria-hidden="true" />
              </p>
            </div>
            <div className="ai-brief-foot">
              <Button type="button" variant="outline" onClick={brief.stop}>
                <Square size={14} aria-hidden="true" />
                {t('ai.stop')}
              </Button>
            </div>
          </>
        )}

        {brief.status === 'ready' && (
          <>
            {renderStructuredHeaderAndKpis()}
            <div className="ai-brief-advice">
              <div className="ai-advice-head">
                <span className="ai-advice-title">{t('ai.brief.adviceSectionTitle')}</span>
                {slideCount > 1 && (
                  <div className="ai-advice-nav">
                    <button
                      type="button"
                      className="ai-advice-arrow"
                      onClick={() => shiftSlide(-1)}
                      aria-label={t('ai.brief.prevSpecies')}
                    >
                      <ChevronLeft size={14} aria-hidden="true" />
                    </button>
                    <div className="ai-advice-dots" role="tablist" aria-label={t('ai.brief.recSpeciesLabel')}>
                      {parsed.speciesAdvice.map((item, idx) => (
                        <button
                          key={`${item.species}-${idx}`}
                          type="button"
                          role="tab"
                          aria-selected={idx === safeSlideIndex}
                          aria-label={item.species}
                          className={`ai-advice-dot ${idx === safeSlideIndex ? 'active' : ''}`}
                          onClick={() => setAdviceIndex(idx)}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      className="ai-advice-arrow"
                      onClick={() => shiftSlide(1)}
                      aria-label={t('ai.brief.nextSpecies')}
                    >
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
              <div
                className="ai-advice-viewport"
                onTouchStart={e => {
                  if (e.touches.length === 1) swipeStartXRef.current = e.touches[0].clientX
                }}
                onTouchEnd={e => {
                  if (swipeStartXRef.current === null) return
                  const dx = (e.changedTouches[0]?.clientX ?? swipeStartXRef.current) - swipeStartXRef.current
                  swipeStartXRef.current = null
                  if (Math.abs(dx) >= 32) shiftSlide(dx < 0 ? 1 : -1)
                }}
              >
                <div
                  className="ai-advice-track"
                  style={{ transform: `translateX(-${safeSlideIndex * 100}%)` }}
                >
                  {parsed.speciesAdvice.map((item, idx) => (
                    <div key={`${item.species}-${idx}`} className="ai-advice-slide">
                      <div className="ai-species-row">
                        <span className="ai-species-badge">{t('ai.brief.recSpeciesLabel')}</span>
                        <strong className="ai-species-name">{item.species}</strong>
                        {item.tag && <span className="ai-species-meta">{item.tag}</span>}
                      </div>
                      <p className="ai-stream-text">{item.advice}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="ai-brief-foot">
              <small>
                {forecastDate} · {t('ai.trace.verifiedCount', { count: brief.trace.length })}
              </small>
              <div className="ai-brief-actions">
                <Button type="button" variant="outline" onClick={() => void brief.generate(true)}>
                  <RotateCcw size={14} aria-hidden="true" />
                  {t('ai.brief.regenerate')}
                </Button>
                <Button asChild variant="secondary">
                  <a href="#ai">{t('v22.plan')} →</a>
                </Button>
              </div>
            </div>
          </>
        )}

        {brief.status === 'error' && (
          <>
            <div className="ai-alert-box" role="alert">
              <div>
                <strong>{t(brief.error?.messageKey ?? 'ai.error.internal_error')}</strong>
                {brief.error?.retryAfterSeconds !== undefined && (
                  <small style={{ display: 'block', marginTop: 4 }}>
                    {t('ai.error.retryAfter', { seconds: brief.error.retryAfterSeconds })}
                  </small>
                )}
              </div>
            </div>
            <div className="ai-brief-foot">
              <div className="ai-brief-actions">
                <Button type="button" onClick={() => void brief.generate(false)}>
                  <RotateCcw size={14} aria-hidden="true" />
                  {t('ai.retry')}
                </Button>
                <Button asChild variant="secondary">
                  <a href="#ai">{t('v22.plan')} →</a>
                </Button>
              </div>
            </div>
          </>
        )}
      </section>
    </Card>
  )
}
