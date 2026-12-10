import { Button } from '../../components/ui/button.tsx'
import { Card } from '../../components/ui/card.tsx'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SignOutButton } from '../../auth/components/SignOutButton.tsx'
import { useCatchLogSubmission } from '../../catch-logs/hooks/useCatchLogSubmission.ts'
import { CatchLogsWorkspace } from '../../catch-logs/components/CatchLogsWorkspace.tsx'
import { FishingMapWorkspace, type FishingMapTarget } from '../../fishing-map/components/FishingMapWorkspace.tsx'
import { MapSessionProvider } from '../../fishing-map/MapSessionProvider.tsx'
import { useCurrentUser } from '../../users/hooks/useCurrentUser.ts'
import { forecastDate, ForecastDatePicker } from '../../weather/components/ForecastDatePicker.tsx'
import { LocationPicker } from '../../weather/components/LocationPicker.tsx'
import { WeatherDashboard } from '../../weather/components/WeatherDashboard.tsx'
import { WeatherSummary } from '../../weather/components/WeatherSummary.tsx'
import { WeatherCard } from '../../weather/components/WeatherCard.tsx'
import { useDailyConditions } from '../../weather/hooks/useDailyConditions.ts'
import { useSelectedLocation } from '../../weather/hooks/useSelectedLocation.ts'
import { useDashboardNavigation } from '../hooks/useDashboardNavigation.ts'
import { WorkspaceDialog } from '../components/WorkspaceDialog.tsx'
import { PlannedWorkspaces } from '../components/PlannedWorkspaces.tsx'
import { WorkspaceIcon } from '../components/DashboardNavigation.tsx'
import { TacticalShell } from '../components/TacticalShell.tsx'

