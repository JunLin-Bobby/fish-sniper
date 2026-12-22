import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AiChatWorkspace } from '../../ai/components/AiChatWorkspace.tsx'
import { DailyBriefBasisContent } from '../../ai/components/DailyBriefBasisContent.tsx'
import { DailyBriefCard } from '../../ai/components/DailyBriefCard.tsx'
import type { AiLocale } from '../../ai/api/aiTypes.ts'
import { useAiChat } from '../../ai/hooks/useAiChat.ts'
import { useDailyBrief } from '../../ai/hooks/useDailyBrief.ts'
import { HttpStatusError, RequestAbortedError } from '../../api/http.ts'
import { SignOutButton } from '../../auth/components/SignOutButton.tsx'
import { fetchCatchLogs } from '../../catch-logs/api/catchLogApi.ts'
import type { CatchLog } from '../../catch-logs/api/catchLogTypes.ts'
import { CatchLogsWorkspace } from '../../catch-logs/components/CatchLogsWorkspace.tsx'
import { useCatchLogSubmission } from '../../catch-logs/hooks/useCatchLogSubmission.ts'
import { Button } from '../../components/ui/button.tsx'
import { Card } from '../../components/ui/card.tsx'
import { FishingMapWorkspace, type FishingMapTarget } from '../../fishing-map/components/FishingMapWorkspace.tsx'
import { MapSessionProvider } from '../../fishing-map/MapSessionProvider.tsx'
import { GearWorkspace } from '../../gear/components/GearWorkspace.tsx'
import { useGearInventory } from '../../gear/hooks/useGearInventory.ts'
import { pickPrimaryGearSetup } from '../../gear/lib/gearPresentation.ts'
import { SettingsWorkspace } from '../../settings/components/SettingsWorkspace.tsx'
import { useCurrentUser } from '../../users/hooks/useCurrentUser.ts'
import { forecastDate, ForecastDatePicker } from '../../weather/components/ForecastDatePicker.tsx'
import { LocationPicker } from '../../weather/components/LocationPicker.tsx'
import { WeatherCard } from '../../weather/components/WeatherCard.tsx'
import { WeatherDashboard } from '../../weather/components/WeatherDashboard.tsx'
import { WeatherSummary } from '../../weather/components/WeatherSummary.tsx'
import { useDailyConditions } from '../../weather/hooks/useDailyConditions.ts'
import { useSelectedLocation } from '../../weather/hooks/useSelectedLocation.ts'
import { TacticalShell } from '../components/TacticalShell.tsx'
import { WorkspaceDialog } from '../components/WorkspaceDialog.tsx'
import { useDashboardNavigation } from '../hooks/useDashboardNavigation.ts'

