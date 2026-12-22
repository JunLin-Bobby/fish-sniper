import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import type { CatchLog } from '../../catch-logs/api/catchLogTypes.ts'
import { fishSpeciesName } from '../../fish-species/lib/presentation.ts'
import type { LiveToolStep, ToolUiTrace } from '../api/aiTypes.ts'
import '../ai.css'

// 可折疊工具執行軌跡元件：串流中預設展開、完成後自動收合，支援點擊連往魚獲詳情。
export function ToolTraceDisclosure(props: {
  streaming: boolean
  liveSteps?: LiveToolStep[]
  trace: ToolUiTrace[]
  catchesById: ReadonlyMap<string, CatchLog>
  onOpenCatchDetail: (id: string) => void
}) {
  const { t, i18n } = useTranslation()
  const { streaming, liveSteps, trace, catchesById, onOpenCatchDetail } = props
  const [expanded, setExpanded] = useState(streaming)

  useEffect(() => {
    if (streaming) setExpanded(true)
    else setExpanded(false)
  }, [streaming])

  const items: Array<{
    key: string
    i18nKey: string
    toolName: string
    status: string
    count: number | null
    refIds: string[]
  }> = streaming && liveSteps && liveSteps.length > 0
    ? liveSteps.map(step => ({
        key: step.key,
        i18nKey: step.i18nKey,
        toolName: step.toolName,
        status: step.status,
        count: typeof step.displayData.count === 'number' ? step.displayData.count : null,
        refIds: step.referencedCatchLogIds,
      }))
    : trace.map((step, index) => ({
        key: `${step.tool_name}-${index}`,
        i18nKey: step.i18n_key,
        toolName: step.tool_name,
        status: step.status,
        count: typeof step.display_data.count === 'number' ? step.display_data.count : null,
        refIds: step.referenced_catch_log_ids,
      }))

  if (items.length === 0) return null

  const hasRunning = items.some(item => item.status === 'running')
  const dotClass = hasRunning
    ? 'running'
    : items.some(item => item.status === 'ok')
      ? 'ok'
      : 'empty'
  const summaryLabel = hasRunning
    ? t('ai.trace.running')
    : t('ai.trace.verifiedCount', { count: items.length })

  return (
    <div className="ai-trace-disclosure">
      <button
        type="button"
        className="ai-trace-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded(prev => !prev)}
      >
        <span className="ai-trace-toggle-left">
          <span className={`ai-trace-dot ${dotClass}`} />
          <span>{summaryLabel}</span>
        </span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          style={{
            transform: expanded ? 'rotate(180deg)' : 'none',
            transition: 'transform 160ms ease',
            flexShrink: 0,
          }}
        />
      </button>

      {expanded && (
        <div className="ai-trace-steps">
          {items.map(step => (
            <div key={step.key} className="ai-trace-row">
              <span className="ai-trace-row-main">
                <span className={`ai-trace-dot ${step.status}`} />
                <span>
                  {t(step.i18nKey, { defaultValue: step.toolName })}
                  {step.count !== null ? ` (${step.count})` : ''}
                </span>
              </span>
              {step.refIds.length > 0 && (
                <span className="ai-ref-chips">
                  {step.refIds.map(cid => {
                    const record = catchesById.get(cid)
                    const label = record
                      ? `${fishSpeciesName(record.species, i18n.language, t('v22.notRecorded'))}${record.length_cm ? ` ${record.length_cm}cm` : ''}`
                      : cid.slice(0, 8)
                    return (
                      <button
                        key={cid}
                        type="button"
                        className="ai-ref-chip"
                        onClick={() => onOpenCatchDetail(cid)}
                      >
                        {label}
                      </button>
                    )
                  })}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
