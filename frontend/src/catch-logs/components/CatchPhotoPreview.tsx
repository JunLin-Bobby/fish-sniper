import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../components/ui/button.tsx'

// 固定 3:4 主照片舞台，統一承載照片、占位提示與角落覆蓋操作。
export function CatchPhotoPreview({ image, placeholder, controls, empty }: {
  image?: ReactNode
  placeholder?: ReactNode
  controls?: ReactNode
  empty?: boolean
}) {
  return (
    <div className="portrait-stage-wrap">
      <div className={empty ? 'catch-photo-frame catch-photo-frame--empty' : 'catch-photo-frame'}>
        {image && <div className="catch-detail-photo">{image}</div>}
        {placeholder && <div className="catch-photo-placeholder">{placeholder}</div>}
        {controls}
      </div>
    </div>
  )
}

// 兩張照片使用可操作的縮圖與選取狀態，張數由輔助科技讀出。
export function CatchPhotoThumbnails({ urls, selected, onSelect, disabled }: {
  urls: (string | null)[]
  selected: number
  onSelect: (index: number) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  if (urls.length < 2) return null
  return (
    <div role="group" aria-label={t('catchLogs.reading.photos')} className="catch-photo-thumbnails">
      <span className="sr-only" role="status">{t('catchLogs.reading.photoCount', { number: selected + 1, total: urls.length })}</span>
      {urls.map((url, index) => (
        <Button
          key={index}
          variant="ghost"
          className="p-0"
          disabled={disabled}
          aria-label={t('catchLogs.photos.photoNumber', { number: index + 1 })}
          aria-pressed={index === selected}
          onClick={() => onSelect(index)}
        >
          <span aria-hidden="true">{index + 1}</span>
          {url && <img key={url} src={url} alt="" onError={event => { event.currentTarget.hidden = true }} />}
        </Button>
      ))}
    </div>
  )
}