// 全域資料與提交保持掛載，工作區只切換呈現，不建立第二份提交任務。
export function DashboardPage(props: { apiBaseUrl: string; onSignOut: () => void }) {
  const { t, i18n } = useTranslation()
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
  const [recentCatches, setRecentCatches] = useState<CatchLog[]>([])

  const aiLocale: AiLocale = i18n.language.startsWith('zh') ? 'zh-TW' : 'en'
  const ownerId = currentUser.user?.id

  const dailyBrief = useDailyBrief({
    apiBaseUrl: props.apiBaseUrl,
    ownerId,
    location,
    forecastDate: date,
    locale: aiLocale,
    catchRevision: mapRevision,
    onUnauthorized: props.onSignOut,
  })

  const aiChat = useAiChat({
    apiBaseUrl: props.apiBaseUrl,
    ownerId,
    locale: aiLocale,
    selectedLocation: location,
    selectedDate: date,
    onUnauthorized: props.onSignOut,
  })

  const gearInventory = useGearInventory({
    apiBaseUrl: props.apiBaseUrl,
    ownerId,
    revision: mapRevision,
    onUnauthorized: props.onSignOut,
  })

  const gearSetups = gearInventory.data?.setups ?? []
  const primaryGearSetup = useMemo(() => pickPrimaryGearSetup(gearSetups), [gearSetups])

  // 載入本人近期魚獲供 AI 聊天室附件選擇器與「建議依據」查證標籤顯示名稱。
  useEffect(() => {
    if (!ownerId) {
      setRecentCatches([])
      return
    }
    const controller = new AbortController()
    fetchCatchLogs(props.apiBaseUrl, 0, controller.signal, { limit: 30 })
      .then(page => {
        if (!controller.signal.aborted) setRecentCatches(page.items)
      })
      .catch(err => {
        if (controller.signal.aborted || err instanceof RequestAbortedError) return
        if (err instanceof HttpStatusError && err.status === 401) props.onSignOut()
      })
    return () => controller.abort()
  }, [mapRevision, ownerId, props.apiBaseUrl, props.onSignOut])

  const catchesById = useMemo(
    () => new Map(recentCatches.map(item => [item.id, item])),
    [recentCatches],
  )

  useEffect(() => {
    if (activeSection !== 'map') setMapTarget(null)
  }, [activeSection])

  const sessionLabel = currentUser.isLoading
    ? t('dashboard.validatingSession')
    : currentUser.user
      ? currentUser.user.email
      : t('dashboard.userUnavailable')
  const home = activeSection === 'home'
  const createDisabled = submission.unresolved || catchModal || dialog !== null

  // 地圖空狀態與全域按鈕使用同一個新增流程。
  function requestCreate() { setCreateRequest(value => value + 1) }

  // 從「建議依據」或對話工具軌跡開啟既有魚獲詳情彈窗時先關閉前一層彈窗。
  function openCatchDetailFromAi(id: string) {
    setDialog(null)
    setDetailRequest({ id })
  }

  return (
    <MapSessionProvider owner={ownerId}>
      <TacticalShell
        activeSection={activeSection}
        onCreate={requestCreate}
        createDisabled={createDisabled}
        sessionLabel={sessionLabel}
        accountDisplayName={currentUser.user?.display_name}
        accountEmail={currentUser.user?.email}
        actions={<SignOutButton onSignOut={props.onSignOut} />}
      >
        {home && (
          <>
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
              <DailyBriefCard
                brief={dailyBrief}
                location={location}
                forecastDate={date}
                weather={weather.data}
                locale={aiLocale}
                onOpenBasis={() => setDialog('basis')}
              />
            </div>
          </>
        )}

        <div className={home ? 'home-bottom' : undefined}>
          <CatchLogsWorkspace
            apiBaseUrl={props.apiBaseUrl}
            onUnauthorized={props.onSignOut}
            submission={submission}
            section={activeSection}
            createRequest={createRequest}
            detailRequest={detailRequest}
            onModalChange={setCatchModal}
            onCatchChange={() => setMapRevision(value => value + 1)}
            onShowOnMap={(id, position) => { setMapTarget({ id, location: position }); window.location.hash = 'map' }}
            gearSetups={gearSetups}
          />
          {home && (
            <div className="home-side-stack">
              <Card asChild className="panel-card gear-callout">
                <section>
                  <div className="section-heading">
                    <h2>{t('v22.nav.gear')}</h2>
                    <a href="#gear">{t('v22.viewGear')} →</a>
                  </div>
                  {primaryGearSetup ? (
                    <div className="home-gear-summary">
                      <div className="home-gear-title-row">
                        <strong className="home-gear-name">{primaryGearSetup.name}</strong>
                        <span className="gear-stat-count">
                          <strong>{primaryGearSetup.catch_count}</strong> {t('gear.stats.unit')}
                        </span>
                      </div>
                      <p className="home-gear-parts">
                        {[primaryGearSetup.rod?.name, primaryGearSetup.reel?.name, primaryGearSetup.lure?.name]
                          .filter(Boolean)
                          .join(' / ')}
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="gear-art-well" aria-hidden="true">
                        <svg className="gear-art" viewBox="0 0 420 92">
                          <path d="M28 72 L386 16" fill="none" stroke="var(--fs-green)" strokeWidth="2.8" strokeLinecap="round" />
                          <path d="M28 72 L96 61" fill="none" stroke="var(--fs-ink)" strokeWidth="5.2" strokeLinecap="round" opacity="0.5" />
                          <circle cx="118" cy="64" r="13" fill="none" stroke="var(--fs-cyan)" strokeWidth="2.4" />
                          <circle cx="118" cy="64" r="4.5" fill="var(--fs-green)" />
                          <path d="M368 19 V62 Q368 78 354 72" fill="none" stroke="var(--fs-cyan)" strokeWidth="1.8" strokeDasharray="3 3" />
                        </svg>
                      </div>
                      <p>{t('gear.homeEmpty')}</p>
                    </>
                  )}
                </section>
              </Card>
            </div>
          )}
        </div>

        {activeSection === 'map' && (
          <FishingMapWorkspace
            apiBaseUrl={props.apiBaseUrl}
            revision={mapRevision}
            target={mapTarget}
            onUnauthorized={props.onSignOut}
            onOpenDetail={id => setDetailRequest({ id })}
            onCreate={requestCreate}
            createDisabled={createDisabled}
          />
        )}

        {activeSection === 'ai' && (
          <AiChatWorkspace
            apiBaseUrl={props.apiBaseUrl}
            chat={aiChat}
            catches={recentCatches}
            selectedLocation={location}
            selectedDate={date}
            onOpenCatchDetail={openCatchDetailFromAi}
            onUnauthorized={props.onSignOut}
          />
        )}

        {activeSection === 'gear' && (
          <GearWorkspace
            apiBaseUrl={props.apiBaseUrl}
            inventory={gearInventory}
            onGearChange={() => setMapRevision(value => value + 1)}
            onUnauthorized={props.onSignOut}
          />
        )}

        {activeSection === 'settings' && (
          <SettingsWorkspace
            apiBaseUrl={props.apiBaseUrl}
            user={currentUser.user}
            userLoading={currentUser.isLoading}
            hasUnresolvedSubmission={submission.unresolved}
            onUserUpdated={currentUser.setUser}
            onUnauthorized={props.onSignOut}
          />
        )}

        {dialog && (
          <WorkspaceDialog
            title={t({ basis: 'v22.basis', location: 'v22.location', weather: 'v22.forecast' }[dialog])}
            onClose={() => { if (dialog === 'location' && returnWeather) setDialog('weather'); else setDialog(null) }}
          >
            {dialog === 'basis' && (
              <DailyBriefBasisContent
                trace={dailyBrief.trace}
                catchesById={catchesById}
                onOpenCatchDetail={openCatchDetailFromAi}
              />
            )}
            {dialog === 'location' && (
              <LocationPicker
                apiBaseUrl={props.apiBaseUrl}
                location={location}
                status={status}
                onUseCurrentLocation={requestBrowserLocation}
                onSelectLocation={value => { selectLocation(value); setDialog(returnWeather ? 'weather' : null) }}
                onUnauthorized={props.onSignOut}
              />
            )}
            {dialog === 'weather' && (
              <div className="weather-detail">
                <Button variant="outline" onClick={() => { setReturnWeather(true); setDialog('location') }}>
                  {location ? location.name || `${location.latitude.toFixed(2)}, ${location.longitude.toFixed(2)}` : t('v22.location')}
                </Button>
                <ForecastDatePicker daysAhead={daysAhead} onChange={setDaysAhead} />
                <p>{weather.data?.timezone}</p>
                {weather.status === 'ready' && weather.data && <WeatherSummary weather={weather.data} />}
                <WeatherDashboard weather={weather} hasLocation={location !== null} onRetry={retry} />
              </div>
            )}
          </WorkspaceDialog>
        )}
      </TacticalShell>
    </MapSessionProvider>
  )
}
