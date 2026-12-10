import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { HttpStatusError } from '../../api/http.ts'
import { Button } from '../../components/ui/button.tsx'
import { Input } from '../../components/ui/input.tsx'
import { searchWeatherLocations } from '../api/weatherApi.ts'
import type { LocationSuggestion, SelectedLocation } from '../api/weatherTypes.ts'
import type { LocationStatus } from '../hooks/useSelectedLocation.ts'

// 讓使用者在瀏覽器定位與手動地名搜尋之間切換。
export function LocationPicker(props: {
  apiBaseUrl: string
  location: SelectedLocation | null
  status: LocationStatus
  onUseCurrentLocation: () => void
  onSelectLocation: (location: SelectedLocation) => void
  onUnauthorized: () => void
  hideCurrentLocation?: boolean
  label?: string
}) {
  const { t, i18n } = useTranslation()
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<LocationSuggestion[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchFailed, setSearchFailed] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  // 只在使用者送出地名後呼叫後端搜尋，避免每輸入一字就消耗額度。
  async function handleSearch(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    const trimmed = query.trim()
    if (trimmed.length < 2) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setIsSearching(true)
    setSearchFailed(false)
    setHasSearched(false)
    setResults([])
    try {
      const suggestions = await searchWeatherLocations(
        props.apiBaseUrl,
        trimmed,
        i18n.language.startsWith('zh') ? 'zh' : 'en',
        controller.signal,
      )
      if (controller.signal.aborted) return
      setResults(suggestions)
      setHasSearched(true)
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof HttpStatusError && error.status === 401) props.onUnauthorized()
      else setSearchFailed(true)
    } finally {
      if (!controller.signal.aborted) setIsSearching(false)
    }
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-(--fs-muted)">
            {props.label ?? t('liveWeather.locationLabel')}
          </p>
          <p className="mt-1 text-sm font-semibold">
            {props.location?.name || (props.location
              ? `${props.location.latitude.toFixed(3)}, ${props.location.longitude.toFixed(3)}`
              : props.status === 'requesting'
                ? t('liveWeather.locating')
                : t('liveWeather.selectLocation'))}
          </p>
        </div>
        {!props.hideCurrentLocation && <Button
          variant="outline"
          onClick={props.onUseCurrentLocation}
          disabled={props.status === 'requesting'}
        >
          {t('liveWeather.useCurrentLocation')}
        </Button>}
      </div>
      {!props.hideCurrentLocation && (props.status === 'needs_selection' || props.status === 'unsupported') ? (
        <p className="text-xs text-(--fs-muted)">{t('liveWeather.locationUnavailable')}</p>
      ) : null}
      <form onSubmit={(event) => void handleSearch(event)} className="flex gap-2">
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('liveWeather.searchPlaceholder')}
          aria-label={t('liveWeather.searchPlaceholder')}
          className="flex-1 sm:text-sm"
        />
        <Button
          type="submit"
          disabled={isSearching || query.trim().length < 2}
        >
          {isSearching ? t('liveWeather.searching') : t('liveWeather.search')}
        </Button>
      </form>
      {searchFailed && <p role="alert" className="text-xs text-destructive">{t('liveWeather.tryAgain')}</p>}
      <p role="status" className={isSearching ? 'sr-only' : 'text-xs text-muted-foreground empty:sr-only'}>
        {isSearching ? t('liveWeather.searching') : hasSearched && results.length === 0 ? t('liveWeather.noSearchResults') : ''}
      </p>
      {results.length > 0 ? (
        <ul className="grid max-h-44 gap-1 overflow-y-auto" aria-label={t('liveWeather.searchResults')}>
          {results.map((result) => (
            <li key={`${result.name}:${result.latitude}:${result.longitude}`}>
              <Button
                variant="ghost"
                onClick={() => {
                  props.onSelectLocation(result)
                  setResults([])
                  setHasSearched(false)
                  setQuery('')
                }}
                className="block w-full rounded-lg px-3 py-2 text-left text-sm font-normal"
              >
                {result.name}{result.region ? ` · ${result.region}` : ''}
                {result.country ? ` · ${result.country}` : ''}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
