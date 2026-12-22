import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { HttpStatusError } from '../../api/http.ts'
import { Button } from '../../components/ui/button.tsx'
import { Field } from '../../components/ui/field.tsx'
import { Input } from '../../components/ui/input.tsx'
import { Label } from '../../components/ui/label.tsx'
import { NativeSelect } from '../../components/ui/native-select.tsx'
import { WorkspaceDialog } from '../../dashboard/components/WorkspaceDialog.tsx'
import { createGearSetup, deleteGearSetup, updateGearSetup } from '../api/gearApi.ts'
import type { GearCategory, GearLure, GearReel, GearRod, GearSetup } from '../api/gearTypes.ts'

// 新增或編輯套裝組合；必備釣竿與捲線器、路亞選配，缺少必要單品時提供快捷新增入口。
export function GearSetupDialog(props: {
  apiBaseUrl: string
  setup?: GearSetup
  rods: GearRod[]
  reels: GearReel[]
  lures: GearLure[]
  onQuickAddItem: (category: GearCategory) => void
  onUnauthorized: () => void
  onSaved: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const formId = useId()
  const [name, setName] = useState(props.setup?.name ?? '')
  const [rodId, setRodId] = useState(props.setup?.rod_id ?? props.rods[0]?.id ?? '')
  const [reelId, setReelId] = useState(props.setup?.reel_id ?? props.reels[0]?.id ?? '')
  const [lureId, setLureId] = useState(props.setup?.lure_id ?? '')
  const [isPrimary, setIsPrimary] = useState(props.setup?.is_primary ?? false)
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const missingRod = props.rods.length === 0
  const missingReel = props.reels.length === 0
  const missingCore = missingRod || missingReel
  const title = props.setup ? t('gear.dialog.editSetupTitle') : t('gear.dialog.addSetupTitle')

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy || missingCore) return
    const trimmedName = name.trim()
    if (!trimmedName || !rodId || !reelId) {
      setError(t('gear.errors.setupFieldsRequired'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const body = {
        name: trimmedName,
        rod_id: rodId,
        reel_id: reelId,
        lure_id: lureId || null,
        is_primary: isPrimary,
      }
      if (props.setup) {
        await updateGearSetup(props.apiBaseUrl, props.setup.id, body)
      } else {
        await createGearSetup(props.apiBaseUrl, body)
      }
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
    if (!props.setup || busy) return
    setBusy(true)
    setError(null)
    try {
      await deleteGearSetup(props.apiBaseUrl, props.setup.id)
      props.onSaved()
    } catch (failure) {
      if (failure instanceof HttpStatusError && failure.status === 401) {
        props.onUnauthorized()
        return
      }
      setError(t('gear.errors.deleteFailed'))
    } finally {
      setBusy(false)
    }
  }

  const footer = missingCore ? (
    <div className="gear-dialog-footer">
      <div className="gear-dialog-actions gear-dialog-actions--end">
        <Button type="button" variant="outline" onClick={props.onClose}>
          {t('catchLogs.close')}
        </Button>
      </div>
    </div>
  ) : (
    <div className="gear-dialog-footer">
      {props.setup ? (
        confirmDelete ? (
          <div className="gear-dialog-confirm-row">
            <span className="gear-dialog-confirm-text">{t('gear.dialog.confirmDeleteSetup')}</span>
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
      {missingCore ? (
        <div className="gear-missing-core">
          <p>{t('gear.dialog.missingCoreItems')}</p>
          <div className="gear-missing-core-actions">
            {missingRod && (
              <Button type="button" onClick={() => props.onQuickAddItem('rod')}>
                + {t('gear.actions.addCategory', { category: t('gear.categories.rod') })}
              </Button>
            )}
            {missingReel && (
              <Button type="button" onClick={() => props.onQuickAddItem('reel')}>
                + {t('gear.actions.addCategory', { category: t('gear.categories.reel') })}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <form id={formId} className="gear-dialog-form" onSubmit={event => void handleSubmit(event)}>
          <Field>
            <Label htmlFor={`${formId}-name`}>{t('gear.fields.setupName')}</Label>
            <Input
              id={`${formId}-name`}
              required
              maxLength={60}
              autoFocus
              value={name}
              onChange={event => { setName(event.target.value); setError(null) }}
            />
          </Field>
          <Field>
            <Label htmlFor={`${formId}-rod`}>{t('gear.fields.rodRequired')}</Label>
            <NativeSelect
              id={`${formId}-rod`}
              required
              value={rodId}
              onChange={event => { setRodId(event.target.value); setError(null) }}
            >
              {props.rods.map(item => (
                <option key={item.id} value={item.id}>
                  {item.brand ? `${item.name} · ${item.brand}` : item.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <Label htmlFor={`${formId}-reel`}>{t('gear.fields.reelRequired')}</Label>
            <NativeSelect
              id={`${formId}-reel`}
              required
              value={reelId}
              onChange={event => { setReelId(event.target.value); setError(null) }}
            >
              {props.reels.map(item => (
                <option key={item.id} value={item.id}>
                  {item.brand ? `${item.name} · ${item.brand}` : item.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <Label htmlFor={`${formId}-lure`}>{t('gear.fields.lureOptional')}</Label>
            <NativeSelect
              id={`${formId}-lure`}
              value={lureId}
              onChange={event => setLureId(event.target.value)}
            >
              <option value="">{t('gear.fields.noLure')}</option>
              {props.lures.map(item => (
                <option key={item.id} value={item.id}>
                  {item.brand ? `${item.name} · ${item.brand}` : item.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <label className="gear-primary-toggle" htmlFor={`${formId}-primary`}>
            <input
              id={`${formId}-primary`}
              type="checkbox"
              checked={isPrimary}
              onChange={event => setIsPrimary(event.target.checked)}
            />
            <span>{t('gear.fields.isPrimary')}</span>
          </label>
          {error && <p role="alert" className="gear-dialog-error">{error}</p>}
        </form>
      )}
    </WorkspaceDialog>
  )
}
