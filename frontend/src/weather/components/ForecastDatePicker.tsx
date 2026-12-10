import { useTranslation } from 'react-i18next'

// 產生台灣時區的預報日期，維持既有的今天與未來六天查詢範圍。
export function forecastDate(daysAhead: number): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(Date.now() + daysAhead * 86400000))
}

// 詳情與首頁共用的預報日期選擇；首頁支援單列橫向捲動，詳情換行讓每一天都可直接操作。
export function ForecastDatePicker(props: { daysAhead: number; onChange: (days: number) => void; compact?: boolean }) {
  const { t } = useTranslation()
  return (
    <div
      role="group"
      aria-label={t('liveWeather.forecastDates')}
      className={props.compact ? 'day-scrub' : 'flex min-w-0 flex-wrap gap-2 py-1'}
    >
      {Array.from({ length: 7 }, (_, index) => (
        <button key={index} type="button" onClick={() => props.onChange(index)} aria-pressed={props.daysAhead === index}
          className={props.compact
            ? 'day-chip'
            : `min-h-11 min-w-11 shrink-0 rounded-lg border px-3 text-sm font-semibold tabular-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-(--fs-green) ${props.daysAhead === index
              ? 'border-(--fs-green-line) bg-(--fs-green-tint) text-(--fs-green-soft)'
              : 'border-(--fs-line) bg-(--fs-sub) text-(--fs-muted) hover:border-(--fs-green-line) hover:bg-(--fs-sub-hover) hover:text-(--fs-ink)'}`}>
          {index === 0 ? t('liveWeather.today') : index === 1 ? t('liveWeather.tomorrow') : forecastDate(index).slice(5)}
        </button>
      ))}
    </div>
  )
}
