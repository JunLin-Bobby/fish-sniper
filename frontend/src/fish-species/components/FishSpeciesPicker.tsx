import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FishSpecies } from '../api/fishSpeciesApi.ts'
import { useFishSpecies } from '../hooks/useFishSpecies.ts'
import { filterFishSpecies, fishSpeciesName } from '../lib/presentation.ts'

const controlClass = 'min-h-11 w-full min-w-0 rounded-lg border border-white/20 bg-[#07101f] px-3 py-2 text-base text-(--fs-ink) disabled:opacity-60'

// 搜尋框只篩選原生選單；鍵盤和手機均可操作，不允許建立自由文字魚種。
export function FishSpeciesPicker(props: {
  apiBaseUrl: string
  onUnauthorized: () => void
  value: string | null
  originalSpecies?: FishSpecies | null
  onChange: (id: string | null) => void
}) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const { items, status, retry } = useFishSpecies(props.apiBaseUrl, props.onUnauthorized)
  const matches = filterFishSpecies(items, query)
  const selected = items.find((item) => item.id === props.value)
    ?? (props.originalSpecies?.id === props.value ? props.originalSpecies : null)
  const preserveSelected = selected && !matches.some((item) => item.id === selected.id)
  // 所有選單文字共用同一個語言選擇規則。
  const label = (species: FishSpecies) => fishSpeciesName(species, i18n.language, '')

  // 開表單時將焦點放在魚種搜尋，無需等待遠端目錄載入才可開始操作。
  useEffect(() => { searchRef.current?.focus() }, [])

  return (
    <div className="grid min-w-0 gap-2 text-sm sm:col-span-2">
      <label htmlFor={`${id}-select`}>{t('catchLogs.species')}</label>
      <input ref={searchRef} id={`${id}-search`} type="search" value={query}
        aria-label={t('fishSpecies.search')} aria-describedby={`${id}-hint`}
        placeholder={t('fishSpecies.search')} onChange={(event) => setQuery(event.target.value)}
        className={controlClass} />
      <select id={`${id}-select`} value={props.value ?? ''} disabled={status !== 'ready'}
        aria-describedby={`${id}-hint`} onChange={(event) => props.onChange(event.target.value || null)}
        className={controlClass}>
        <option value="">{t('fishSpecies.unspecified')}</option>
        {preserveSelected ? <option value={selected.id} disabled={!selected.is_active}>
          {label(selected)}{!selected.is_active ? ` · ${t('fishSpecies.inactive')}` : ''}
        </option> : null}
        {matches.map((species) => <option key={species.id} value={species.id}>
          {label(species)}{species.alias_zh_tw && i18n.language.startsWith('zh') ? `（${species.alias_zh_tw}）` : ''}
        </option>)}
      </select>
      <p id={`${id}-hint`} className="text-xs text-(--fs-muted)">{t('fishSpecies.hint')}</p>
      {props.value ? <button type="button" onClick={() => props.onChange(null)}
        className="min-h-11 w-fit rounded-lg border border-white/20 px-3">{t('fishSpecies.clear')}</button> : null}
      {status === 'loading' ? <p role="status" className="text-xs text-(--fs-muted)">{t('fishSpecies.loading')}</p> : null}
      {status === 'error' ? <div className="flex flex-wrap items-center gap-2">
        <p role="status" className="text-xs text-(--fs-muted)">{t('fishSpecies.loadFailed')}</p>
        <button type="button" onClick={retry} className="min-h-11 rounded-lg border border-white/20 px-3">{t('catchLogs.retry')}</button>
      </div> : null}
      {status === 'ready' && matches.length === 0 ? <p role="status" className="text-xs text-(--fs-muted)">{t('fishSpecies.noMatches')}</p> : null}
    </div>
  )
}
