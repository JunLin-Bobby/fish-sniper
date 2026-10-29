import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { FishSpecies } from '../api/fishSpeciesApi.ts'
import { useFishSpecies } from '../hooks/useFishSpecies.ts'
import { filterFishSpecies, fishSpeciesName } from '../lib/presentation.ts'

const controlClass = 'min-h-11 w-full min-w-0 rounded-lg border border-white/20 bg-[#07101f] py-2 pr-22 pl-3 text-base text-(--fs-ink) focus-visible:outline focus-visible:outline-2 focus-visible:outline-(--fs-green) disabled:opacity-60'
const buttonClass = 'absolute top-0 flex min-h-11 w-11 items-center justify-center rounded-lg text-(--fs-muted) hover:text-(--fs-ink) focus-visible:outline focus-visible:outline-2 focus-visible:outline-(--fs-green) disabled:opacity-40'

// 同一欄位負責搜尋及選取官方魚種；搜尋文字不會成為提交值，也不會觸發遠端搜尋。
export function FishSpeciesPicker(props: {
  apiBaseUrl: string
  onUnauthorized: () => void
  value: string | null
  originalSpecies?: FishSpecies | null
  disabled?: boolean
  autoFocus?: boolean
  onChange: (id: string | null) => void
}) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const searchRef = useRef<HTMLInputElement>(null)
  const composing = useRef(false)
  // null 表示顯示已選魚種；字串表示使用者尚未確認的搜尋，不另外保存舊提交值。
  const [query, setQuery] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [showError, setShowError] = useState(false)
  const { items, status, retry } = useFishSpecies(props.apiBaseUrl, props.onUnauthorized)
  const matches = filterFishSpecies(items, query ?? '')
  const selected = items.find((item) => item.id === props.value)
    ?? (props.originalSpecies?.id === props.value ? props.originalSpecies : null)
  const expanded = open && status === 'ready' && !props.disabled
  const active = expanded ? matches.find((item) => item.id === activeId) : undefined
  const invalid = showError && !props.value
  const inputValue = query ?? (selected ? fishSpeciesName(selected, i18n.language, '') : '')

  // 新增表單讓照片入口優先；編輯保留魚種焦點，不因清單晚到而搶走其他欄位的焦點。
  useEffect(() => { if (props.autoFocus !== false) searchRef.current?.focus() }, [props.autoFocus])

  // 原生 required 只能檢查文字是否為空，必須另外驗證是否已明確選取官方 ID。
  useEffect(() => {
    searchRef.current?.setCustomValidity(props.value ? '' : t('fishSpecies.selectionRequired'))
  }, [props.value, t])

  // 方向鍵只捲動目前指向的選項，不改變真正提交的魚種。
  useEffect(() => {
    if (expanded && activeId) document.getElementById(`${id}-option-${activeId}`)?.scrollIntoView({ block: 'nearest' })
  }, [activeId, expanded, id])

  // 編輯文字立即清除舊 ID；即使再次輸入完全相同名稱，仍須明確選取一次。
  function updateQuery(value: string): void {
    if (props.disabled) return
    setQuery(value)
    props.onChange(null)
    setShowError(false)
    setOpen(true)
    // 一般結果可用 Enter 確認；找不到結果時不自動指向「不確定」。
    setActiveId(filterFishSpecies(items, value).find((item) => !item.is_unknown)?.id ?? null)
  }

  // 只有點擊選項或鍵盤確認才寫入 UUID，完成後顯示目前語言的正式名稱。
  function choose(species: FishSpecies): void {
    if (props.disabled || status !== 'ready' || !species.is_active) return
    props.onChange(species.id)
    setQuery(null)
    setShowError(false)
    searchRef.current?.focus()
    setOpen(false)
    setActiveId(null)
  }

  // 以方向鍵瀏覽、Enter 確認、Escape 關閉；Tab 不自動選取，中文組字不觸發提交。
  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) {
      if (event.key === 'Enter') event.preventDefault()
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (active) choose(active)
    } else if (event.key === 'Escape') {
      if (expanded) { event.preventDefault(); event.stopPropagation() }
      setOpen(false)
      setActiveId(null)
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && status === 'ready') {
      event.preventDefault()
      setOpen(true)
      const index = expanded ? matches.findIndex((item) => item.id === activeId) : -1
      const next = index < 0 ? (event.key === 'ArrowDown' ? 0 : matches.length - 1)
        : Math.max(0, Math.min(matches.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))
      setActiveId(matches[next]?.id ?? null)
    }
  }

  return (
    <div className="grid min-w-0 gap-2 text-sm sm:col-span-2"
      onBlur={(event) => {
        // 在欄位內點擊選項不算離開；離開時只關閉選單，不暗中接受第一筆結果。
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false)
          setActiveId(null)
          setShowError(!props.value)
        }
      }}>
      <label id={`${id}-label`} htmlFor={`${id}-search`}>{t('catchLogs.species')}</label>
      <div className="relative min-w-0">
        <input ref={searchRef} id={`${id}-search`} type="text" role="combobox" required
          disabled={props.disabled} value={inputValue} autoComplete="off" spellCheck={false}
          aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? `${id}-list` : undefined}
          aria-activedescendant={active ? `${id}-option-${active.id}` : undefined}
          aria-invalid={invalid || undefined} aria-busy={status === 'loading'}
          aria-describedby={`${id}-hint${invalid ? ` ${id}-error` : ''}`}
          placeholder={t('fishSpecies.search')} onChange={(event) => updateQuery(event.target.value)}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={handleKeyDown}
          onCompositionStart={() => { composing.current = true }}
          onCompositionEnd={() => { composing.current = false }}
          onInvalid={() => setShowError(true)} className={controlClass} />
        {inputValue ? <button type="button" tabIndex={-1} disabled={props.disabled}
          aria-label={t('fishSpecies.clear')} className={`${buttonClass} right-11`}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => { updateQuery(''); searchRef.current?.focus() }}>
          <span aria-hidden="true">×</span>
        </button> : null}
        <button type="button" tabIndex={-1} disabled={props.disabled || status !== 'ready'}
          aria-label={t(expanded ? 'fishSpecies.close' : 'fishSpecies.open')}
          aria-expanded={expanded} aria-controls={expanded ? `${id}-list` : undefined}
          className={`${buttonClass} right-0`} onMouseDown={(event) => event.preventDefault()}
          onClick={() => { searchRef.current?.focus(); setOpen(!expanded); setActiveId(null) }}>
          <span aria-hidden="true">{expanded ? '▴' : '▾'}</span>
        </button>
        {expanded ? <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-lg border border-white/20 bg-[#07101f] shadow-xl">
          {!matches.some((item) => !item.is_unknown) ? <p role="status" className="px-3 py-3 text-sm text-(--fs-muted)">{t('fishSpecies.noMatches')}</p> : null}
          <ul id={`${id}-list`} role="listbox" aria-labelledby={`${id}-label`}
            className="max-h-60 overflow-y-auto overscroll-contain">
            {matches.map((species) => <li key={species.id} id={`${id}-option-${species.id}`}
              role="option" tabIndex={-1} aria-selected={species.id === props.value}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 py-3 wrap-anywhere ${species.id === activeId ? 'bg-[#1d2634]' : 'bg-[#07101f]'} ${species.is_unknown ? 'sticky bottom-0 z-10 border-t border-white/15' : ''}`}
              onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setActiveId(species.id)}
              onClick={() => choose(species)}>
              <span>{fishSpeciesName(species, i18n.language, '')}
                {species.alias_zh_tw && i18n.language.startsWith('zh') ? <span className="text-(--fs-muted)">（{species.alias_zh_tw}）</span> : null}
              </span>
              {species.id === props.value ? <span aria-hidden="true" className="shrink-0 text-(--fs-green)">✓</span> : null}
            </li>)}
          </ul>
        </div> : null}
      </div>
      <p id={`${id}-hint`} className="text-xs text-(--fs-muted)">{t('fishSpecies.hint')}</p>
      {selected && !selected.is_active ? <p className="text-xs text-(--fs-muted)">{t('fishSpecies.inactive')}</p> : null}
      {invalid ? <p id={`${id}-error`} role="alert" className="text-xs text-red-300">{t('fishSpecies.selectionRequired')}</p> : null}
      {status === 'loading' ? <p role="status" className="text-xs text-(--fs-muted)">{t('fishSpecies.loading')}</p> : null}
      {status === 'error' ? <div className="flex flex-wrap items-center gap-2">
        <p role="status" className="text-xs text-(--fs-muted)">{t('fishSpecies.loadFailed')}</p>
        <button type="button" disabled={props.disabled} onClick={retry} className="min-h-11 rounded-lg border border-white/20 px-3">{t('catchLogs.retry')}</button>
      </div> : null}
    </div>
  )
}