// 全域資料與提交保持掛載，工作區只切換呈現，不建立第二份提交任務。
export function DashboardPage(props: { apiBaseUrl: string; onSignOut: () => void }) {
  const { t } = useTranslation()
  const { activeSection } = useDashboardNavigation()
  const submission = useCatchLogSubmission(props.apiBaseUrl, props.onSignOut)
  const currentUser = useCurrentUser(props.apiBaseUrl, props.onSignOut)
  const [daysAhead, setDaysAhead] = useState(0)
  const date = forecastDate(daysAhead)
  const { location, status, requestBrowserLocation, selectLocation } = useSelectedLocation()
  const { weather, retry } = useDailyConditions(props.apiBaseUrl, location, date, props.onSignOut)
  const [dialog, setDialog] = useState<'weather' | 'location' | 'basis' | null>(null)
  const [returnWeather, setReturnWeather] = useState(false)
  const [createRequest, setCreateRequest] = useState(0)
  const [catchModal, setCatchModal] = useState(false)
  const [mapRevision, setMapRevision] = useState(0)
  const [mapTarget, setMapTarget] = useState<FishingMapTarget | null>(null)
  const [detailRequest, setDetailRequest] = useState<{ id: string } | null>(null)
  useEffect(() => {
    if (activeSection !== 'map') setMapTarget(null)
  }, [activeSection])
  const sessionLabel = currentUser.isLoading ? t('dashboard.validatingSession') : currentUser.user ? currentUser.user.email : t('dashboard.userUnavailable')
  const home = activeSection === 'home'
  const createDisabled = submission.unresolved || catchModal || dialog !== null

  // 地圖空狀態與全域按鈕使用同一個新增流程。
  function requestCreate() { setCreateRequest(value => value + 1) }

  return <MapSessionProvider owner={currentUser.user?.id}><TacticalShell activeSection={activeSection} onCreate={requestCreate} createDisabled={createDisabled} sessionLabel={sessionLabel} accountEmail={currentUser.user?.email} actions={<SignOutButton onSignOut={props.onSignOut} />}>
    {home && <>
      <h1 className="sr-only">{t('v22.nav.home')}</h1>
      <div className="departure-grid">
        <WeatherCard
          weather={weather}
          locating={status === 'requesting'}
          location={location ? location.name || `${location.latitude.toFixed(2)}, ${location.longitude.toFixed(2)}` : ''}
          daysAhead={daysAhead}
          onDaysAheadChange={setDaysAhead}
          onLocation={() => { setReturnWeather(false); setDialog('location') }}
          onDetails={() => setDialog('weather')}
          onRetry={retry}
        />
        <Card asChild className="panel-card daily-brief"><section aria-label={t('v22.daily')}>
          <div className="section-heading">
            <span className="preview-badge"><WorkspaceIcon name="ai" />AI · {t('v22.preview')}</span>
            <button type="button" className="text-action" onClick={() => setDialog('basis')}>{t('v22.basis')}</button>
          </div>
          <h2 className="sr-only">{t('v22.daily')}</h2>
          <h3>{t('v22.advice')}</h3>
          <p>{t('v22.adviceText')}</p>
          <div className="brief-actions">
            <Button asChild variant="secondary"><a href="#ai">{t('v22.plan')} →</a></Button>
          </div>
          <svg className="shoreline" viewBox="0 0 260 260" aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="1.2">
              {[0, 18, 36, 54, 72].map(y => <path key={y} transform={`translate(0 ${y})`} d="M290 10C120 20 230 110 80 140S40 240-10 270" />)}
            </g>
          </svg>
        </section></Card>
      </div>
    </>}
    <div className={home ? 'home-bottom' : undefined}>
      <CatchLogsWorkspace apiBaseUrl={props.apiBaseUrl} onUnauthorized={props.onSignOut} submission={submission} section={activeSection} createRequest={createRequest} detailRequest={detailRequest} onModalChange={setCatchModal}
        onCatchChange={() => setMapRevision(value => value + 1)}
        onShowOnMap={(id, position) => { setMapTarget({ id, location: position }); window.location.hash = 'map' }} />
      {home && <div className="home-side-stack">
        <Card asChild className="panel-card gear-callout"><section>
          <div className="section-heading">
            <h2>{t('v22.nav.gear')}</h2>
            <a href="#gear">{t('v22.viewGear')} →</a>
          </div>
          <div className="gear-art-well" aria-hidden="true">
            <svg className="gear-art" viewBox="0 0 420 92">
              <path d="M28 72 L386 16" fill="none" stroke="var(--fs-green)" strokeWidth="2.8" strokeLinecap="round" />
              <path d="M28 72 L96 61" fill="none" stroke="var(--fs-ink)" strokeWidth="5.2" strokeLinecap="round" opacity="0.5" />
              <circle cx="118" cy="64" r="13" fill="none" stroke="var(--fs-cyan)" strokeWidth="2.4" />
              <circle cx="118" cy="64" r="4.5" fill="var(--fs-green)" />
              <path d="M368 19 V62 Q368 78 354 72" fill="none" stroke="var(--fs-cyan)" strokeWidth="1.8" strokeDasharray="3 3" />
            </svg>
          </div>
          <p>{t('v22.preview')}</p>
        </section></Card>
      </div>}
    </div>
    {activeSection === 'map' && <FishingMapWorkspace apiBaseUrl={props.apiBaseUrl} revision={mapRevision}
      target={mapTarget} onUnauthorized={props.onSignOut} onOpenDetail={id => setDetailRequest({ id })}
      onCreate={requestCreate} createDisabled={createDisabled} />}
    {(activeSection === 'gear' || activeSection === 'ai') && <PlannedWorkspaces key={activeSection} section={activeSection} />}
    {dialog && <WorkspaceDialog title={t({ basis: 'v22.basis', location: 'v22.location', weather: 'v22.forecast' }[dialog])} onClose={() => { if (dialog === 'location' && returnWeather) setDialog('weather'); else setDialog(null) }}>
      {dialog === 'basis' && <p>{t('v22.basisText')}</p>}
      {dialog === 'location' && <LocationPicker apiBaseUrl={props.apiBaseUrl} location={location} status={status} onUseCurrentLocation={requestBrowserLocation} onSelectLocation={value => { selectLocation(value); setDialog(returnWeather ? 'weather' : null) }} onUnauthorized={props.onSignOut} />}
      {dialog === 'weather' && <div className="weather-detail">
        <Button variant="outline" onClick={() => { setReturnWeather(true); setDialog('location') }}>{location ? location.name || `${location.latitude.toFixed(2)}, ${location.longitude.toFixed(2)}` : t('v22.location')}</Button>
        <ForecastDatePicker daysAhead={daysAhead} onChange={setDaysAhead} />
        <p>{weather.data?.timezone}</p>
        {weather.status === 'ready' && weather.data && <WeatherSummary weather={weather.data} />}
        <WeatherDashboard weather={weather} hasLocation={location !== null} onRetry={retry} />
      </div>}
    </WorkspaceDialog>}
  </TacticalShell></MapSessionProvider>
}
