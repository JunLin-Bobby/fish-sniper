import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCatchPhotos } from '../hooks/useCatchPhotos.ts'
import { WorkspaceIcon } from '../../dashboard/components/DashboardNavigation.tsx'

// 只讀目前頁面的照片，沿用到期更新及帳號權限檢查。
export function CatchThumbnail({ apiBaseUrl, id, onUnauthorized }: { apiBaseUrl: string; id: string; onUnauthorized: () => void }) {
  const { photos, status } = useCatchPhotos(apiBaseUrl, id, onUnauthorized)
  const [failedUrl, setFailedUrl] = useState('')
  const { t } = useTranslation()
  const photo = photos[0]
  return <div className="catch-thumbnail">{photo && photo.url !== failedUrl
    ? <img src={photo.url} alt={t('catchLogs.photos.preview', { number: 1 })} loading="lazy" onError={() => setFailedUrl(photo.url)} />
    : <span><WorkspaceIcon name="fish" /><small>{t(status === 'error' || photo ? 'v22.photoFailed' : status === 'loading' ? 'catchLogs.photos.loading' : 'v22.photoMissing')}</small></span>}</div>
}
