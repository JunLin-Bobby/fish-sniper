import { Button } from '../../components/ui/button.tsx'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { changeAppLanguage } from '../../i18n/config.ts'

type WorkspaceDialogProps = {
  title: string
  variant?: 'catch-detail'
  closeLabel?: string
  subtitle?: string
  contentKey?: string
  footer?: ReactNode
  footerHidden?: boolean
  locked?: boolean
  onClose: () => void
  children: ReactNode
}

// 原生 dialog 限制焦點，畫面切換與切語言共用同一個彈窗。
export function WorkspaceDialog({ title, variant, closeLabel, subtitle, contentKey, footer, footerHidden, locked = false, onClose, children }: WorkspaceDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const heading = useId()
  const { t, i18n } = useTranslation()
  const className = ['workspace-dialog', (footer || variant) && 'workspace-dialog--with-footer',
    variant === 'catch-detail' && 'workspace-dialog--catch-detail'].filter(Boolean).join(' ')
  useEffect(() => {
    const trigger = document.activeElement as HTMLElement | null
    const dialog = ref.current!
    const overflow = document.body.style.overflow
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = overflow
      if (trigger?.isConnected && trigger.getClientRects().length) trigger.focus({ preventScroll: true })
      if (document.activeElement !== trigger) {
        document.querySelector<HTMLElement>('#workspace-main')?.focus({ preventScroll: true })
      }
    }
  }, [])

  // 切換紀錄或表單時從頂部開始，語言與照片切換保留目前捲動。
  useEffect(() => {
    if (contentKey === undefined) return
    if (ref.current) ref.current.scrollTop = 0
    if (content.current) content.current.scrollTop = 0
    headingRef.current?.focus({ preventScroll: true })
  }, [contentKey])

  return (
    <dialog
      ref={ref} className={className}
      aria-labelledby={heading}
      onCancel={event => { event.preventDefault(); if (!locked) onClose() }}
    >
      <header className="dialog-heading">
        <div className="dialog-heading-copy">
          <h2 ref={headingRef} id={heading} tabIndex={-1}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <Button
          type="button" variant="outline" className="dialog-language"
          aria-label={i18n.language === 'en' ? '切換為繁體中文' : 'Switch to English'}
          onClick={() => void changeAppLanguage(i18n.language === 'en' ? 'zh-TW' : 'en')}
        >
          {i18n.language === 'en' ? '中文' : 'EN'}
        </Button>
        <Button type="button" variant="outline" disabled={locked} aria-label={closeLabel ?? t('catchLogs.close')} onClick={onClose}>{closeLabel ? '←' : '×'}</Button>
      </header>
      <div ref={content} className="dialog-content">{children}</div>
      {footer && <footer className="dialog-footer" hidden={footerHidden}>{footer}</footer>}
    </dialog>
  )
}
