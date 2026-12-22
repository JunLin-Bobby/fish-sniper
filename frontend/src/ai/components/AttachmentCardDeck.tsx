import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Plus, X } from 'lucide-react'
import { Button } from '../../components/ui/button.tsx'
import type { CatchLog } from '../../catch-logs/api/catchLogTypes.ts'
import { CatchThumbnail } from '../../catch-logs/components/CatchThumbnail.tsx'
import { fishSpeciesName } from '../../fish-species/lib/presentation.ts'
import '../ai.css'

function deckOffsetForIndex(idx: number, centerIdx: number, count: number): number | null {
  if (count <= 1) return 0
  let diff = (idx - centerIdx + count) % count
  if (diff > Math.floor(count / 2)) diff -= count
  if (Math.abs(diff) > 2) return null
  return diff
}

function GameChevron(props: { direction: 'prev' | 'next' }) {
  const path = props.direction === 'prev' ? 'M22 6 L6 22 L22 38' : 'M6 6 L22 22 L6 38'
  return (
    <svg viewBox="0 0 28 44" aria-hidden="true">
      <path
        d={path}
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

// 09-b 無背景浮空五卡附件選擇器：直接疊加於聊天區上層、粗體遊戲箭頭、原地滑動零閃爍。
export function AttachmentCardDeck(props: {
  apiBaseUrl: string
  catches: CatchLog[]
  attachedIds: string[]
  onToggleAttach: (logId: string) => void
  onClose: () => void
  onUnauthorized: () => void
}) {
  const { t, i18n } = useTranslation()
  const { apiBaseUrl, catches, attachedIds, onToggleAttach, onClose, onUnauthorized } = props
  const [centerIndex, setCenterIndex] = useState(0)
  const [touchRevealId, setTouchRevealId] = useState<string | null>(null)
  const touchStartXRef = useRef<number | null>(null)

  const count = catches.length
  const safeCenter = count > 0 ? ((centerIndex % count) + count) % count : 0
  const centerRecord = count > 0 ? catches[safeCenter] : null
  const centerAttached = centerRecord ? attachedIds.includes(centerRecord.id) : false

  // 鍵盤左右鍵切換卡片，Esc 關閉浮空選擇器（不干擾輸入框打字）。
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      const isTyping = target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (!isTyping && count > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault()
        const delta = e.key === 'ArrowRight' ? 1 : -1
        setCenterIndex(prev => ((prev + delta) % count + count) % count)
        setTouchRevealId(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [count, onClose])

  function stepDeck(delta: number) {
    if (count <= 1) return
    setCenterIndex(prev => ((prev + delta) % count + count) % count)
    setTouchRevealId(null)
  }

  return (
    <div
      className="ai-deck-overlay"
      role="region"
      aria-label={t('ai.attach.deckLabel')}
      onClick={e => {
        // 點擊卡片、按鈕以外的透明空白處立即收合浮空層。
        const target = e.target as HTMLElement
        if (!target.closest('button')) onClose()
      }}
    >
      <div className="ai-deck-head">
        <div className="ai-deck-tabs" role="tablist">
          <button type="button" role="tab" aria-selected="true" className="ai-deck-tab active">
            {t('ai.attach.catchTab')} ({count})
          </button>
        </div>
        <div className="ai-deck-meta">
          <span className="ai-deck-count">{attachedIds.length} / 3</span>
          <button
            type="button"
            className="ai-deck-close"
            onClick={onClose}
            aria-label={t('catchLogs.actions.close')}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      {count === 0 ? (
        <div className="ai-deck-empty">{t('ai.attach.empty')}</div>
      ) : (
        <>
          <div
            className="ai-deck-stage"
            onTouchStart={e => {
              if (e.touches.length === 1) touchStartXRef.current = e.touches[0].clientX
            }}
            onTouchEnd={e => {
              if (touchStartXRef.current === null) return
              const dx = (e.changedTouches[0]?.clientX ?? touchStartXRef.current) - touchStartXRef.current
              touchStartXRef.current = null
              if (Math.abs(dx) >= 36) stepDeck(dx < 0 ? 1 : -1)
            }}
          >
            <button
              type="button"
              className="ai-deck-arrow prev"
              onClick={() => stepDeck(-1)}
              aria-label={t('ai.attach.prevCard')}
            >
              <GameChevron direction="prev" />
            </button>

            <div className="ai-deck-viewport">
              <div className="ai-deck-track">
                {catches.map((record, idx) => {
                  const offset = deckOffsetForIndex(idx, safeCenter, count)
                  const offsetAttr = offset === null ? 'hidden' : String(offset)
                  const attached = attachedIds.includes(record.id)
                  const revealed = touchRevealId === record.id
                  const species = fishSpeciesName(record.species, i18n.language, t('v22.notRecorded'))
                  const dateLabel = record.caught_at.slice(0, 10)
                  const sizeLabel = record.length_cm !== null ? `${record.length_cm} cm` : '—'

                  return (
                    <button
                      key={record.id}
                      type="button"
                      className={`ai-deck-card ${attached ? 'attached' : ''} ${revealed ? 'touch-revealed' : ''}`}
                      data-offset={offsetAttr}
                      tabIndex={offset === null ? -1 : 0}
                      aria-hidden={offset === null || undefined}
                      aria-label={`${species} ${dateLabel} ${sizeLabel}`}
                      onTouchStart={() => setTouchRevealId(record.id)}
                      onClick={() => {
                        if (idx !== safeCenter) {
                          setCenterIndex(idx)
                          setTouchRevealId(record.id)
                        } else {
                          onToggleAttach(record.id)
                          setTouchRevealId(record.id)
                        }
                      }}
                    >
                      <CatchThumbnail
                        apiBaseUrl={apiBaseUrl}
                        id={record.id}
                        onUnauthorized={onUnauthorized}
                      />
                      {attached && (
                        <span className="ai-deck-attached-badge" aria-hidden="true">
                          <Check size={12} />
                        </span>
                      )}
                      {/* 魚獲卡下緣漸層資訊：嚴格只顯示日期、魚種、體長 */}
                      <span className="ai-deck-reveal">
                        <span className="ai-deck-reveal-date">{dateLabel}</span>
                        <span className="ai-deck-reveal-species">{species}</span>
                        <span className="ai-deck-reveal-size">{sizeLabel}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <button
              type="button"
              className="ai-deck-arrow next"
              onClick={() => stepDeck(1)}
              aria-label={t('ai.attach.nextCard')}
            >
              <GameChevron direction="next" />
            </button>
          </div>

          <div className="ai-deck-footer">
            <Button
              type="button"
              variant={centerAttached ? 'outline' : 'secondary'}
              onClick={() => {
                if (centerRecord) onToggleAttach(centerRecord.id)
              }}
            >
              {centerAttached ? <X size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
              {centerAttached ? t('ai.attach.removeCenter') : t('ai.attach.addCenter')}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
