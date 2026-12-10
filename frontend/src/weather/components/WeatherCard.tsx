import { Button } from '../../components/ui/button.tsx'
import { Card } from '../../components/ui/card.tsx'
import { useTranslation } from 'react-i18next'
import { representativeHour, weatherIconName } from '../lib/weatherCardPresentation.ts'
import type { DailyWeatherLoadState } from '../hooks/useDailyConditions.ts'
import { formatWeatherHour, formatWeatherNumber, weatherPresentation, windDirectionKey } from '../lib/weatherPresentation.ts'
import { WorkspaceIcon } from '../../dashboard/components/DashboardNavigation.tsx'
import { ForecastDatePicker } from './ForecastDatePicker.tsx'

// 首頁天氣摘要卡：整合地點、7 日預報快選與逐時詳情入口。
export function WeatherCard({
  weather,
  location,
  locating,
  daysAhead,
  onDaysAheadChange,
  onLocation,
  onDetails,
  onRetry,
}: {
  weather: DailyWeatherLoadState
  location: string
  locating: boolean
  daysAhead: number
  onDaysAheadChange: (days: number) => void
  onLocation: () => void
  onDetails: () => void
  onRetry: () => void
}) {
  const { t, i18n } = useTranslation()
  const data = weather.status === 'ready' ? weather.data : null
  const hour = data ? representativeHour(data) : undefined
  const today = data ? new Intl.DateTimeFormat('sv-SE', { timeZone: data.timezone }).format(new Date()) : ''
  const num = (value: number | null | undefined) => formatWeatherNumber(value ?? null, i18n.language)
  const wind = windDirectionKey(hour?.wind_direction_deg ?? null)
  const iconName = weatherIconName(hour?.weather_code ?? null, hour?.is_day ?? null)

  return (
    <Card asChild className="panel-card weather-card">
      <section aria-label={t(data?.date === today ? 'v22.todayWeather' : 'v22.forecast')}>
        <div className="weather-head-row">
          <button type="button" className="weather-location" onClick={onLocation}>
            <WorkspaceIcon name="pin" />
            <span>{location || t('v22.location')}</span>
            <span className="weather-location-caret" aria-hidden="true">⌄</span>
          </button>
          <button type="button" className="weather-more" onClick={onDetails}>
            {t('v22.hourly')} <span aria-hidden="true">→</span>
          </button>
        </div>

        <ForecastDatePicker daysAhead={daysAhead} onChange={onDaysAheadChange} compact />

        {data ? (
          <>
            <div className="weather-reading">
              <div className="weather-hero-copy">
                <div className="weather-title-line">
                  <h2>{t(data.date === today ? 'v22.todayWeather' : 'v22.forecast')}</h2>
                  <small className="weather-source">{data.date} · Open-Meteo</small>
                </div>
                <div className="weather-temp-row">
                  <strong className="weather-degrees">{num(hour?.temperature_c)}°</strong>
                  <div className="weather-cond">
                    <span>{t(weatherPresentation(hour?.weather_code ?? null, hour?.is_day ?? null).translationKey)}</span>
                    <small>{num(data.summary.temperature_min_c)}–{num(data.summary.temperature_max_c)}°C</small>
                  </div>
                </div>
                <small className="weather-representative">
                  {hour ? t('v22.representative', { time: formatWeatherHour(hour.time, data.timezone), zone: data.timezone }) : data.timezone}
                </small>
              </div>
              <div className="weather-dial" aria-hidden="true">
                <span className="weather-orb">
                  <WorkspaceIcon name={iconName} />
                </span>
              </div>
            </div>

            <div className="weather-metrics">
              <div className="metric-well">
                <small><WorkspaceIcon name="drop" />{t('v22.rain')}</small>
                <strong>{num(data.summary.precipitation_probability_max_pct)}<span>%</span></strong>
              </div>
              <div className="metric-well">
                <small><WorkspaceIcon name="wind" />{wind ? t(wind) : t('v22.wind')}</small>
                <strong>{num(hour?.wind_speed_mps)}<span>m/s</span></strong>
              </div>
              <div className="metric-well">
                <small><WorkspaceIcon name="gauge" />{t('v22.pressure')}</small>
                <strong>{num(hour?.pressure_hpa)}<span>hPa</span></strong>
              </div>
            </div>
          </>
        ) : (
          <div className="weather-placeholder" role="status">
            <h2 className="sr-only">{t('v22.forecast')}</h2>
            <p>{t(weather.status === 'error' ? 'liveWeather.tryAgain' : location ? 'liveWeather.loadingWeather' : locating ? 'liveWeather.locating' : 'liveWeather.choosePrompt')}</p>
            {weather.status === 'error' && <Button variant="outline" onClick={onRetry}>{t('liveWeather.retry')}</Button>}
          </div>
        )}
      </section>
    </Card>
  )
}
