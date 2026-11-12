import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePhotoPreview } from '../hooks/usePhotoPreview.ts'
import { validatePhotoSelection } from '../lib/photoSelection.ts'

// 顯示原生或轉換後的本機預覽，失敗不阻擋原檔上傳；標明第一張是自動時間來源。
function SelectedPhoto(props: { file: File; index: number; onRemove: () => void }) {
  const { t } = useTranslation()
  const { url, status } = usePhotoPreview(props.file)
  return <li className="grid min-w-0 gap-2 rounded-lg border border-white/15 p-3">
    <p className="text-xs text-(--fs-muted)">{t(props.index === 0 ? 'catchLogs.photos.timeSource' : 'catchLogs.photos.photoNumber', { number: props.index + 1 })}</p>
    {url ? <img src={url} alt={t('catchLogs.photos.preview', { number: props.index + 1 })} className="h-32 w-full rounded object-contain" /> : <p role="status" className="flex h-32 items-center justify-center text-sm text-(--fs-muted)">{t(status === 'preparing' ? 'catchLogs.photos.preparingPreview' : 'catchLogs.photos.noPreview')}</p>}
    <p className="break-all text-sm">{props.file.name}</p>
    <button type="button" onClick={props.onRemove} className="min-h-11 rounded-lg border border-white/20 px-3 text-sm">{t('catchLogs.photos.removeSelection')}</button>
  </li>
}

// 這是魚獲表單的子元件，不自行發送上傳請求，照片與文字一起按儲存送出。
export function CatchPhotoPicker(props: { files: File[]; onChange: (files: File[]) => void }) {
  const { t } = useTranslation()
  const id = useId()
  const fileInput = useRef<HTMLInputElement>(null)
  const [error, setError] = useState(false)
  return <div className="catch-photo-picker grid min-w-0 gap-3 sm:col-span-2">
    <label htmlFor={id}>{t('catchLogs.photos.label')}</label>
    <p className="text-xs text-(--fs-muted)">{t('catchLogs.photos.hint')}</p>
    <input ref={fileInput} id={id} type="file" tabIndex={-1} accept=".jpg,.jpeg,.png,.heic,.heif,image/jpeg,image/png,image/heic,image/heif" multiple disabled={props.files.length >= 2} className="sr-only" onChange={(event) => {
      const next = [...props.files, ...Array.from(event.target.files ?? [])]
      event.target.value = ''
      if (!validatePhotoSelection(next)) { setError(true); return }
      setError(false)
      props.onChange(next)
    }} />
    {/* 使用自己的選圖入口及張數，避免 input 清空後出現誤導的「未選擇檔案」。 */}
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" autoFocus disabled={props.files.length >= 2} onClick={() => fileInput.current?.click()}
        className="min-h-11 rounded-lg border border-white/20 px-4 text-sm disabled:opacity-60">
        {t(props.files.length >= 2 ? 'catchLogs.photos.selectionFull' : props.files.length ? 'catchLogs.photos.addSelection' : 'catchLogs.photos.chooseSelection')}
      </button>
      {props.files.length ? <p role="status" className="text-xs text-(--fs-muted)">{t('catchLogs.photos.selectedCount', { count: props.files.length })}</p> : null}
    </div>
    {error ? <p role="alert" className="text-sm text-red-300">{t('catchLogs.photos.invalid')}</p> : null}
    <ul className="grid min-w-0 gap-3 sm:grid-cols-2">{props.files.map((file, index) => <SelectedPhoto key={`${file.name}-${file.lastModified}-${index}`} file={file} index={index} onRemove={() => { props.onChange(props.files.filter((_, position) => position !== index)); setError(false) }} />)}</ul>
  </div>
}
