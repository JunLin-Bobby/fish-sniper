import { Button } from '../../components/ui/button.tsx'
import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DashboardSection } from '../hooks/useDashboardNavigation.ts'
import { DashboardNavigation, WorkspaceIcon } from './DashboardNavigation.tsx'
import '../dashboard.css'

// 帳號選單在桌面與手機各自有可見入口，內含「設定」入口與登出操作，關閉後保留鍵盤焦點。
function AccountMenu({
  label,
  displayName,
  email,
  activeSection,
  variant,
  children,
}: {
  label?: string
  displayName?: string | null
  email?: string
  activeSection: DashboardSection
  variant: 'sidebar' | 'topbar'
  children: ReactNode
}) {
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
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [])

  const trimmedDisplayName = displayName?.trim() || ''
  const visibleName = trimmedDisplayName || email || label || t('dashboardLayout.account')
  const initial = (trimmedDisplayName || email?.trim() || '').charAt(0).toUpperCase()
  const avatar = <span className="account-avatar" aria-hidden="true">{initial || <WorkspaceIcon name="account" />}</span>

  function closeMenu() {
    if (ref.current) ref.current.open = false
  }

  return (
    <details ref={ref} className={`workspace-account workspace-account--${variant}`}>
      <summary aria-label={t('dashboardLayout.account')}>
        {avatar}
        {variant === 'sidebar' && <span className="account-label">{visibleName}</span>}
      </summary>
      <div className="account-popover">
        <div className="account-popover-head">
          {trimmedDisplayName && <strong className="account-popover-name">{trimmedDisplayName}</strong>}
          <p className="account-popover-label">{email || label}</p>
        </div>
        <a
          href="#settings"
          className={`account-menu-link${activeSection === 'settings' ? ' is-current' : ''}`}
          aria-current={activeSection === 'settings' ? 'page' : undefined}
          onClick={closeMenu}
        >
          <WorkspaceIcon name="settings" />
          <span>{t('dashboard.settings')}</span>
        </a>
        {children}
      </div>
    </details>
  )
}

// 共用殼層保持掛載，工作區與提交提示不受響應式切換影響；進入設定頁時桌面側欄切換為專屬設定導覽。
export function TacticalShell(props: {
  children: ReactNode
  actions?: ReactNode
  sessionLabel?: string
  accountDisplayName?: string | null
  accountEmail?: string
  submissionStatus?: ReactNode
  activeSection: DashboardSection
  onCreate: () => void
  createDisabled: boolean
}) {
  const { t } = useTranslation()
  const isSettings = props.activeSection === 'settings'
  const brand = (
    <a href="#home" className="workspace-brand">
      <span className="workspace-brand-logo">
        <img src="/images/logo-crystal-bass.jpg" alt="" />
      </span>
      <strong>FishSniper</strong>
    </a>
  )
  const create = (
    <Button className="create-catch" disabled={props.createDisabled} aria-label={t('catchLogs.add')} onClick={props.onCreate}>
      <span aria-hidden="true">＋</span>
      <span className="create-catch-label">{t('catchLogs.add')}</span>
    </Button>
  )

  return (
    <div className="workspace-app">
      <a className="workspace-skip" href="#workspace-main" onClick={event => { event.preventDefault(); document.getElementById('workspace-main')?.focus() }}>{t('v22.skip')}</a>

      <aside className={`workspace-sidebar${isSettings ? ' workspace-sidebar--settings' : ''}`}>
        <div className={`sidebar-inner${isSettings ? ' sidebar-inner--settings' : ''}`}>
          {isSettings ? (
            <>
              <div className="settings-sidebar-brand">{brand}</div>
              <div className="settings-sidebar-back-wrap">
                <a href="#home" className="settings-back-nav">
                  <WorkspaceIcon name="arrowLeft" />
                  <span>{t('settings.backToDashboard')}</span>
                </a>
              </div>
              <nav className="settings-side-nav" aria-label={t('dashboard.settings')}>
                <span className="settings-nav-heading">{t('settings.navGroup')}</span>
                <a href="#settings" className="settings-side-link" aria-current="page">
                  <WorkspaceIcon name="settings" />
                  <span>{t('settings.preferences')}</span>
                </a>
              </nav>
            </>
          ) : (
            <>
              {brand}
              {create}
              <DashboardNavigation placement="desktop" activeSection={props.activeSection} />
            </>
          )}
          <div className="sidebar-account">
            <AccountMenu
              label={props.sessionLabel}
              displayName={props.accountDisplayName}
              email={props.accountEmail}
              activeSection={props.activeSection}
              variant="sidebar"
            >
              {props.actions}
            </AccountMenu>
          </div>
        </div>
      </aside>

      <div className="workspace-content">
        <header className="workspace-topbar">
          {brand}
          <div className="topbar-actions">
            {create}
            <AccountMenu
              label={props.sessionLabel}
              displayName={props.accountDisplayName}
              email={props.accountEmail}
              activeSection={props.activeSection}
              variant="topbar"
            >
              {props.actions}
            </AccountMenu>
          </div>
        </header>
        <main id="workspace-main" tabIndex={-1}>{props.submissionStatus}{props.children}</main>
      </div>
      <DashboardNavigation placement="mobile" activeSection={props.activeSection} />
    </div>
  )
}
