import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Droplets, Fish, Thermometer, Wind } from 'lucide-react'
import {
  parseInlineSegments,
  type ChatMessageBlock,
} from '../lib/chatBlocksParser.ts'

// 將已解析的 ChatMessageBlock 陣列渲染為天氣三指標條、魚種擬餌卡片與自然對話段落。
export function RichChatMessage(props: {
  blocks: readonly ChatMessageBlock[]
  streaming: boolean
}) {
  const { t } = useTranslation()
  const { blocks, streaming } = props

  if (blocks.length === 0) {
    return streaming ? (
      <div className="ai-rich-body">
        <p className="ai-rich-prose">
          <span className="ai-stream-cursor" aria-hidden="true" />
        </p>
      </div>
    ) : null
  }

  let cursorPlaced = false

  return (
    <div className="ai-rich-body">
      {blocks.map((block, index) => {
        const isLast = index === blocks.length - 1

        if (block.type === 'weather') {
          return (
            <div
              key={`weather-${index}`}
              className="ai-chat-weather-strip"
              role="group"
              aria-label={`${t('ai.chat.weatherTemp')} / ${t('ai.chat.weatherRain')} / ${t('ai.chat.weatherWind')}`}
            >
              <div className="ai-chat-weather-cell">
                <span className="ai-chat-weather-head">
                  <Thermometer size={13} aria-hidden="true" />
                  <span>{t('ai.chat.weatherTemp')}</span>
                </span>
                <strong className="ai-chat-weather-val">{block.temp}</strong>
                {block.tempNote && <small className="ai-chat-weather-note">{block.tempNote}</small>}
              </div>

              <div className="ai-chat-weather-cell">
                <span className="ai-chat-weather-head">
                  <Droplets size={13} aria-hidden="true" />
                  <span>{t('ai.chat.weatherRain')}</span>
                </span>
                <strong className="ai-chat-weather-val">{block.rain}</strong>
                {block.rainNote && <small className="ai-chat-weather-note">{block.rainNote}</small>}
              </div>

              <div className="ai-chat-weather-cell">
                <span className="ai-chat-weather-head">
                  <Wind size={13} aria-hidden="true" />
                  <span>{t('ai.chat.weatherWind')}</span>
                </span>
                <strong className="ai-chat-weather-val">{block.wind}</strong>
                {block.windNote && <small className="ai-chat-weather-note">{block.windNote}</small>}
              </div>
            </div>
          )
        }

        if (block.type === 'recs') {
          return (
            <div
              key={`recs-${index}`}
              className={`ai-chat-rec-grid${block.items.length === 1 ? ' is-single' : ''}`}
            >
              {block.items.map((item, itemIndex) => (
                <article key={`${item.species}-${itemIndex}`} className="ai-chat-rec-card">
                  <div className="ai-chat-rec-head">
                    <span className="ai-chat-rec-species">
                      <Fish size={15} aria-hidden="true" />
                      <strong>{item.species}</strong>
                    </span>
                    {item.window && <span className="ai-chat-rec-window">{item.window}</span>}
                  </div>
                  {item.lures.length > 0 && (
                    <div className="ai-chat-lure-row" aria-label={t('ai.chat.recommendedLures')}>
                      {item.lures.map((lure, lureIndex) => (
                        <span key={`${lure}-${lureIndex}`} className="ai-chat-lure-chip">
                          {lure}
                        </span>
                      ))}
                    </div>
                  )}
                  {item.tip && <p className="ai-chat-rec-tip">{item.tip}</p>}
                </article>
              ))}
            </div>
          )
        }

        const showCursor = streaming && isLast
        if (showCursor) cursorPlaced = true
        const proseLines = block.text.split('\n')

        return (
          <p key={`prose-${index}`} className="ai-rich-prose">
            {proseLines.map((line, lineIndex) => {
              const segments = parseInlineSegments(line)
              return (
                <Fragment key={lineIndex}>
                  {lineIndex > 0 && <br />}
                  {segments.map((seg, segIndex) =>
                    seg.bold ? (
                      <strong key={segIndex}>{seg.text}</strong>
                    ) : (
                      <Fragment key={segIndex}>{seg.text}</Fragment>
                    ),
                  )}
                </Fragment>
              )
            })}
            {showCursor && <span className="ai-stream-cursor" aria-hidden="true" />}
          </p>
        )
      })}
      {streaming && !cursorPlaced && <span className="ai-stream-cursor" aria-hidden="true" />}
    </div>
  )
}
