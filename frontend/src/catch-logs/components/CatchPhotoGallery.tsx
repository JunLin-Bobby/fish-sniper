import { Button } from '../../components/ui/button.tsx'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { HttpStatusError, NetworkRequestError, RequestTimeoutError } from '../../api/http.ts'
import { useCatchPhotos } from '../hooks/useCatchPhotos.ts'
import { CatchPhotoPreview, CatchPhotoThumbnails } from './CatchPhotoPreview.tsx'
import { PhotoMetadataSuggestion } from './PhotoMetadataSuggestion.tsx'

// 依儲存順序顯示照片，切語言或更新短效網址時以照片 ID 保留選取。
export function CatchPhotoGallery(props: {
  apiBaseUrl: string
  logId: string
  busy: boolean
  expanded: boolean
  onExpand: () => void
  onUnauthorized: () => void
  onApplyTime?: (caughtAt: string) => Promise<boolean>
  onDelete: (photoId: string) => Promise<boolean>
}) {
  const { t } = useTranslation()
  const { photos, status, refresh, forget } = useCatchPhotos(props.apiBaseUrl, props.logId, props.onUnauthorized)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null)
  const [failedUrls, setFailedUrls] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const deleteRef = useRef<HTMLButtonElement>(null)
  const galleryRef = useRef<HTMLElement>(null)
  const photo = photos.find(item => item.id === selectedId) ?? photos[0]
  const photoNumber = photo ? photos.indexOf(photo) + 1 : 0
  const failedImage = photo && failedUrls.includes(photo.url)
  const confirm = photo != null && confirmId === photo.id
  const actionsLocked = props.busy || status === 'loading'
  const canExpand = Boolean(photo && !failedImage && !props.busy && !confirm && loadedUrl === photo.url)

  useEffect(() => { if (confirm) cancelRef.current?.focus() }, [confirm])

  // 套用時間或刪除失敗時保留目前照片與操作狀態。
  async function act(operation: () => Promise<boolean>, deletedId?: string) {
    setError(null)
    try {
      if (!await operation()) return
      if (deletedId) {
        forget(deletedId)
        setSelectedId(null)
        setConfirmId(null)
        refresh()
        requestAnimationFrame(() => (deleteRef.current ?? galleryRef.current)?.focus())
      }
    } catch (failure) {
      if (failure instanceof HttpStatusError && failure.status === 401) props.onUnauthorized()
      setError(failure instanceof RequestTimeoutError ? 'catchLogs.actionTimeout'
        : failure instanceof NetworkRequestError ? 'catchLogs.actionNetwork' : 'catchLogs.photos.failed')
    }
  }

  // 重新讀取簽署網址，也允許重試相同網址的圖片。
  function retry() {
    setFailedUrls([])
    if (failedImage) setLoadedUrl(null)
    setConfirmId(null)
    setError(null)
    refresh()
  }

  const image = photo && !failedImage && (
    <img
      src={photo.url}
      alt={t('catchLogs.photos.preview', { number: photoNumber })}
      onLoad={() => setLoadedUrl(photo.url)}
      onError={() => setFailedUrls(values => [...values, photo.url])}
    />
  )
  const loading = status === 'loading' || (photo && !failedImage && loadedUrl !== photo.url)
  const unavailable = Boolean(failedImage || status === 'error')
  const statusText = t(unavailable ? 'v22.photoFailed' : loading ? 'catchLogs.photos.loading' : 'v22.photoMissing')
  const retryButton = <Button type="button" variant="outline" disabled={props.busy} onClick={retry}>{t('catchLogs.retry')}</Button>

  return (
    <section ref={galleryRef} tabIndex={-1} aria-label={t('catchLogs.reading.photos')} className="catch-photo-gallery">
      <CatchPhotoPreview
        expanded={props.expanded} onExpand={props.onExpand}
        image={image} ready={canExpand}
        empty={!photo && !loading && !unavailable}
        placeholder={(!image || loading) && <>
          <p role="status">{statusText}</p>
          {unavailable && retryButton}
        </>}
        controls={photo && <Button variant="outline" ref={deleteRef}
          className="catch-photo-icon catch-photo-icon--remove p-0" disabled={actionsLocked || confirm}
          aria-label={t('catchLogs.photos.delete')}
          onClick={() => { setError(null); setConfirmId(photo.id) }}>−</Button>}
      />

      <div className="catch-photo-controls" hidden={props.expanded}>
        {confirm && <div className="catch-photo-confirm">
          <p>{t(props.onApplyTime ? 'catchLogs.photos.deleteConfirm' : 'catchLogs.photos.editDeleteConfirm')}</p>
          <div className="catch-detail-footer-actions">
            <Button type="button" ref={cancelRef} variant="outline" disabled={actionsLocked}
              onClick={() => {
                setConfirmId(null)
                setError(null)
                requestAnimationFrame(() => deleteRef.current?.focus({ preventScroll: true }))
              }}>{t('catchLogs.cancel')}</Button>
            <Button type="button" variant="destructive" disabled={actionsLocked}
              onClick={() => void act(() => props.onDelete(photo.id), photo.id)}>
              {t(props.busy ? 'catchLogs.deleting' : 'catchLogs.confirmDelete')}
            </Button>
          </div>
        </div>}
        {error && <div role="alert" className="catch-detail-error">
          <p>{t(error)}</p>
          <Button type="button" variant="outline" disabled={props.busy} onClick={retry}>{t('catchLogs.reading.reloadPhotos')}</Button>
        </div>}
        {status === 'error' && photo && !failedImage && <div role="status">
          <p>{t('catchLogs.reading.photoReloadFailed')}</p>{retryButton}
        </div>}

        <CatchPhotoThumbnails urls={photos.map(item => item.url)} selected={photoNumber - 1} disabled={props.busy}
          onSelect={index => { setSelectedId(photos[index].id); setConfirmId(null); setError(null) }} />

        {photo && <details className="catch-photo-options">
          <summary>{t('catchLogs.reading.photoOptions')}</summary>
          <PhotoMetadataSuggestion
            metadata={photo.metadata} busy={actionsLocked || confirm}
            onApply={props.onApplyTime && (caughtAt => void act(() => props.onApplyTime!(caughtAt)))}
          />
        </details>}
      </div>
    </section>
  )
}
