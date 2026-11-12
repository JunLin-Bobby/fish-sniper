import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { changeAppLanguage } from '../../i18n/config.ts'
import type { DashboardSection } from '../hooks/useDashboardNavigation.ts'
import { DashboardNavigation, WorkspaceIcon } from './DashboardNavigation.tsx'
import '../dashboard.css'

// 帳號選單在桌面與手機各自有可見入口，關閉後保留鍵盤焦點。
function AccountMenu({ label, children }: { label?: string; children: ReactNode }) {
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
  return <details ref={ref} className="workspace-account"><summary aria-label={t('dashboardLayout.account')}><WorkspaceIcon name="account" /></summary><div className="account-popover"><p>{label}</p>{children}</div></details>
}

// 共用殼層保持掛載，工作區與提交提示不受響應式切換影響。
export function TacticalShell(props: { children: ReactNode; actions?: ReactNode; sessionLabel?: string; submissionStatus?: ReactNode; activeSection: DashboardSection; onCreate: () => void; createDisabled: boolean }) {
  const { t, i18n } = useTranslation()
  const brand = <a href="#home" className="workspace-brand"><span>FS</span><strong>FishSniper</strong></a>
  const language = <button className="fs-button language-button" aria-label={i18n.language === 'en' ? '切換為繁體中文' : 'Switch to English'} onClick={() => void changeAppLanguage(i18n.language === 'en' ? 'zh-TW' : 'en')}>{i18n.language === 'en' ? '中文' : 'EN'}</button>
  const create = <button className="fs-button primary create-catch" disabled={props.createDisabled} onClick={props.onCreate}><span aria-hidden="true">＋</span>{t('catchLogs.add')}</button>
  return <div className="workspace-app">
    <a className="workspace-skip" href="#workspace-main" onClick={event => { event.preventDefault(); document.getElementById('workspace-main')?.focus() }}>{t('v22.skip')}</a>
    <aside className="workspace-sidebar"><div className="sidebar-inner">{brand}{create}<DashboardNavigation placement="desktop" activeSection={props.activeSection} /><div className="sidebar-account"><AccountMenu label={props.sessionLabel}>{props.actions}</AccountMenu>{language}</div></div></aside>
    <div className="workspace-content"><header className="workspace-topbar">{brand}<div>{language}{create}<AccountMenu label={props.sessionLabel}>{props.actions}</AccountMenu></div></header>
      <main id="workspace-main" tabIndex={-1}>{props.submissionStatus}{props.children}</main>
    </div>
    <DashboardNavigation placement="mobile" activeSection={props.activeSection} />
  </div>
}
