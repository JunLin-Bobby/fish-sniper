import { useTranslation } from 'react-i18next'
import { mainDashboardSections, type DashboardSection } from '../hooks/useDashboardNavigation.ts'

// 共用線條圖示，文字提供完整的操作名稱。
export function WorkspaceIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    home: 'M3 10 12 3l9 7M5 9v12h5v-7h4v7h5V9',
    map: 'm3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16M15 5v16',
    logs: 'M5 3h14v18H5ZM8 7h8M8 12h8M8 17h5',
    gear: 'M4 9h16v11H4ZM9 9V5h6v4M4 14h16M10 12v4h4v-4',
    ai: 'm12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z',
    sun: 'M12 3v2M12 19v2M3 12h2M19 12h2M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    account: 'M20 21a8 8 0 0 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
    pin: 'M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10ZM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
    drop: 'M12 3s6 6.7 6 11a6 6 0 1 1-12 0c0-4.3 6-11 6-11Z',
    wind: 'M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h8a2.5 2.5 0 1 1-2.5 2.5',
    gauge: 'M12 14l4-4M4.9 19a9 9 0 1 1 14.2 0',
    lock: 'M6 11h12v9H6ZM9 11V7.5a3 3 0 0 1 6 0V11',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.35-4.35',
    moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10',
    cloud: 'M6 18a4 4 0 0 1 0-8 6 6 0 0 1 12-1 4.5 4.5 0 0 1 0 9Z',
    rain: 'M6 15a4 4 0 0 1 0-8 6 6 0 0 1 11-1 4.5 4.5 0 0 1 1 9M8 18l-1 3M13 18l-1 3M18 18l-1 3',
    snow: 'M6 14a4 4 0 0 1 0-8 6 6 0 0 1 11-1 4.5 4.5 0 0 1 1 9M7 18v4M5 20h4M16 18v4M14 20h4',
    storm: 'M6 15a4 4 0 0 1 0-8 6 6 0 0 1 11-1 4.5 4.5 0 0 1 1 9M13 13l-3 5h4l-3 5',
    unknown: 'M9 8a3 3 0 1 1 5 2c-2 1-2 2-2 4M12 18h.01',
    fish: 'M3 12c5-9 14-9 18 0-4 9-13 9-18 0Zm0 0-2-4v8ZM16 10h.1',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-2.1a1.5 1.5 0 0 0 .3 1.65l.05.05a1.8 1.8 0 1 1-2.55 2.55l-.05-.05a1.5 1.5 0 0 0-1.65-.3 1.5 1.5 0 0 0-.9 1.37V18.3a1.8 1.8 0 1 1-3.6 0v-.08a1.5 1.5 0 0 0-.98-1.37 1.5 1.5 0 0 0-1.65.3l-.05.05a1.8 1.8 0 1 1-2.55-2.55l.05-.05a1.5 1.5 0 0 0 .3-1.65 1.5 1.5 0 0 0-1.37-.9H5.7a1.8 1.8 0 1 1 0-3.6h.08a1.5 1.5 0 0 0 1.37-.98 1.5 1.5 0 0 0-.3-1.65l-.05-.05a1.8 1.8 0 1 1 2.55-2.55l.05.05a1.5 1.5 0 0 0 1.65.3h.07a1.5 1.5 0 0 0 .83-1.37V5.7a1.8 1.8 0 1 1 3.6 0v.08a1.5 1.5 0 0 0 .9 1.37 1.5 1.5 0 0 0 1.65-.3l.05-.05a1.8 1.8 0 1 1 2.55 2.55l-.05.05a1.5 1.5 0 0 0-.3 1.65v.07a1.5 1.5 0 0 0 1.37.83h.08a1.8 1.8 0 1 1 0 3.6h-.08a1.5 1.5 0 0 0-1.37.9Z',
    arrowLeft: 'M19 12H5m5-5-5 5 5 5',
  }
  return <svg className="workspace-icon" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] ?? paths.fish} /></svg>
}

// 桌面與手機共用目的地和目前頁面狀態。
export function DashboardNavigation({ placement, activeSection }: { placement: 'desktop' | 'mobile'; activeSection: DashboardSection }) {
  const { t } = useTranslation()
  return <nav className={`workspace-nav workspace-nav--${placement}`} aria-label={t('dashboardLayout.navigation')}>
    {mainDashboardSections.map(section => <a key={section} href={`#${section}`} aria-current={activeSection === section ? 'page' : undefined}><WorkspaceIcon name={section} /><span>{t(`v22.${placement === 'mobile' ? 'short' : 'nav'}.${section}`)}</span></a>)}
  </nav>
}
