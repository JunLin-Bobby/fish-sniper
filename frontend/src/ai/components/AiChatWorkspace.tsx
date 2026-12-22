import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Lock, MapPin, Plus, Send, Sparkles, Square, Trash2, X } from 'lucide-react'
import { Button } from '../../components/ui/button.tsx'
import { Card } from '../../components/ui/card.tsx'
import { WorkspaceDialog } from '../../dashboard/components/WorkspaceDialog.tsx'
import type { CatchLog } from '../../catch-logs/api/catchLogTypes.ts'
import { CatchThumbnail } from '../../catch-logs/components/CatchThumbnail.tsx'
import { fishSpeciesName } from '../../fish-species/lib/presentation.ts'
import type { SelectedLocation } from '../../weather/api/weatherTypes.ts'
import type { AiChatState } from '../hooks/useAiChat.ts'
import { hasRichChatBlocks, parseRichChatBlocks } from '../lib/chatBlocksParser.ts'
import { AttachmentCardDeck } from './AttachmentCardDeck.tsx'
import { RichChatMessage } from './RichChatMessage.tsx'
import { ToolTraceDisclosure } from './ToolTraceDisclosure.tsx'
import '../ai.css'

const quickPromptKeys = [
  'ai.prompts.today',
  'ai.prompts.noBite',
] as const

