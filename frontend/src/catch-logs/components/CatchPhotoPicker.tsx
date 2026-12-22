import { Minus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/button.tsx'
import { usePhotoPreview } from '../hooks/usePhotoPreview.ts'
import type { usePhotoCaptureTime } from '../hooks/usePhotoCaptureTime.ts'
import { validatePhotoSelection } from '../lib/photoSelection.ts'
import { CatchPhotoPreview, CatchPhotoThumbnails } from './CatchPhotoPreview.tsx'

function CameraPlusIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z" />
      <circle cx="12" cy="13" r="3" />
      <path d="M5 3v4M3 5h4" />
    </svg>
  )
}

// 選圖及移除只修改表單中的本機檔案，封面與 EXIF 來源仍依儲存順序。
export function CatchPhotoPicker({ files, onChange, metadata }: {
  files: File[]
  onChange: (files: File[]) => void
  metadata: ReturnType<typeof usePhotoCaptureTime>
}) {
  const { t, i18n } = useTranslation()
  const fileInput = useRef<HTMLInputElement>(null)
  const add = useRef<HTMLButtonElement>(null)
  const remove = useRef<HTMLButtonElement>(null)
  const [index, setIndex] = useState(0)
  const [error, setError] = useState(false)
  const first = usePhotoPreview(files[0])
  const second = usePhotoPreview(files[1])
  const photo = index === 0 ? first : second
  const hasPhoto = files.length > 0
  const addLabel = t('catchLogs.photos.addSelection')
  const chooser = files.length < 2 && (
    <Button
      type="button"
      variant={hasPhoto ? 'outline' : 'secondary'}
      ref={add}
      className={hasPhoto ? 'catch-photo-icon catch-photo-icon--add' : 'catch-photo-empty-add'}
      aria-label={addLabel}
      onClick={() => fileInput.current?.click()}
    >
      <CameraPlusIcon />
      <span>{addLabel}</span>
    </Button>
  )

  return (
    <section aria-label={t('catchLogs.reading.photos')} className="catch-photo-gallery">
      <input
        ref={fileInput}
        type="file"
        hidden
        multiple
        accept=".jpg,.jpeg,.png,.heic,.heif,image/jpeg,image/png,image/heic,image/heif"
        disabled={files.length >= 2}
        onChange={event => {
          const selected = Array.from(event.target.files ?? [])
          event.target.value = ''
          if (!selected.length) return
          const next = [...files, ...selected]
          if (!validatePhotoSelection(next)) { setError(true); return }
          setError(false)
          setIndex(next.length - 1)
          onChange(next)
          requestAnimationFrame(() => remove.current?.focus({ preventScroll: true }))
        }}
      />
      <CatchPhotoPreview
        empty={!hasPhoto}
        image={photo.url ? <img src={photo.url} alt={t('catchLogs.photos.preview', { number: index + 1 })} /> : undefined}
        placeholder={!hasPhoto ? chooser : !photo.url && (
          <p role="status">
            {t(photo.status === 'error' ? 'catchLogs.photos.noPreview' : 'catchLogs.photos.preparingPreview')}
          </p>
        )}
        controls={hasPhoto && (
          <>
            <Button
              type="button"
              ref={remove}
              variant="outline"
              aria-label={t('catchLogs.photos.removeSelection')}
              className="catch-photo-icon catch-photo-icon--remove p-0"
              onClick={() => {
                const rest = files.filter((_, position) => position !== index)
                setIndex(0)
                setError(false)
                onChange(rest)
                requestAnimationFrame(() => (rest.length ? remove.current : add.current)?.focus({ preventScroll: true }))
              }}
            >
              <Minus size={14} strokeWidth={2.75} aria-hidden="true" />
            </Button>
            {chooser}
          </>
        )}
      />
      <div className="catch-photo-controls">
        <CatchPhotoThumbnails
          urls={files.map((_, position) => position === 0 ? first.url : second.url)}
          selected={index}
          onSelect={setIndex}
        />
        <div className="catch-photo-meta">
          <details className="catch-photo-options">
            <summary>{t('catchLogs.reading.photoOptions')}</summary>
            <p>{t('catchLogs.photos.fileLimits')}</p>
            {hasPhoto && (
              <>
                <p>{t('catchLogs.photos.firstSource')}</p>
                {metadata.capturedAt && <p>{t('catchLogs.photos.capturedAt', { time: new Date(metadata.capturedAt).toLocaleString(i18n.language) })}</p>}
                {metadata.location && <p>{t('catchLogs.photos.gpsCandidate')}</p>}
              </>
            )}
          </details>
          <span>{t('catchLogs.photos.maxTwo')}</span>
        </div>
        {error && <p role="alert" className="catch-detail-error">{t('catchLogs.photos.invalid')}</p>}
      </div>
    </section>
  )
}
