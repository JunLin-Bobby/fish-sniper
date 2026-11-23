import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CatchLocation, MapBounds } from '../../catch-logs/api/catchLogTypes.ts'
import { formatCaughtAt } from '../../catch-logs/lib/catchLogPresentation.ts'
import { fishSpeciesName } from '../../fish-species/lib/presentation.ts'
import { useCatchMapMarkers } from '../hooks/useCatchMapMarkers.ts'
import { LocatedFishingMap } from './LocatedFishingMap.tsx'

export type FishingMapTarget = { id: string; location: CatchLocation }

// 回顧模式用目前視野顯示私人圖釘，完整詳情交給既有魚獲彈窗。
export function FishingMapWorkspace({ apiBaseUrl, revision, target, onUnauthorized, onOpenDetail, onCreate, createDisabled }: {
  apiBaseUrl: string
  revision: number
  target: FishingMapTarget | null
  onUnauthorized: () => void
  onOpenDetail: (id: string) => void
  onCreate: () => void
  createDisabled: boolean
}) {
  const { t, i18n } = useTranslation()
  const [bounds, setBounds] = useState<MapBounds | null>(null)
  const cameraTarget = useMemo(() => target ? { location: target.location, widthMeters: 1000 } : null, [target])
  const [selection, setSelection] = useState<{ target: FishingMapTarget | null; id: string } | null>(null)
  const { items, status, retry } = useCatchMapMarkers(apiBaseUrl, bounds, revision, onUnauthorized)
  const selectedId = selection && selection.target === target ? selection.id : target?.id
  const selected = items.find(item => item.id === selectedId)
  const summaries = items.map(item => ({
    ...item,
    name: fishSpeciesName(item.species, i18n.language, t('fishSpecies.unspecified')),
    date: formatCaughtAt(item.caught_at, i18n.language),
  }))

  // 名稱與日期一起讀出，讓同一魚種的多筆魚獲可辨識。
  function choose(id: string) {
    setSelection({ target, id })
  }

  const mobileSummary = useRef<HTMLDivElement>(null)
  function selectFromList(id: string) {
    choose(id)
    requestAnimationFrame(() => {
      const button = mobileSummary.current?.querySelector('button')
      if (button?.getClientRects().length) button.focus()
    })
  }

  const selectedSummary = selected && <div className="fishing-map-selected" aria-live="polite">
      <h3>{fishSpeciesName(selected.species, i18n.language, t('fishSpecies.unspecified'))}</h3>
      <time dateTime={selected.caught_at}>{formatCaughtAt(selected.caught_at, i18n.language)}</time>
      <button type="button" className="fs-button green" onClick={() => onOpenDetail(selected.id)}>{t('v22.viewCatch')}</button>
    </div>

  return <section className="fishing-map-workspace">
    <h1>{t('v22.nav.map')}</h1>
    <div className="fishing-map-layout">
      <div className="fishing-map-stage">
        <LocatedFishingMap label={t('v22.nav.map')} cameraTarget={cameraTarget}
          apiBaseUrl={apiBaseUrl} onUnauthorized={onUnauthorized}
          pins={summaries.map(item => ({ id: item.id, location: item.location, label: `${item.name} · ${item.date}` }))}
          selectedId={selectedId} onViewportChange={setBounds} onSelect={choose} />
        {selectedSummary && <div ref={mobileSummary} className="map-mobile-selection">{selectedSummary}</div>}
      </div>
      <aside className="fs-panel fishing-map-summary" aria-label={t('fishingMap.catchesInView')}>
        <h2>{t('fishingMap.catchesInView')}</h2>
        {status === 'waiting' && <p>{t('fishingMap.mapUnavailable')}</p>}
        {status === 'loading' && <p role="status">{t('fishingMap.loadingMarkers')}</p>}
        {status === 'error' && <div role="alert">
          <p>{t('fishingMap.markersFailed')}</p>
          <button type="button" className="fs-button" onClick={retry}>{t('catchLogs.retry')}</button>
        </div>}
        {status === 'ready' && items.length === 0 && <>
          <p>{t('fishingMap.noMarkers')}</p>
          <button type="button" className="fs-button green" onClick={onCreate} disabled={createDisabled}>{t('catchLogs.add')}</button>
        </>}
        {selectedSummary && <div className="map-desktop-selection">{selectedSummary}</div>}
        {summaries.length > 0 && <ul className="fishing-map-list">
          {summaries.map(item => <li key={item.id}>
            <button type="button" aria-pressed={item.id === selectedId} onClick={() => selectFromList(item.id)}>
              <span>{item.name}</span>
              <time dateTime={item.caught_at}>{item.date}</time>
            </button>
          </li>)}
        </ul>}
      </aside>
    </div>
  </section>
}
