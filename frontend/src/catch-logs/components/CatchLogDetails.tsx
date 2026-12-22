import { Button } from '../../components/ui/button.tsx'
import { Card } from '../../components/ui/card.tsx'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { fishSpeciesName } from '../../fish-species/lib/presentation.ts'
import { formatGearSetupParts } from '../../gear/lib/gearPresentation.ts'
import type { CatchLog } from '../api/catchLogTypes.ts'
import { CatchPhotoGallery } from './CatchPhotoGallery.tsx'

// 標籤與值共用排版，量測值與時間可在較窄的卡片內換行。
function DetailValue({ label, children }: { label: string; children: ReactNode }) {
  return <div className="catch-value">
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
}

// 詳情與表單共用四區排列，時間由單一 caught_at 轉成當地時間。
export function CatchLogDetails(props: {
  record: CatchLog
  apiBaseUrl: string
  onUnauthorized: () => void
  onApplyPhotoTime: (caughtAt: string) => Promise<boolean>
  onDeletePhoto: (photoId: string) => Promise<boolean>
  busy: boolean
  onShowOnMap?: () => void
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

  return <article className="catch-detail">
    <CatchPhotoGallery apiBaseUrl={props.apiBaseUrl} logId={record.id}
      busy={props.busy} onUnauthorized={props.onUnauthorized} onApplyTime={props.onApplyPhotoTime}
      onDelete={props.onDeletePhoto} />
    <div className="catch-sections">
      <Card asChild className="catch-section rounded-xl">
        <section>
          <div className="catch-section-heading">
            <h3>{t('catchLogs.reading.fishInfo')}</h3>
            <span className="catch-detail-privacy">
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <rect x="6" y="10" width="12" height="10" rx="2" />
                <path d="M9 10V7a3 3 0 0 1 6 0v3M12 14v2" strokeLinecap="round" />
              </svg>
              {t('v22.private')}
            </span>
          </div>
          <div className="catch-values">
            <dl className="catch-detail-species-row">
              <DetailValue label={t('catchLogs.reading.species')}>
                <span className="catch-detail-species">{fishSpeciesName(record.species, locale, t('fishSpecies.unspecified'))}</span>
              </DetailValue>
            </dl>
            <dl className="stat-trio">
              <DetailValue label={t('catchLogs.reading.length')}>{record.length_cm == null ? missing : number.format(record.length_cm) + ' cm'}</DetailValue>
              <DetailValue label={t('catchLogs.reading.weight')}>{record.weight_g == null ? missing : number.format(record.weight_g) + ' g'}</DetailValue>
              <DetailValue label={t('catchLogs.reading.weather')}>{missing}</DetailValue>
            </dl>
            <dl className="catch-field-pair">
              <DetailValue label={t('catchLogs.reading.date')}><time dateTime={record.caught_at}>{date}</time></DetailValue>
              <DetailValue label={t('catchLogs.reading.time')}><time dateTime={record.caught_at}>{time}</time></DetailValue>
            </dl>
            <dl className="catch-values">
              <DetailValue label={t('catchLogs.reading.notes')}>{record.notes?.trim() ? record.notes : missing}</DetailValue>
            </dl>
          </div>
        </section>
      </Card>
      <Card asChild className="catch-section catch-section--recessed rounded-xl">
        <section>
          <h3>{t('catchLogs.reading.methodGear')}</h3>
          <dl className="catch-field-pair">
            <DetailValue label={t('catchLogs.reading.method')}>{record.fishing_method ? t('catchLogs.methods.' + record.fishing_method) : missing}</DetailValue>
            <DetailValue label={t('catchLogs.reading.gear')}>
              {record.gear_setup ? (
                <>
                  <span>{record.gear_setup.name}</span>
                  <span className="catch-detail-gear-parts">{formatGearSetupParts(record.gear_setup)}</span>
                </>
              ) : missing}
            </DetailValue>
          </dl>
        </section>
      </Card>
      <Card asChild className="catch-section rounded-xl">
        <section>
          <h3>{t('catchLogs.reading.map')}</h3>
          <p className="catch-meta-text">{record.location ? t('fishingMap.locationSet') : missing}</p>
          {record.location && props.onShowOnMap && <Button type="button" variant="outline" disabled={props.busy} onClick={props.onShowOnMap}>
            {t('fishingMap.showOnMap')}
          </Button>}
        </section>
      </Card>
    </div>
  </article>
}
