import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

// 主框與完整檢視共用正文，返回時恢復原位置與焦點。
export function CatchPhotoPreview({ image, ready, expanded, onExpand, placeholder, controls, empty }: {
  image?: ReactNode
  ready?: boolean
  expanded: boolean
  onExpand: () => void
  placeholder?: ReactNode
  controls?: ReactNode
  empty?: boolean
}) {
  const { t } = useTranslation()
  const preview = useRef<HTMLButtonElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const full = useRef<HTMLDivElement>(null)
  const scroll = useRef<{ body: HTMLElement; top: number } | null>(null)

  useLayoutEffect(() => {
    if (expanded) {
      if (scroll.current) scroll.current.body.scrollTop = 0
      full.current?.focus({ preventScroll: true })
    } else if (scroll.current) {
      scroll.current.body.scrollTop = scroll.current.top
      scroll.current = null
      const trigger = preview.current ?? frame.current
      trigger?.focus({ preventScroll: true })
    }
  }, [expanded])

  return expanded ? <div className="catch-detail-full-photo" ref={full} tabIndex={-1}>
    {image}
    {placeholder}
  </div> : <div className={empty ? 'catch-photo-frame catch-photo-frame--empty' : 'catch-photo-frame'} ref={frame} tabIndex={-1}>
    {image && <button type="button" ref={preview} className="catch-detail-photo" disabled={!ready}
      aria-label={t('catchLogs.reading.viewFullPhoto')} onClick={() => {
        const body = frame.current?.closest<HTMLElement>('.dialog-content')
        if (body) scroll.current = { body, top: body.scrollTop }
        onExpand()
      }}>
      {image}
      {ready && <span className="catch-photo-icon catch-photo-icon--expand" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4" />
        </svg>
      </span>}
    </button>}
    {placeholder && <div className="catch-photo-placeholder">{placeholder}</div>}
    {controls}
  </div>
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
  return <div role="group" aria-label={t('catchLogs.reading.photos')} className="catch-photo-thumbnails">
    <span className="sr-only" role="status">{t('catchLogs.reading.photoCount', { number: selected + 1, total: urls.length })}</span>
    {urls.map((url, index) => <button key={index} type="button" disabled={disabled}
      aria-label={t('catchLogs.photos.photoNumber', { number: index + 1 })}
      aria-pressed={index === selected} onClick={() => onSelect(index)}>
      <span aria-hidden="true">{index + 1}</span>
      {url && <img key={url} src={url} alt="" onError={event => { event.currentTarget.hidden = true }} />}
    </button>)}
  </div>
}
