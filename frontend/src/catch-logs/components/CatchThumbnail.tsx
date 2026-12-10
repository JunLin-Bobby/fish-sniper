import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCatchPhotos } from '../hooks/useCatchPhotos.ts'
import { WorkspaceIcon } from '../../dashboard/components/DashboardNavigation.tsx'

// 只讀目前頁面的照片，沿用到期更新及帳號權限檢查；回傳滿版 3:4 視覺層與多圖數量標記。
export function CatchThumbnail({ apiBaseUrl, id, onUnauthorized }: { apiBaseUrl: string; id: string; onUnauthorized: () => void }) {
  const { photos, status } = useCatchPhotos(apiBaseUrl, id, onUnauthorized)
  const [failedUrl, setFailedUrl] = useState('')
  const { t } = useTranslation()
  const photo = photos[0]
  return (
    <div className="catch-thumbnail">
      {photo && photo.url !== failedUrl ? (
        <img src={photo.url} alt={t('catchLogs.photos.preview', { number: 1 })} loading="lazy" onError={() => setFailedUrl(photo.url)} />
      ) : (
        <span className="catch-thumbnail-empty">
          <WorkspaceIcon name="fish" />
          <small>{t(status === 'error' || photo ? 'v22.photoFailed' : status === 'loading' ? 'catchLogs.photos.loading' : 'v22.photoMissing')}</small>
        </span>
      )}
      {photos.length > 1 && (
        <span className="photo-glass-chip portrait-photo-count" aria-label={t('catchLogs.reading.photoCount', { number: 1, total: photos.length })}>
          {photos.length}
        </span>
      )}
    </div>
  )
}
