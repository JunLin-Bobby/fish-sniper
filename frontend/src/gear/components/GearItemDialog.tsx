import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { HttpStatusError } from '../../api/http.ts'
import { Button } from '../../components/ui/button.tsx'
import { Field } from '../../components/ui/field.tsx'
import { Input } from '../../components/ui/input.tsx'
import { Label } from '../../components/ui/label.tsx'
import { NativeSelect } from '../../components/ui/native-select.tsx'
import { WorkspaceDialog } from '../../dashboard/components/WorkspaceDialog.tsx'
import {
  createGearLure,
  createGearReel,
  createGearRod,
  deleteGearLure,
  deleteGearReel,
  deleteGearRod,
  updateGearLure,
  updateGearReel,
  updateGearRod,
} from '../api/gearApi.ts'
import {
  rodPowers,
  type GearLure,
  type GearReel,
  type GearRod,
  type LureLengthUnit,
  type RodPower,
  type RodType,
} from '../api/gearTypes.ts'
import { computeRodLengthCm, parseGearConflictSetupNames } from '../lib/gearPresentation.ts'

export type GearItemDialogTarget =
  | { category: 'rod'; item?: GearRod }
  | { category: 'reel'; item?: GearReel }
  | { category: 'lure'; item?: GearLure }

// 依釣竿、捲線器或路亞顯示專屬結構化欄位，並處理 409 套裝引用刪除保護。
export function GearItemDialog(props: {
  apiBaseUrl: string
  target: GearItemDialogTarget
  onUnauthorized: () => void
  onSaved: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const formId = useId()
  const { target } = props
  const existingItem = target.item

  const [name, setName] = useState(existingItem?.name ?? '')
  const [brand, setBrand] = useState(existingItem?.brand ?? '')

  // 釣竿專屬欄位
  const initialRod = target.category === 'rod' ? target.item : undefined
  const [rodType, setRodType] = useState<RodType>(initialRod?.rod_type ?? 'spinning')
  const [lengthFeet, setLengthFeet] = useState(
    initialRod?.length_feet != null ? String(initialRod.length_feet) : '',
  )
  const [lengthInches, setLengthInches] = useState(
    initialRod?.length_inches != null ? String(initialRod.length_inches) : '',
  )
  const [castMinG, setCastMinG] = useState(
    initialRod?.lure_weight_min_g != null ? String(initialRod.lure_weight_min_g) : '',
  )
  const [castMaxG, setCastMaxG] = useState(
    initialRod?.lure_weight_max_g != null ? String(initialRod.lure_weight_max_g) : '',
  )
  const [power, setPower] = useState<RodPower | ''>(initialRod?.power ?? '')

  // 捲線器專屬欄位
  const initialReel = target.category === 'reel' ? target.item : undefined
  const [reelSpec, setReelSpec] = useState(initialReel?.spec ?? '')

  // 路亞專屬欄位
  const initialLure = target.category === 'lure' ? target.item : undefined
  const [lureLength, setLureLength] = useState(
    initialLure?.length_value != null ? String(initialLure.length_value) : '',
  )
  const [lureLengthUnit, setLureLengthUnit] = useState<LureLengthUnit>(
    initialLure?.length_unit ?? 'cm',
  )
  const [lureWeightG, setLureWeightG] = useState(
    initialLure?.weight_g != null ? String(initialLure.weight_g) : '',
  )

  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const categoryLabel = t(`gear.categories.${target.category}`)
  const title = existingItem
    ? t('gear.dialog.editItemTitle', { category: categoryLabel })
    : t('gear.dialog.addItemTitle', { category: categoryLabel })

  const rodPreviewCm = computeRodLengthCm(lengthFeet.trim(), lengthInches.trim())

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy) return
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError(t('gear.errors.nameRequired'))
      return
    }
    const normalizedBrand = brand.trim() || null

    if (target.category === 'rod') {
      const minG = castMinG.trim() === '' ? null : Number(castMinG.trim())
      const maxG = castMaxG.trim() === '' ? null : Number(castMaxG.trim())
      if (
        (minG !== null && (!Number.isFinite(minG) || minG < 0.1 || minG > 999)) ||
        (maxG !== null && (!Number.isFinite(maxG) || maxG < 0.1 || maxG > 999)) ||
        (minG !== null && maxG !== null && minG > maxG)
      ) {
        setError(t('gear.errors.castWeightInvalid'))
        return
      }
      const ftVal = lengthFeet.trim() === '' ? null : Number(lengthFeet.trim())
      const inVal =
        lengthInches.trim() === ''
          ? (ftVal !== null ? 0 : null)
          : Number(lengthInches.trim())
      if (
        (ftVal === null && inVal !== null) ||
        (ftVal !== null && (!Number.isInteger(ftVal) || ftVal < 1 || ftVal > 30)) ||
        (inVal !== null && (!Number.isInteger(inVal) || inVal < 0 || inVal > 11))
      ) {
        setError(t('gear.errors.rodLengthInvalid'))
        return
      }

      setBusy(true)
      setError(null)
      try {
        const body = {
          name: trimmedName,
          brand: normalizedBrand,
          rod_type: rodType,
          lure_weight_min_g: minG,
          lure_weight_max_g: maxG,
          length_feet: ftVal,
          length_inches: inVal,
          power: power || null,
        }
        if (target.item) await updateGearRod(props.apiBaseUrl, target.item.id, body)
        else await createGearRod(props.apiBaseUrl, body)
        props.onSaved()
      } catch (failure) {
        if (failure instanceof HttpStatusError && failure.status === 401) {
          props.onUnauthorized()
          return
        }
        setError(t('gear.errors.saveFailed'))
      } finally {
        setBusy(false)
      }
      return
    }

    if (target.category === 'lure') {
      const lenVal = lureLength.trim() === '' ? null : Number(lureLength.trim())
      const weightVal = lureWeightG.trim() === '' ? null : Number(lureWeightG.trim())
      if (
        (lenVal !== null && (!Number.isFinite(lenVal) || lenVal <= 0 || lenVal > 999)) ||
        (weightVal !== null && (!Number.isFinite(weightVal) || weightVal < 0.1 || weightVal > 999))
      ) {
        setError(t('gear.errors.lureSpecInvalid'))
        return
      }

      setBusy(true)
      setError(null)
      try {
        const body = {
          name: trimmedName,
          brand: normalizedBrand,
          weight_g: weightVal,
          length_value: lenVal,
          length_unit: lenVal !== null ? lureLengthUnit : null,
        }
        if (target.item) await updateGearLure(props.apiBaseUrl, target.item.id, body)
        else await createGearLure(props.apiBaseUrl, body)
        props.onSaved()
      } catch (failure) {
        if (failure instanceof HttpStatusError && failure.status === 401) {
          props.onUnauthorized()
          return
        }
        setError(t('gear.errors.saveFailed'))
      } finally {
        setBusy(false)
      }
      return
    }

    setBusy(true)
    setError(null)
    try {
      const body = {
        name: trimmedName,
        brand: normalizedBrand,
        spec: reelSpec.trim() || null,
      }
      if (target.item) await updateGearReel(props.apiBaseUrl, target.item.id, body)
      else await createGearReel(props.apiBaseUrl, body)
      props.onSaved()
    } catch (failure) {
      if (failure instanceof HttpStatusError && failure.status === 401) {
        props.onUnauthorized()
        return
      }
      setError(t('gear.errors.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(): Promise<void> {
    if (!existingItem || busy) return
    setBusy(true)
    setError(null)
    try {
      if (target.category === 'rod') await deleteGearRod(props.apiBaseUrl, existingItem.id)
      else if (target.category === 'reel') await deleteGearReel(props.apiBaseUrl, existingItem.id)
      else await deleteGearLure(props.apiBaseUrl, existingItem.id)
      props.onSaved()
    } catch (failure) {
      if (failure instanceof HttpStatusError && failure.status === 401) {
        props.onUnauthorized()
        return
      }
      const conflictNames = parseGearConflictSetupNames(failure)
      if (conflictNames !== null) {
        setConfirmDelete(false)
        setError(
          conflictNames.length > 0
            ? t('gear.errors.itemInUseNamed', { setups: conflictNames.join('、') })
            : t('gear.errors.itemInUse'),
        )
        return
      }
      setError(t('gear.errors.deleteFailed'))
    } finally {
      setBusy(false)
    }
  }

  const footer = (
    <div className="gear-dialog-footer">
      {existingItem ? (
        confirmDelete ? (
          <div className="gear-dialog-confirm-row">
            <span className="gear-dialog-confirm-text">{t('gear.dialog.confirmDeleteItem')}</span>
            <div className="gear-dialog-actions">
              <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirmDelete(false)}>
                {t('catchLogs.cancel')}
              </Button>
              <Button type="button" variant="destructive" disabled={busy} onClick={() => void handleDelete()}>
                {t(busy ? 'catchLogs.deleting' : 'catchLogs.confirmDelete')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="gear-dialog-footer-split">
            <Button type="button" variant="destructive" disabled={busy} onClick={() => { setError(null); setConfirmDelete(true) }}>
              {t('catchLogs.delete')}
            </Button>
            <div className="gear-dialog-actions">
              <Button type="button" variant="outline" disabled={busy} onClick={props.onClose}>
                {t('catchLogs.cancel')}
              </Button>
              <Button type="submit" form={formId} disabled={busy}>
                {t(busy ? 'settings.saving' : 'settings.save')}
              </Button>
            </div>
          </div>
        )
      ) : (
        <div className="gear-dialog-actions gear-dialog-actions--end">
          <Button type="button" variant="outline" disabled={busy} onClick={props.onClose}>
            {t('catchLogs.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={busy}>
            {t(busy ? 'settings.saving' : 'settings.save')}
          </Button>
        </div>
      )}
    </div>
  )

  return (
    <WorkspaceDialog title={title} footer={footer} locked={busy} onClose={props.onClose}>
      <form id={formId} className="gear-dialog-form" onSubmit={event => void handleSubmit(event)} noValidate>
        <Field>
          <Label htmlFor={`${formId}-name`}>{t('gear.fields.modelName')}</Label>
          <Input
            id={`${formId}-name`}
            required
            maxLength={80}
            autoFocus
            value={name}
            onChange={event => { setName(event.target.value); setError(null) }}
          />
        </Field>
        <Field>
          <Label htmlFor={`${formId}-brand`}>{t('gear.fields.brand')}</Label>
          <Input
            id={`${formId}-brand`}
            maxLength={60}
            value={brand}
            onChange={event => setBrand(event.target.value)}
          />
        </Field>

        {target.category === 'rod' && (
          <>
            <Field>
              <Label>{t('gear.fields.rodType')}</Label>
              <div className="gear-segmented" role="radiogroup" aria-label={t('gear.fields.rodType')}>
                {(['spinning', 'casting'] as const).map(type => (
                  <label key={type} className="gear-seg-opt">
                    <input
                      type="radio"
                      name={`${formId}-rodType`}
                      value={type}
                      checked={rodType === type}
                      onChange={() => { setRodType(type); setError(null) }}
                    />
                    <span>{t(`gear.rodTypes.${type}`)}</span>
                  </label>
                ))}
              </div>
            </Field>

            <Field>
              <Label htmlFor={`${formId}-ft`}>{t('gear.fields.rodLength')}</Label>
              <div className="gear-length-row">
                <div className="gear-unit-input">
                  <Input
                    id={`${formId}-ft`}
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="30"
                    step="1"
                    value={lengthFeet}
                    onChange={event => { setLengthFeet(event.target.value); setError(null) }}
                  />
                  <span className="gear-unit-suffix">ft</span>
                </div>
                <div className="gear-unit-input">
                  <Input
                    id={`${formId}-in`}
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max="11"
                    step="1"
                    aria-label="in"
                    value={lengthInches}
                    onChange={event => { setLengthInches(event.target.value); setError(null) }}
                  />
                  <span className="gear-unit-suffix">in</span>
                </div>
                <output
                  className="gear-cm-readonly"
                  htmlFor={`${formId}-ft ${formId}-in`}
                  aria-live="polite"
                >
                  {rodPreviewCm != null ? `${rodPreviewCm} cm` : '— cm'}
                </output>
              </div>
            </Field>

            <Field>
              <Label htmlFor={`${formId}-cast-min`}>{t('gear.fields.castWeight')}</Label>
              <div className="gear-range-row">
                <div className="gear-unit-input">
                  <Input
                    id={`${formId}-cast-min`}
                    type="number"
                    inputMode="decimal"
                    min="0.1"
                    max="999"
                    step="0.1"
                    value={castMinG}
                    onChange={event => { setCastMinG(event.target.value); setError(null) }}
                  />
                  <span className="gear-unit-suffix">g</span>
                </div>
                <span className="gear-range-sep" aria-hidden="true">–</span>
                <div className="gear-unit-input">
                  <Input
                    id={`${formId}-cast-max`}
                    type="number"
                    inputMode="decimal"
                    min="0.1"
                    max="999"
                    step="0.1"
                    aria-label="max g"
                    value={castMaxG}
                    onChange={event => { setCastMaxG(event.target.value); setError(null) }}
                  />
                  <span className="gear-unit-suffix">g</span>
                </div>
              </div>
            </Field>

            <Field>
              <Label htmlFor={`${formId}-power`}>{t('gear.fields.power')}</Label>
              <NativeSelect
                id={`${formId}-power`}
                value={power}
                onChange={event => setPower(event.target.value as RodPower | '')}
              >
                <option value="">{t('gear.fields.unsetOption')}</option>
                {rodPowers.map(item => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </NativeSelect>
            </Field>
          </>
        )}

        {target.category === 'reel' && (
          <Field>
            <Label htmlFor={`${formId}-spec`}>{t('gear.fields.spec')}</Label>
            <Input
              id={`${formId}-spec`}
              maxLength={120}
              value={reelSpec}
              onChange={event => setReelSpec(event.target.value)}
            />
          </Field>
        )}

        {target.category === 'lure' && (
          <div className="gear-lure-spec-grid">
            <Field>
              <Label htmlFor={`${formId}-lure-len`}>{t('gear.fields.lureLength')}</Label>
              <div className="gear-lure-len-row">
                <Input
                  id={`${formId}-lure-len`}
                  type="number"
                  inputMode="decimal"
                  min="0.1"
                  max="999"
                  step="0.1"
                  value={lureLength}
                  onChange={event => { setLureLength(event.target.value); setError(null) }}
                />
                <NativeSelect
                  className="gear-unit-select"
                  aria-label={t('gear.fields.lureLengthUnit')}
                  value={lureLengthUnit}
                  onChange={event => setLureLengthUnit(event.target.value as LureLengthUnit)}
                >
                  <option value="cm">cm</option>
                  <option value="in">in</option>
                </NativeSelect>
              </div>
            </Field>
            <Field>
              <Label htmlFor={`${formId}-lure-weight`}>{t('gear.fields.lureWeight')}</Label>
              <div className="gear-unit-input">
                <Input
                  id={`${formId}-lure-weight`}
                  type="number"
                  inputMode="decimal"
                  min="0.1"
                  max="999"
                  step="0.1"
                  value={lureWeightG}
                  onChange={event => { setLureWeightG(event.target.value); setError(null) }}
                />
                <span className="gear-unit-suffix">g</span>
              </div>
            </Field>
          </div>
        )}

        {error && <p role="alert" className="gear-dialog-error">{error}</p>}
      </form>
    </WorkspaceDialog>
  )
}
