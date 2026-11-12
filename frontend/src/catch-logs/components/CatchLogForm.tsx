import { useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { FishSpeciesPicker } from '../../fish-species/components/FishSpeciesPicker.tsx'
import { fishingMethods, type CatchLog, type CatchLogInput, type FishingMethod } from '../api/catchLogTypes.ts'
import { toLocalDateTimeInput } from '../lib/catchLogPresentation.ts'
import { usePhotoCaptureTime } from '../hooks/usePhotoCaptureTime.ts'
import { CatchPhotoPicker } from './CatchPhotoPicker.tsx'

const inputClass = 'min-h-11 w-full rounded-lg border border-white/20 bg-[#07101f] px-3 py-2 text-base text-(--fs-ink) focus-visible:outline focus-visible:outline-2 focus-visible:outline-(--fs-green)'

// 新增表單一次提交文字與照片；既有紀錄保留文字編輯，不要求手動輸入座標。
export function CatchLogForm(props: {
  apiBaseUrl: string
  onUnauthorized: () => void
  record?: CatchLog
  busy: boolean
  error: string | null
  onSubmit: (input: CatchLogInput, files: File[]) => Promise<void>
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const errorRef = useRef<HTMLParagraphElement>(null)
  const [speciesId, setSpeciesId] = useState<string | null>(props.record?.species_id ?? null)
  const [initialTime] = useState(() => toLocalDateTimeInput(props.record?.caught_at ?? new Date()))
  const [manualTime, setManualTime] = useState<{ date: string; time: string } | null>(props.record
    ? { date: initialTime.slice(0, 10), time: initialTime.slice(11) } : null)
  const [length, setLength] = useState(props.record?.length_cm?.toString() ?? '')
  const [weight, setWeight] = useState(props.record?.weight_g?.toString() ?? '')
  const [method, setMethod] = useState<FishingMethod | ''>(props.record?.fishing_method ?? '')
  const [notes, setNotes] = useState(props.record?.notes ?? '')
  const [validationError, setValidationError] = useState(false)
  const [invalidSize, setInvalidSize] = useState<'length' | 'weight' | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const photoTime = usePhotoCaptureTime(files[0])
  const automaticTime = photoTime.capturedAt ? toLocalDateTimeInput(photoTime.capturedAt) : initialTime
  const caughtDate = manualTime?.date ?? automaticTime.slice(0, 10)
  const caughtTime = manualTime?.time ?? automaticTime.slice(11)
  const readingPhotoTime = !manualTime && photoTime.status === 'reading'
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

  // 驗證必要與數值欄位，將裝置本地時間轉成明確時間點後交給 API。
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (props.busy || readingPhotoTime) return
    // 自動帶入時保留照片的時間點，避免夏令時間重複小時經本地字串轉換後失真。
    const caught = new Date(!manualTime && photoTime.capturedAt ? photoTime.capturedAt : `${caughtDate}T${caughtTime}`)
    const lengthValue = length === '' ? null : Number(length)
    const weightValue = weight === '' ? null : Number(weight)
    const invalid = lengthValue !== null && (!Number.isFinite(lengthValue) || lengthValue <= 0) ? 'length'
      : weightValue !== null && (!Number.isFinite(weightValue) || weightValue <= 0) ? 'weight' : null
    setInvalidSize(invalid)
    if (invalid) {
      document.getElementById(`${id}-${invalid}`)?.focus()
      return
    }
    if (!speciesId || !method || !fishingMethods.includes(method) ||
      !caughtDate || !caughtTime || Number.isNaN(caught.getTime()) ||
      [lengthValue, weightValue].some((value) => value !== null && (!Number.isFinite(value) || value <= 0))) {
      setValidationError(true)
      requestAnimationFrame(() => errorRef.current?.focus())
      return
    }
    setValidationError(false)
    await props.onSubmit({
      species_id: speciesId, caught_at: caught.toISOString(),
      length_cm: lengthValue, weight_g: weightValue,
      fishing_method: method, notes: notes.trim() || null,
    }, files)
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="grid gap-4 rounded-xl border border-white/15 bg-black/15 p-3 sm:p-4" aria-label={t(props.record ? 'catchLogs.edit' : 'catchLogs.add')}>
      <h3 className="font-semibold">{t(props.record ? 'catchLogs.edit' : 'catchLogs.add')}</h3>
      <p className="text-sm text-(--fs-muted)">{t('catchLogs.formHint')}</p>
      <fieldset disabled={props.busy} className="catch-form-fields grid min-w-0 gap-4 disabled:opacity-70">
        {!props.record ? <CatchPhotoPicker files={files} onChange={setFiles} /> : null}
        <FishSpeciesPicker apiBaseUrl={props.apiBaseUrl} onUnauthorized={props.onUnauthorized}
          value={speciesId} originalSpecies={props.record?.species} disabled={props.busy} autoFocus={Boolean(props.record)} onChange={setSpeciesId} />
        <div className="grid min-w-0 gap-2 text-sm">
          <label htmlFor={`${id}-method`}>{t('catchLogs.method')}</label>
          <select id={`${id}-method`} required value={method} onChange={(event) => setMethod(event.target.value as FishingMethod | '')} className={inputClass}>
            <option value="" disabled>{t('catchLogs.selectMethod')}</option>
            {fishingMethods.map((value) => <option key={value} value={value}>{t(`catchLogs.methods.${value}`)}</option>)}
          </select>
        </div>
        <div className="grid min-w-0 gap-2 text-sm">
          <label htmlFor={`${id}-length`}>{t('catchLogs.length')}</label>
          <input id={`${id}-length`} aria-invalid={invalidSize === 'length' || undefined} aria-describedby={invalidSize === 'length' ? `${id}-length-error` : undefined} type="number" inputMode="decimal" min="0" step="any" value={length} onChange={(event) => { setLength(event.target.value); setInvalidSize(null) } } className={inputClass} />
          {invalidSize === 'length' && <p id={`${id}-length-error`} role="alert" className="text-xs text-red-300">{t('catchLogs.invalidInput')}</p>}
        </div>
        <div className="grid min-w-0 gap-2 text-sm">
          <label htmlFor={`${id}-weight`}>{t('catchLogs.weight')}</label>
          <input id={`${id}-weight`} aria-invalid={invalidSize === 'weight' || undefined} aria-describedby={invalidSize === 'weight' ? `${id}-weight-error` : undefined} type="number" inputMode="decimal" min="0" step="any" value={weight} onChange={(event) => { setWeight(event.target.value); setInvalidSize(null) } } className={inputClass} />
          {invalidSize === 'weight' && <p id={`${id}-weight-error`} role="alert" className="text-xs text-red-300">{t('catchLogs.invalidInput')}</p>}
        </div>
        <div className="grid min-w-0 gap-2 text-sm">
          <label htmlFor={`${id}-date`}>{t('catchLogs.caughtDate')}</label>
          <input id={`${id}-date`} type="date" required value={caughtDate} onChange={(event) => setManualTime({ date: event.target.value, time: caughtTime })} className={`${inputClass} min-w-0`} />
        </div>
        <div className="grid min-w-0 gap-2 text-sm">
          <label htmlFor={`${id}-time`}>{t('catchLogs.caughtAt')}</label>
          <input id={`${id}-time`} type="time" required step="1" value={caughtTime} onChange={(event) => setManualTime({ date: caughtDate, time: event.target.value })} className={`${inputClass} min-w-0`} />
        </div>
        <p className="break-words text-xs text-(--fs-muted) sm:col-span-2">{t('catchLogs.timeZone', { timeZone })}</p>
        {files.length > 0 ? <p role="status" className="break-words text-xs text-(--fs-muted) sm:col-span-2">{t(manualTime
          ? 'catchLogs.photos.manualTime' : photoTime.status === 'reading' ? 'catchLogs.photos.readingTime'
            : photoTime.status === 'ready' ? 'catchLogs.photos.timeApplied' : 'catchLogs.photos.timeUnavailable')}</p> : null}
        <div className="grid min-w-0 gap-2 text-sm sm:col-span-2">
          <label htmlFor={`${id}-notes`}>{t('catchLogs.notes')}</label>
          <textarea id={`${id}-notes`} rows={3} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} className={`${inputClass} resize-y`} />
        </div>
      </fieldset>
      {validationError || props.error ? <p ref={errorRef} tabIndex={-1} role="alert" className="text-sm text-red-300">{validationError ? t('catchLogs.invalidInput') : props.error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={props.busy || readingPhotoTime} className="min-h-11 rounded-lg bg-(--fs-green) px-4 text-sm font-bold text-[#031007] disabled:cursor-wait disabled:opacity-60">{t(props.busy ? 'catchLogs.saving' : readingPhotoTime ? 'catchLogs.photos.readingTime' : 'catchLogs.save')}</button>
        <button type="button" disabled={props.busy} onClick={props.onCancel} className="min-h-11 rounded-lg border border-white/20 px-4 text-sm disabled:opacity-60">{t('catchLogs.cancel')}</button>
      </div>
    </form>
  )
}
