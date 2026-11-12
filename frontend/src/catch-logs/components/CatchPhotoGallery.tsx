import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { HttpStatusError, NetworkRequestError, RequestTimeoutError } from '../../api/http.ts'
import { useCatchPhotos } from '../hooks/useCatchPhotos.ts'
import { PhotoMetadataSuggestion } from './PhotoMetadataSuggestion.tsx'

// 依儲存順序顯示照片，切語言或更新短效網址時以照片 ID 保留選取。
export function CatchPhotoGallery(props: {
  apiBaseUrl: string
  logId: string
  busy: boolean
  expanded: boolean
  onExpand: () => void
  onUnauthorized: () => void
  onApplyTime: (caughtAt: string) => Promise<boolean>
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
  const summaryRef = useRef<HTMLElement>(null)
  const galleryRef = useRef<HTMLElement>(null)
  const previewRef = useRef<HTMLButtonElement>(null)
  const fullRef = useRef<HTMLDivElement>(null)
  const returnScroll = useRef<number | null>(null)
  const photo = photos.find(item => item.id === selectedId) ?? photos[0]
  const photoNumber = photo ? photos.indexOf(photo) + 1 : 0
  const failedImage = photo && failedUrls.includes(photo.url)
  const confirm = photo != null && confirmId === photo.id
  const actionsLocked = props.busy || status === 'loading'
  const canExpand = Boolean(photo && !props.busy && loadedUrl === photo.url)

  useEffect(() => { if (confirm) cancelRef.current?.focus() }, [confirm])

  // 完整檢視使用同一個彈窗，返回後恢復正文位置及預覽焦點。
  useLayoutEffect(() => {
    const body = galleryRef.current?.closest('.dialog-content')
    if (!body) return
    if (props.expanded) {
      body.scrollTop = 0
      fullRef.current?.focus({ preventScroll: true })
    } else if (returnScroll.current !== null) {
      body.scrollTop = returnScroll.current
      returnScroll.current = null
      const trigger = previewRef.current ?? galleryRef.current
      trigger?.focus({ preventScroll: true })
    }
  }, [props.expanded])

  // 記下展開前的捲動位置。
  function expand() {
    if (!canExpand) return
    returnScroll.current = galleryRef.current?.closest('.dialog-content')?.scrollTop ?? 0
    props.onExpand()
  }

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
        requestAnimationFrame(() => (summaryRef.current ?? galleryRef.current)?.focus())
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
  const retryButton = <button type="button" className="fs-button" disabled={props.busy} onClick={retry}>{t('catchLogs.retry')}</button>

  return (
    <section ref={galleryRef} tabIndex={-1} aria-label={t('catchLogs.reading.photos')} className="catch-detail-gallery">
      {props.expanded ? (
        <div ref={fullRef} tabIndex={-1} className="catch-detail-full-photo">
          {image || <p role="status">{statusText}</p>}
          {unavailable && retryButton}
        </div>
      ) : photo && image ? (
        <button
          type="button" ref={previewRef} className="catch-detail-photo" aria-busy={loadedUrl !== photo.url}
          aria-label={t('catchLogs.reading.viewFullPhoto')} aria-disabled={!canExpand}
          onClick={expand}
        >
          {image}
          {loadedUrl !== photo.url
            ? <span className="catch-detail-photo-loading" role="status">{t('catchLogs.photos.loading')}</span>
            : <span className="catch-detail-photo-view-label">{t('catchLogs.reading.viewFullPhoto')}</span>}
        </button>
      ) : (
        <div className={loading || unavailable ? 'catch-detail-photo catch-detail-photo-placeholder' : 'catch-detail-photo-placeholder'}>
          <p role="status">{statusText}</p>
          {unavailable && retryButton}
        </div>
      )}

      <div className="catch-detail-photo-controls" hidden={props.expanded}>
        {status === 'error' && photo && !failedImage && <div role="status">
          <p>{t('catchLogs.reading.photoReloadFailed')}</p>{retryButton}
        </div>}

        {photos.length > 1 && (
          <div role="group" aria-label={t('catchLogs.reading.photos')} className="catch-detail-photo-switcher">
            <span role="status">{t('catchLogs.reading.photoCount', { number: photoNumber, total: photos.length })}</span>
            {photos.map((item, index) => (
              <button
                key={item.id} type="button" className="fs-button" disabled={props.busy}
                aria-pressed={item.id === photo?.id}
                onClick={() => { setSelectedId(item.id); setConfirmId(null); setError(null) }}
              >
                {t('catchLogs.photos.photoNumber', { number: index + 1 })}
              </button>
            ))}
          </div>
        )}

        {photo && (
          <details className="catch-detail-photo-options">
            <summary ref={summaryRef}>{t('catchLogs.reading.photoOptions')}</summary>
            <div className="catch-detail-photo-actions">
              <PhotoMetadataSuggestion
                metadata={photo.metadata} busy={actionsLocked || confirm}
                onApply={caughtAt => void act(() => props.onApplyTime(caughtAt))}
              />
              {error && <div role="alert" className="catch-detail-error">
                <p>{t(error)}</p>
                <button type="button" className="fs-button" disabled={props.busy} onClick={retry}>{t('catchLogs.reading.reloadPhotos')}</button>
              </div>}
              {confirm ? (
                <>
                  <p>{t('catchLogs.photos.deleteConfirm')}</p>
                  <div className="catch-detail-photo-switcher">
                    <button
                      type="button" ref={cancelRef} className="fs-button" disabled={actionsLocked}
                      onClick={() => { setConfirmId(null); setError(null); requestAnimationFrame(() => deleteRef.current?.focus()) }}
                    >
                      {t('catchLogs.cancel')}
                    </button>
                    <button
                      type="button" className="fs-button catch-detail-danger" disabled={actionsLocked}
                      onClick={() => void act(() => props.onDelete(photo.id), photo.id)}
                    >
                      {t(props.busy ? 'catchLogs.deleting' : 'catchLogs.confirmDelete')}
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button" ref={deleteRef} className="fs-button catch-detail-danger" disabled={actionsLocked}
                  onClick={() => { setError(null); setConfirmId(photo.id) }}
                >
                  {t('catchLogs.photos.delete')}
                </button>
              )}
            </div>
          </details>
        )}
      </div>
    </section>
  )
}
