import { Button } from '../../components/ui/button.tsx'
import { Card } from '../../components/ui/card.tsx'
import { Field } from '../../components/ui/field.tsx'
import { Input } from '../../components/ui/input.tsx'
import { Label } from '../../components/ui/label.tsx'
import { NativeSelect } from '../../components/ui/native-select.tsx'
import { Textarea } from '../../components/ui/textarea.tsx'
import { useLayoutEffect, useId, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { FishSpeciesPicker } from '../../fish-species/components/FishSpeciesPicker.tsx'
import type { GearSetup } from '../../gear/api/gearTypes.ts'
import { formatGearSetupOption } from '../../gear/lib/gearPresentation.ts'
import { fishingMethods, type CatchLocation, type CatchLog, type CatchLogInput, type FishingMethod } from '../api/catchLogTypes.ts'
import { toLocalDateTimeInput } from '../lib/catchLogPresentation.ts'
import { usePhotoCaptureTime } from '../hooks/usePhotoCaptureTime.ts'
import { CatchPhotoGallery } from './CatchPhotoGallery.tsx'
import { CatchPhotoPicker } from './CatchPhotoPicker.tsx'
import { CatchLocationPicker } from './CatchLocationPicker.tsx'

// 保留表單與照片狀態，位置可選填並隨魚獲一起提交。
export function CatchLogForm(props: {
  apiBaseUrl: string
  onUnauthorized: () => void
  record?: CatchLog
  busy: boolean
  error: string | null
  onSubmit: (input: CatchLogInput, files: File[]) => Promise<void>
  onCancel: () => void
  footer: HTMLElement | null
  onDeletePhoto: (id: string) => Promise<boolean>
  pickingLocation: boolean
  onPickingLocationChange: (open: boolean) => void
  gearSetups?: GearSetup[]
}) {
  const { t } = useTranslation()
  const id = useId()
  const errorRef = useRef<HTMLParagraphElement>(null)
  const [speciesId, setSpeciesId] = useState<string | null>(props.record?.species_id ?? null)
  const [initialTime] = useState(() => toLocalDateTimeInput(props.record?.caught_at ?? new Date()))
  const [manualTime, setManualTime] = useState<{ date: string; time: string } | null>(null)
  const [length, setLength] = useState(props.record?.length_cm?.toString() ?? '')
  const [weight, setWeight] = useState(props.record?.weight_g?.toString() ?? '')
  const [method, setMethod] = useState<FishingMethod | ''>(props.record?.fishing_method ?? '')
  const [gearSetupId, setGearSetupId] = useState<string>(props.record?.gear_setup_id ?? '')
  const [notes, setNotes] = useState(props.record?.notes ?? '')
  const [validationError, setValidationError] = useState(false)
  const [invalidSize, setInvalidSize] = useState<'length' | 'weight' | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [locationDraft, setLocationDraft] = useState<CatchLocation | null | undefined>()
  const location = locationDraft === undefined ? props.record?.location ?? null : locationDraft
  const chooseLocation = useRef<HTMLButtonElement>(null)
  const mapView = useRef<HTMLDivElement>(null)
  const returnScroll = useRef<{ body: HTMLElement; top: number } | null>(null)
  const photoTime = usePhotoCaptureTime(files[0])
  const automaticTime = photoTime.capturedAt ? toLocalDateTimeInput(photoTime.capturedAt) : initialTime
  const caughtDate = manualTime?.date ?? automaticTime.slice(0, 10)
  const caughtTime = manualTime?.time ?? automaticTime.slice(11)
  const readingPhotoTime = !manualTime && photoTime.status === 'reading'
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

  // 選點使用同一彈窗，返回時恢復正文位置與觸發按鈕。
  useLayoutEffect(() => {
    const previous = returnScroll.current
    if (!previous) return
    if (props.pickingLocation) {
      previous.body.scrollTop = 0
      mapView.current?.focus({ preventScroll: true })
    } else {
      previous.body.scrollTop = previous.top
      returnScroll.current = null
      chooseLocation.current?.focus({ preventScroll: true })
    }
  }, [props.pickingLocation])

  // 記錄開圖前的捲動位置，切換畫面時不重建表單。
  function openLocation() {
    const body = chooseLocation.current?.closest<HTMLElement>('.dialog-content')
    if (body) returnScroll.current = { body, top: body.scrollTop }
    props.onPickingLocationChange(true)
  }

  // 驗證必要與數值欄位，將裝置本地時間轉成明確時間點後交給 API。
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (props.busy || readingPhotoTime || props.pickingLocation) return
    // 保留原有或照片的時間點，避免夏令時間重複小時經本地字串轉換後失真。
    const savedOrPhotoTime = manualTime ? null : props.record?.caught_at ?? photoTime.capturedAt
    const caught = new Date(savedOrPhotoTime ?? `${caughtDate}T${caughtTime}`)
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
      !caughtDate || !caughtTime || Number.isNaN(caught.getTime())) {
      setValidationError(true)
      requestAnimationFrame(() => errorRef.current?.focus())
      return
    }
    setValidationError(false)
    await props.onSubmit({
      species_id: speciesId, caught_at: caught.toISOString(),
      length_cm: lengthValue, weight_g: weightValue,
      fishing_method: method, notes: notes.trim() || null,
      gear_setup_id: gearSetupId || null,
      ...(locationDraft !== undefined ? { location: locationDraft } : {}),
    }, files)
  }

  return <>
    <form id={id} hidden={props.pickingLocation} onSubmit={event => void submit(event)}
      aria-label={t(props.record ? 'catchLogs.edit' : 'catchLogs.add')}>
      <fieldset disabled={props.busy} className="catch-form-fields">
        {props.record
          ? <CatchPhotoGallery logId={props.record.id} apiBaseUrl={props.apiBaseUrl}
              onUnauthorized={props.onUnauthorized} onDelete={props.onDeletePhoto}
              busy={props.busy} />
          : <CatchPhotoPicker files={files} onChange={setFiles} metadata={photoTime} />}
        <div className="catch-sections">
          <Card asChild className="catch-section rounded-xl">
            <section>
              <h3>{t('catchLogs.reading.fishInfo')}</h3>
              <FishSpeciesPicker apiBaseUrl={props.apiBaseUrl} onUnauthorized={props.onUnauthorized}
                value={speciesId} originalSpecies={props.record?.species} disabled={props.busy}
                autoFocus={false} onChange={setSpeciesId} />
              <div className="catch-field-pair">
                <Field>
                  <Label htmlFor={`${id}-length`}>{t('catchLogs.length')}</Label>
                  <Input id={`${id}-length`} aria-invalid={invalidSize === 'length' || undefined} aria-describedby={invalidSize === 'length' ? `${id}-length-error` : undefined} type="number" inputMode="decimal" min="0" step="any" value={length} onChange={(event) => { setLength(event.target.value); setInvalidSize(null) } } />
                  {invalidSize === 'length' && <p id={`${id}-length-error`} role="alert" className="text-xs text-(--fs-danger)">{t('catchLogs.positiveMeasurement')}</p>}
                </Field>
                <Field>
                  <Label htmlFor={`${id}-weight`}>{t('catchLogs.weight')}</Label>
                  <Input id={`${id}-weight`} aria-invalid={invalidSize === 'weight' || undefined} aria-describedby={invalidSize === 'weight' ? `${id}-weight-error` : undefined} type="number" inputMode="decimal" min="0" step="any" value={weight} onChange={(event) => { setWeight(event.target.value); setInvalidSize(null) } } />
                  {invalidSize === 'weight' && <p id={`${id}-weight-error`} role="alert" className="text-xs text-(--fs-danger)">{t('catchLogs.positiveMeasurement')}</p>}
                </Field>
              </div>
              <div className="catch-field-pair">
                <Field>
                  <Label htmlFor={`${id}-date`}>{t('catchLogs.caughtDate')}</Label>
                  <Input id={`${id}-date`} type="date" required value={caughtDate} onChange={(event) => setManualTime({ date: event.target.value, time: caughtTime })} />
                </Field>
                <Field>
                  <Label htmlFor={`${id}-time`}>{t('catchLogs.caughtAt')}</Label>
                  <Input id={`${id}-time`} type="time" required step="1" value={caughtTime} onChange={(event) => setManualTime({ date: caughtDate, time: event.target.value })} />
                </Field>
              </div>
              <p className="catch-meta-text">
                {timeZone}
                {!manualTime && photoTime.capturedAt && <span role="status"> · {t('catchLogs.photos.timeApplied')}</span>}
              </p>
              <dl className="catch-value">
                <div><dt>{t('catchLogs.reading.weather')}</dt><dd>{t('catchLogs.unspecified')}</dd></div>
              </dl>
              <Field>
                <Label htmlFor={`${id}-notes`}>{t('catchLogs.notes')}</Label>
                <Textarea id={`${id}-notes`} rows={3} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />
              </Field>
            </section>
          </Card>
          <Card asChild className="catch-section catch-section--recessed rounded-xl">
            <section>
              <h3>{t('catchLogs.reading.methodGear')}</h3>
              <Field>
                <Label htmlFor={`${id}-method`}>{t('catchLogs.method')}</Label>
                <NativeSelect id={`${id}-method`} required value={method} onChange={(event) => setMethod(event.target.value as FishingMethod | '')}>
                  <option value="" disabled>{t('catchLogs.selectMethod')}</option>
                  {fishingMethods.map((value) => <option key={value} value={value}>{t(`catchLogs.methods.${value}`)}</option>)}
                </NativeSelect>
              </Field>
              <Field>
                <Label htmlFor={`${id}-gear`}>{t('catchLogs.gearSetup')}</Label>
                <NativeSelect id={`${id}-gear`} value={gearSetupId} onChange={(event) => setGearSetupId(event.target.value)}>
                  <option value="">{t('catchLogs.noGearSetup')}</option>
                  {props.record?.gear_setup && !(props.gearSetups ?? []).some(setup => setup.id === props.record?.gear_setup?.id) && (
                    <option value={props.record.gear_setup.id}>{props.record.gear_setup.name}</option>
                  )}
                  {(props.gearSetups ?? []).map((setup) => (
                    <option key={setup.id} value={setup.id}>{formatGearSetupOption(setup)}</option>
                  ))}
                </NativeSelect>
              </Field>
            </section>
          </Card>
          <Card asChild className="catch-section rounded-xl">
            <section>
              <h3>{t('catchLogs.reading.map')}</h3>
              <p className="catch-meta-text" aria-live="polite">{t(location ? 'fishingMap.locationSet' : 'fishingMap.locationUnset')}</p>
              <div className="catch-detail-footer-actions">
                <Button type="button" variant="outline" ref={chooseLocation} onClick={openLocation}>
                  {t(location ? 'catchLogs.changeLocation' : 'fishingMap.choose')}
                </Button>
                {location && <Button type="button" variant="outline" onClick={() => {
                  setLocationDraft(null)
                  chooseLocation.current?.focus({ preventScroll: true })
                }}>{t('fishingMap.clear')}</Button>}
              </div>
            </section>
          </Card>
          {validationError && <p ref={errorRef} tabIndex={-1} role="alert" className="catch-detail-error">
            {t('catchLogs.invalidInput')}
          </p>}
        </div>
      </fieldset>
    </form>
    {props.footer && createPortal(
      <div className="catch-detail-footer">
        {props.error && <p role="alert" className="catch-detail-error">{props.error}</p>}
        <div className="catch-detail-footer-actions">
          <Button type="button" disabled={props.busy} onClick={props.onCancel} variant="outline">{t('catchLogs.cancel')}</Button>
          <Button type="submit" form={id} disabled={props.busy || readingPhotoTime}>
            {t(props.busy ? 'catchLogs.saving' : readingPhotoTime ? 'catchLogs.photos.readingTime' : 'catchLogs.save')}
          </Button>
        </div>
      </div>, props.footer)}
    {props.pickingLocation && <div className="catch-map-view" ref={mapView} tabIndex={-1}>
      <CatchLocationPicker initialLocation={location}
        photoLocation={photoTime.location} allowPhoto={locationDraft === undefined && !props.record?.location}
        readingPhoto={photoTime.status === 'reading'} apiBaseUrl={props.apiBaseUrl} onUnauthorized={props.onUnauthorized}
        onConfirm={value => { setLocationDraft(value); props.onPickingLocationChange(false) }}
        onCancel={() => props.onPickingLocationChange(false)} />
    </div>}
  </>
}
