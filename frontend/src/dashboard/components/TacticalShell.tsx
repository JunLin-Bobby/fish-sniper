import { Button } from '../../components/ui/button.tsx'
import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { changeAppLanguage } from '../../i18n/config.ts'
import type { DashboardSection } from '../hooks/useDashboardNavigation.ts'
import { DashboardNavigation, WorkspaceIcon } from './DashboardNavigation.tsx'
import '../dashboard.css'

// 帳號選單在桌面與手機各自有可見入口，關閉後保留鍵盤焦點。
function AccountMenu({ label, email, variant, children }: { label?: string; email?: string; variant: 'sidebar' | 'topbar'; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  const { t } = useTranslation()
  useEffect(() => {
    // 外部操作與 Escape 都能結束帳號選單。
    function close(event: Event) {
      const menu = ref.current
      if (!menu?.open) return
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.contains(event.target as Node)) {
        menu.open = false
        menu.querySelector('summary')?.focus({ preventScroll: true })
      }
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [])
  const initial = email?.trim().charAt(0).toUpperCase()
  const avatar = <span className="account-avatar" aria-hidden="true">{initial || <WorkspaceIcon name="account" />}</span>
  return (
    <details ref={ref} className={`workspace-account workspace-account--${variant}`}>
      <summary aria-label={t('dashboardLayout.account')}>
        {avatar}
        {variant === 'sidebar' && <span className="account-label">{email || label || t('dashboardLayout.account')}</span>}
      </summary>
      <div className="account-popover">
        <p className="account-popover-label">{label}</p>
        {children}
      </div>
    </details>
  )
}

// 共用殼層保持掛載，工作區與提交提示不受響應式切換影響。
export function TacticalShell(props: { children: ReactNode; actions?: ReactNode; sessionLabel?: string; accountEmail?: string; submissionStatus?: ReactNode; activeSection: DashboardSection; onCreate: () => void; createDisabled: boolean }) {
  const { t, i18n } = useTranslation()
  const brand = (
    <a href="#home" className="workspace-brand">
      <span className="workspace-brand-logo">
        <img src="/images/logo-crystal-bass.jpg" alt="" />
      </span>
      <strong>FishSniper</strong>
    </a>
  )
  const language = (
    <Button variant="outline" className="language-button" aria-label={i18n.language === 'en' ? '切換為繁體中文' : 'Switch to English'} onClick={() => void changeAppLanguage(i18n.language === 'en' ? 'zh-TW' : 'en')}>
      {i18n.language === 'en' ? '中文' : 'EN'}
    </Button>
  )
  const create = (
    <Button className="create-catch" disabled={props.createDisabled} aria-label={t('catchLogs.add')} onClick={props.onCreate}>
      <span aria-hidden="true">＋</span>
      <span className="create-catch-label">{t('catchLogs.add')}</span>
    </Button>
  )
  return <div className="workspace-app">
    <a className="workspace-skip" href="#workspace-main" onClick={event => { event.preventDefault(); document.getElementById('workspace-main')?.focus() }}>{t('v22.skip')}</a>
    <aside className="workspace-sidebar">
      <div className="sidebar-inner">
        {brand}
        {create}
        <DashboardNavigation placement="desktop" activeSection={props.activeSection} />
        <div className="sidebar-account">
          <AccountMenu label={props.sessionLabel} email={props.accountEmail} variant="sidebar">{props.actions}</AccountMenu>
          {language}
        </div>
      </div>
    </aside>
    <div className="workspace-content">
      <header className="workspace-topbar">
        {brand}
        <div className="topbar-actions">
          {language}
          {create}
          <AccountMenu label={props.sessionLabel} email={props.accountEmail} variant="topbar">{props.actions}</AccountMenu>
        </div>
      </header>
      <main id="workspace-main" tabIndex={-1}>{props.submissionStatus}{props.children}</main>
    </div>
    <DashboardNavigation placement="mobile" activeSection={props.activeSection} />
  </div>
}
