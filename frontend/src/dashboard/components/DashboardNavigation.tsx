import { useTranslation } from 'react-i18next'
import { dashboardSections, type DashboardSection } from '../hooks/useDashboardNavigation.ts'

// 共用線條圖示，文字提供完整的操作名稱。
export function WorkspaceIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    home: 'M3 10 12 3l9 7M5 9v12h5v-7h4v7h5V9',
    map: 'm3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16M15 5v16',
    logs: 'M5 3h14v18H5ZM8 7h8M8 12h8M8 17h5',
    gear: 'M4 9h16v11H4ZM9 9V5h6v4M4 14h16M10 12v4h4v-4',
    ai: 'm12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z',
    sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    account: 'M4 6h16M4 12h16M4 18h16',
    moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10',
    cloud: 'M6 18a4 4 0 0 1 0-8 6 6 0 0 1 12-1 4.5 4.5 0 0 1 0 9Z',
    rain: 'M6 15a4 4 0 0 1 0-8 6 6 0 0 1 11-1 4.5 4.5 0 0 1 1 9M8 18l-1 3M13 18l-1 3M18 18l-1 3',
    snow: 'M6 14a4 4 0 0 1 0-8 6 6 0 0 1 11-1 4.5 4.5 0 0 1 1 9M7 18v4M5 20h4M16 18v4M14 20h4',
    storm: 'M6 15a4 4 0 0 1 0-8 6 6 0 0 1 11-1 4.5 4.5 0 0 1 1 9M13 13l-3 5h4l-3 5',
    unknown: 'M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 4M12 18h.01',
    fish: 'M3 12c5-9 14-9 18 0-4 9-13 9-18 0Zm0 0-2-4v8ZM16 10h.1',
  }
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] ?? paths.fish} /></svg>
}

// 桌面與手機共用目的地和目前頁面狀態。
export function DashboardNavigation({ placement, activeSection }: { placement: 'desktop' | 'mobile'; activeSection: DashboardSection }) {
  const { t } = useTranslation()
  return <nav className={`workspace-nav workspace-nav--${placement}`} aria-label={t('dashboardLayout.navigation')}>
    {dashboardSections.map(section => <a key={section} href={`#${section}`} aria-current={activeSection === section ? 'page' : undefined}><WorkspaceIcon name={section} /><span>{t(`v22.${placement === 'mobile' ? 'short' : 'nav'}.${section}`)}</span></a>)}
  </nav>
}
