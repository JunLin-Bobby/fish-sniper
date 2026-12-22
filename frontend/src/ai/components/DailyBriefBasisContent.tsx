import { useTranslation } from 'react-i18next'
import type { CatchLog } from '../../catch-logs/api/catchLogTypes.ts'
import { fishSpeciesName } from '../../fish-species/lib/presentation.ts'
import type { ToolUiTrace } from '../api/aiTypes.ts'
import '../ai.css'

// 在共用「建議依據」彈窗中列出本次 AI 實際查證的工具步驟與可點擊開啟詳情的魚獲清單。
export function DailyBriefBasisContent(props: {
  trace: ToolUiTrace[]
  catchesById: ReadonlyMap<string, CatchLog>
  onOpenCatchDetail: (id: string) => void
}) {
  const { t, i18n } = useTranslation()
  const { trace, catchesById, onOpenCatchDetail } = props

  if (trace.length === 0) {
    return <p className="ai-stream-text" style={{ color: 'var(--fs-muted)' }}>{t('ai.basis.empty')}</p>
  }

  const referencedIds = Array.from(
    new Set(trace.flatMap(step => step.referenced_catch_log_ids)),
  )

  return (
    <div className="ai-basis-list">
      {trace.map((step, index) => (
        <div key={`${step.tool_name}-${index}`} className="ai-basis-card">
          <div className="ai-trace-row">
            <span className="ai-trace-row-main">
              <span className={`ai-trace-dot ${step.status}`} />
              <strong>{t(step.i18n_key, { defaultValue: step.tool_name })}</strong>
            </span>
            <small>{t(`ai.trace.status.${step.status}`, { defaultValue: step.status })}</small>
          </div>
          {typeof step.display_data.count === 'number' && (
            <small>
              {step.display_data.count > 0
                ? t('ai.basis.matchedCount', { count: step.display_data.count })
                : t('ai.basis.zeroCatchesNote')}
            </small>
          )}
        </div>
      ))}

      {referencedIds.length > 0 && (
        <div className="ai-basis-card">
          <strong>{t('ai.basis.referencedCatches')}</strong>
          <div className="ai-ref-chips">
            {referencedIds.map(id => {
              const record = catchesById.get(id)
              const label = record
                ? `${record.caught_at.slice(0, 10)} · ${fishSpeciesName(record.species, i18n.language, t('v22.notRecorded'))}${record.length_cm ? ` ${record.length_cm}cm` : ''}`
                : id.slice(0, 8)
              return (
                <button
                  key={id}
                  type="button"
                  className="ai-ref-chip"
                  onClick={() => onOpenCatchDetail(id)}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