// 呈現 09-b #ai 策略聊天室工作區：單一對話視窗、工具軌跡、快捷提問互斥與浮空五卡附件。
export function AiChatWorkspace(props: {
  apiBaseUrl: string
  chat: AiChatState
  catches: CatchLog[]
  selectedLocation: SelectedLocation | null
  selectedDate: string
  onOpenCatchDetail: (id: string) => void
  onUnauthorized: () => void
}) {
  const { t, i18n } = useTranslation()
  const {
    apiBaseUrl,
    chat,
    catches,
    selectedLocation,
    selectedDate,
    onOpenCatchDetail,
    onUnauthorized,
  } = props

  const [draft, setDraft] = useState('')
  const [deckOpen, setDeckOpen] = useState(false)
  const [confirmClearOpen, setConfirmClearOpen] = useState(false)
  const [limitNotice, setLimitNotice] = useState(false)
  const isComposingRef = useRef(false)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)

  const catchesById = useMemo(
    () => new Map(catches.map(item => [item.id, item])),
    [catches],
  )

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' })
  }, [chat.messages.length, chat.isStreaming])

  useEffect(() => {
    if (!limitNotice) return
    const timer = window.setTimeout(() => setLimitNotice(false), 2600)
    return () => window.clearTimeout(timer)
  }, [limitNotice])

  function handleSubmitText(textToSend: string) {
    const clean = textToSend.trim()
    if (!clean || chat.isStreaming) return
    setDeckOpen(false)
    setDraft('')
    void chat.sendMessage(clean)
  }

  function handleToggleAttach(logId: string) {
    const result = chat.toggleAttachment(logId)
    if (result.limitReached) setLimitNotice(true)
  }

  function renderAttachmentMiniCard(logId: string, removable: boolean) {
    const record = catchesById.get(logId)
    const species = record
      ? fishSpeciesName(record.species, i18n.language, t('v22.notRecorded'))
      : logId.slice(0, 8)
    const dateLabel = record ? record.caught_at.slice(0, 10) : ''
    const sizeSuffix = record?.length_cm !== null && record?.length_cm !== undefined ? ` · ${record.length_cm} cm` : ''

    return (
      <span key={logId} className="ai-attach-mini-card">
        <span className="ai-attach-mini-thumb">
          <CatchThumbnail apiBaseUrl={apiBaseUrl} id={logId} onUnauthorized={onUnauthorized} />
        </span>
        <span className="ai-attach-mini-copy">
          <strong>{species}{sizeSuffix}</strong>
          {dateLabel && <small>{dateLabel}</small>}
        </span>
        {removable && (
          <button
            type="button"
            className="ai-attach-remove"
            onClick={() => chat.removeAttachment(logId)}
            aria-label={t('catchLogs.actions.close')}
          >
            <X size={13} aria-hidden="true" />
          </button>
        )}
      </span>
    )
  }

  const locationSummary = selectedLocation
    ? selectedLocation.name || `${selectedLocation.latitude.toFixed(4)}, ${selectedLocation.longitude.toFixed(4)}`
    : t('ai.chat.noLocationContext')

  return (
    <section className="ai-chat-workspace" aria-label={t('v22.nav.ai')}>
      <div className="ai-chat-header">
        <div className="ai-chat-title-group">
          <h1>{t('v22.nav.ai')}</h1>
          <span className="ai-pill">
            <Lock size={12} aria-hidden="true" />
            {t('v22.private')}
          </span>
        </div>
        <div className="ai-chat-head-controls">
          {chat.quota && (
            <span className="ai-pill">
              <Sparkles size={12} aria-hidden="true" />
              {t('ai.chat.quotaLeft', {
                remaining: chat.quota.remaining,
                limit: chat.quota.limit,
              })}
            </span>
          )}
          {chat.messages.length > 0 && (
            <Button
              type="button"
              variant="outline"
              disabled={chat.isStreaming || chat.isClearing}
              onClick={() => setConfirmClearOpen(true)}
            >
              <Trash2 size={14} aria-hidden="true" />
              {t('ai.chat.clear')}
            </Button>
          )}
        </div>
      </div>

      <Card className={`panel-card ai-chat-card ${deckOpen ? 'deck-open' : ''}`}>
        <div className="ai-chat-context-bar">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={13} aria-hidden="true" />
            {locationSummary} · {selectedDate}
          </span>
          {limitNotice && (
            <strong style={{ color: 'var(--fs-cyan)' }}>{t('ai.attach.maxNotice')}</strong>
          )}
        </div>

        <div className="ai-chat-stage">
          <div className="ai-chat-messages" aria-live="polite">
            {chat.hasMore && (
              <div className="ai-load-more-row">
                <Button
                  type="button"
                  variant="outline"
                  disabled={chat.isLoadingMore}
                  onClick={() => void chat.loadMore()}
                >
                  {chat.isLoadingMore ? t('ai.chat.loadingMore') : t('ai.chat.loadMore')}
                </Button>
              </div>
            )}

            {chat.isLoadingHistory ? (
              <div className="ai-bubble assistant">
                <p className="ai-stream-text" style={{ color: 'var(--fs-muted)' }}>
                  {t('ai.chat.loadingHistory')}
                </p>
              </div>
            ) : chat.messages.length === 0 ? (
              <div className="ai-bubble assistant">
                <strong style={{ fontSize: 15 }}>{t('ai.chat.welcomeTitle')}</strong>
                <p className="ai-stream-text" style={{ color: 'var(--fs-muted)' }}>
                  {t('ai.chat.welcomeText')}
                </p>
              </div>
            ) : null}

            {chat.messages.map(message => {
              const richBlocks =
                message.role === 'assistant'
                  ? parseRichChatBlocks(message.content, Boolean(message.streaming))
                  : null
              const isRichAssistant = richBlocks !== null && hasRichChatBlocks(richBlocks)

              return (
                <div
                  key={message.id}
                  className={`ai-bubble ${message.role}${isRichAssistant ? ' has-rich' : ''}`}
                >
                  {message.role === 'user' && message.attachedCatchLogIds && message.attachedCatchLogIds.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {message.attachedCatchLogIds.map(id => renderAttachmentMiniCard(id, false))}
                    </div>
                  )}

                  {message.role === 'assistant' && (
                    <ToolTraceDisclosure
                      streaming={Boolean(message.streaming)}
                      liveSteps={message.liveSteps}
                      trace={message.trace}
                      catchesById={catchesById}
                      onOpenCatchDetail={onOpenCatchDetail}
                    />
                  )}

                  {message.role === 'assistant' && richBlocks ? (
                    <RichChatMessage blocks={richBlocks} streaming={Boolean(message.streaming)} />
                  ) : (
                    <p className="ai-stream-text">
                      {message.content}
                      {message.streaming && <span className="ai-stream-cursor" aria-hidden="true" />}
                    </p>
                  )}

                  {message.aborted && (
                    <span className="ai-bubble-aborted">{t('ai.chat.abortedNote')}</span>
                  )}
                </div>
              )
            })}

            {chat.error && (
              <div className="ai-alert-box" role="alert">
                <div>
                  <strong>{t(chat.error.messageKey, { defaultValue: t('ai.error.internal_error') })}</strong>
                  {chat.error.retryAfterSeconds !== undefined && (
                    <small style={{ display: 'block', marginTop: 4 }}>
                      {t('ai.error.retryAfter', { seconds: chat.error.retryAfterSeconds })}
                    </small>
                  )}
                </div>
                <button
                  type="button"
                  className="ai-attach-remove"
                  onClick={chat.dismissError}
                  aria-label={t('catchLogs.actions.close')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {deckOpen && (
            <AttachmentCardDeck
              apiBaseUrl={apiBaseUrl}
              catches={catches}
              attachedIds={chat.attachedCatchLogIds}
              onToggleAttach={handleToggleAttach}
              onClose={() => setDeckOpen(false)}
              onUnauthorized={onUnauthorized}
            />
          )}
        </div>

        {/* 快捷提問列與浮空附件卡片互斥顯示（展開卡片時由 CSS 隱藏並讓出空間） */}
        <div className="ai-prompt-strip" aria-label={t('ai.prompts.label')}>
          {quickPromptKeys.map(key => (
            <button
              key={key}
              type="button"
              className="ai-prompt-chip"
              disabled={chat.isStreaming}
              onClick={() => handleSubmitText(t(key))}
            >
              {t(key)}
            </button>
          ))}
        </div>

        {chat.attachedCatchLogIds.length > 0 && (
          <div className="ai-attach-strip">
            {chat.attachedCatchLogIds.map(id => renderAttachmentMiniCard(id, true))}
            <span className="ai-attach-note">{t('ai.attach.textOnlyNote')}</span>
          </div>
        )}

        <form
          className="ai-composer"
          onSubmit={e => {
            e.preventDefault()
            handleSubmitText(draft)
          }}
        >
          <button
            type="button"
            className={`ai-attach-trigger ${deckOpen ? 'open' : ''}`}
            disabled={chat.isStreaming}
            aria-expanded={deckOpen}
            aria-label={t('ai.attach.openBtn')}
            onClick={() => setDeckOpen(prev => !prev)}
          >
            <Plus size={18} aria-hidden="true" />
            {chat.attachedCatchLogIds.length > 0 && (
              <span className="ai-attach-count">{chat.attachedCatchLogIds.length}</span>
            )}
          </button>

          <textarea
            className="ai-composer-textarea"
            rows={1}
            maxLength={1000}
            value={draft}
            disabled={chat.isStreaming}
            placeholder={t('ai.chat.placeholder')}
            aria-label={t('ai.chat.placeholder')}
            onCompositionStart={() => { isComposingRef.current = true }}
            onCompositionEnd={() => { isComposingRef.current = false }}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && !isComposingRef.current) {
                e.preventDefault()
                handleSubmitText(draft)
              }
            }}
          />

          {chat.isStreaming ? (
            <Button type="button" variant="outline" onClick={chat.stop}>
              <Square size={14} aria-hidden="true" />
              {t('ai.stop')}
            </Button>
          ) : (
            <Button
              type="submit"
              disabled={!draft.trim()}
              aria-label={t('ai.chat.send')}
            >
              <Send size={16} aria-hidden="true" />
            </Button>
          )}
        </form>
      </Card>

      {confirmClearOpen && (
        <WorkspaceDialog
          title={t('ai.chat.clearConfirmTitle')}
          onClose={() => setConfirmClearOpen(false)}
        >
          <div style={{ display: 'grid', gap: 16 }}>
            <p className="ai-stream-text" style={{ color: 'var(--fs-muted)' }}>
              {t('ai.chat.clearConfirmText')}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <Button type="button" variant="outline" onClick={() => setConfirmClearOpen(false)}>
                {t('catchLogs.actions.cancel')}
              </Button>
              <Button
                type="button"
                disabled={chat.isClearing}
                onClick={async () => {
                  const ok = await chat.clearHistory()
                  if (ok) setConfirmClearOpen(false)
                }}
              >
                {t('ai.chat.clearConfirmBtn')}
              </Button>
            </div>
          </div>
        </WorkspaceDialog>
      )}
    </section>
  )
}
