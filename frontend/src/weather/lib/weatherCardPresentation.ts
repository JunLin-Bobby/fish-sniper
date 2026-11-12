import type { DailyWeather } from '../api/weatherTypes.ts'
import { formatWeatherHour } from './weatherPresentation.ts'

// 代表時段來自同一份當日預報，缺值不以其他時段填補。
export function representativeHour(weather: DailyWeather, now = new Date()) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: weather.timezone }).format(now)
  return weather.date === today
    ? weather.hours.filter(hour => new Date(hour.time).getTime() <= now.getTime()).at(-1)
    : weather.hours.find(hour => formatWeatherHour(hour.time, weather.timezone) === '12:00')
}

// 摘要以線條圖示區分天氣，不以固定晴天圖示代替預報。
export function weatherIconName(code: number | null, isDay: boolean | null): string {
  if (code === null) return 'unknown'
  if (code === 0 || code === 1) return isDay === false ? 'moon' : 'sun'
  if ([2, 3, 45, 48].includes(code)) return 'cloud'
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow'
  if ([95, 96, 97, 99].includes(code)) return 'storm'
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'rain'
  return 'unknown'
}
