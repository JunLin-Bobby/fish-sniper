import { useTranslation } from 'react-i18next'
import { representativeHour, weatherIconName } from '../lib/weatherCardPresentation.ts'
import type { DailyWeatherLoadState } from '../hooks/useDailyConditions.ts'
import { formatWeatherHour, formatWeatherNumber, weatherPresentation, windDirectionKey } from '../lib/weatherPresentation.ts'
import { WorkspaceIcon } from '../../dashboard/components/DashboardNavigation.tsx'

// 首頁摘要保留地點與詳細預報入口。
export function WeatherCard({ weather, location, locating, onLocation, onDetails, onRetry }: { weather: DailyWeatherLoadState; location: string; locating: boolean; onLocation: () => void; onDetails: () => void; onRetry: () => void }) {
  const { t, i18n } = useTranslation()
  const data = weather.status === 'ready' ? weather.data : null
  const hour = data ? representativeHour(data) : undefined
  const today = data ? new Intl.DateTimeFormat('sv-SE', { timeZone: data.timezone }).format(new Date()) : ''
  const num = (value: number | null | undefined) => formatWeatherNumber(value ?? null, i18n.language)
  const wind = windDirectionKey(hour?.wind_direction_deg ?? null)
  return <section className="fs-panel weather-card"><div className="section-heading"><h2>{t(data?.date === today ? 'v22.todayWeather' : 'v22.forecast')}</h2><small>{data?.date}<br />Open-Meteo</small></div>
    <button className="weather-location" onClick={onLocation}>{location || t('v22.location')} ⌄</button>
    {data ? <><div className="weather-reading"><div><strong>{num(hour?.temperature_c)}°</strong><p>{t(weatherPresentation(hour?.weather_code ?? null, hour?.is_day ?? null).translationKey)} · {num(data.summary.temperature_min_c)}–{num(data.summary.temperature_max_c)}°C</p></div><WorkspaceIcon name={weatherIconName(hour?.weather_code ?? null, hour?.is_day ?? null)} /></div><small>{hour ? t('v22.representative', { time: formatWeatherHour(hour.time, data.timezone), zone: data.timezone }) : data.timezone}</small><div className="weather-metrics"><div><small>{t('v22.rain')}</small><strong>{num(data.summary.precipitation_probability_max_pct)} %</strong></div><div><small>{wind ? t(wind) : t('v22.wind')}</small><strong>{num(hour?.wind_speed_mps)} m/s</strong></div><div><small>{t('v22.pressure')}</small><strong>{num(hour?.pressure_hpa)} hPa</strong></div></div></>
      : <div className="weather-placeholder" role="status"><p>{t(weather.status === 'error' ? 'liveWeather.tryAgain' : location ? 'liveWeather.loadingWeather' : locating ? 'liveWeather.locating' : 'liveWeather.choosePrompt')}</p>{weather.status === 'error' && <button className="fs-button" onClick={onRetry}>{t('liveWeather.retry')}</button>}</div>}
    <button className="weather-more" onClick={onDetails}>{t('v22.hourly')} <span>→</span></button>
  </section>
}
