import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { fishSpeciesName } from '../../fish-species/lib/presentation.ts'
import type { CatchLog } from '../api/catchLogTypes.ts'
import { CatchPhotoGallery } from './CatchPhotoGallery.tsx'

// 用相同的標籤和值排列尺寸與釣行摘要。
function DetailValues({ rows }: { rows: [string, ReactNode][] }) {
  return <dl className="catch-detail-fields">
    {rows.map(([label, value]) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
}

// 依瀏覽器時區拆分同一個時間點，並在照片下方依序呈現資訊卡。
export function CatchLogDetails(props: {
  record: CatchLog
  apiBaseUrl: string
  onUnauthorized: () => void
  onApplyPhotoTime: (caughtAt: string) => Promise<boolean>
  onDeletePhoto: (photoId: string) => Promise<boolean>
  busy: boolean
  photoExpanded: boolean
  onExpandPhoto: () => void
}) {
  const { t, i18n } = useTranslation()
  const { record } = props
  const locale = i18n.language
  const caughtAt = new Date(record.caught_at)
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(caughtAt)
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  }).format(caughtAt)
  const number = new Intl.NumberFormat(locale)
  const missing = t('catchLogs.unspecified')
  const tiles: { title: string; value: ReactNode; wide?: boolean }[] = [
    {
      title: t('catchLogs.reading.species'),
      value: fishSpeciesName(record.species, locale, t('fishSpecies.unspecified')),
    },
    {
      title: t('catchLogs.reading.measurements'),
      value: <DetailValues rows={[
        [t('catchLogs.reading.length'), record.length_cm == null ? missing : `${number.format(record.length_cm)} cm`],
        [t('catchLogs.reading.weight'), record.weight_g == null ? missing : `${number.format(record.weight_g)} g`],
      ]} />,
    },
    {
      title: t('catchLogs.reading.summary'),
      value: <DetailValues rows={[
        [t('catchLogs.reading.method'), record.fishing_method ? t(`catchLogs.methods.${record.fishing_method}`) : missing],
        [t('catchLogs.reading.date'), <time dateTime={record.caught_at}>{date}</time>],
        [t('catchLogs.reading.time'), <time dateTime={record.caught_at}>{time}</time>],
      ]} />,
      wide: true,
    },
    { title: t('catchLogs.reading.gear'), value: null },
    { title: t('catchLogs.reading.weather'), value: null },
    { title: t('catchLogs.reading.fishingSpot'), value: null, wide: true },
    { title: t('catchLogs.reading.notes'), value: record.notes?.trim() ? record.notes : null, wide: true },
  ]

  return (
    <article className="catch-detail">
      <CatchPhotoGallery
        apiBaseUrl={props.apiBaseUrl}
        logId={record.id}
        busy={props.busy}
        onUnauthorized={props.onUnauthorized}
        onApplyTime={props.onApplyPhotoTime}
        onDelete={props.onDeletePhoto}
        expanded={props.photoExpanded}
        onExpand={props.onExpandPhoto}
      />
      <div className="catch-detail-content" hidden={props.photoExpanded}>
        <div className="catch-detail-privacy">
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="6" y="10" width="12" height="10" rx="2" />
            <path d="M9 10V7a3 3 0 0 1 6 0v3M12 14v2" strokeLinecap="round" />
          </svg>
          {t('v22.private')}
        </div>
        <div className="catch-detail-bento">
          {tiles.map(({ title, value, wide }) => (
            <section key={title} className={wide ? 'catch-detail-tile catch-detail-tile--wide' : 'catch-detail-tile'}>
              <h3>{title}</h3>
              <div>{value ?? missing}</div>
            </section>
          ))}
        </div>
      </div>
    </article>
  )
}
