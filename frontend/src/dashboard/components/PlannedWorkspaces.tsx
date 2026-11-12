import { useTranslation } from 'react-i18next'
import { WorkspaceIcon } from './DashboardNavigation.tsx'

// 預覽標示能力邊界，不填入虛構私人資料或產生假成功。
export function PlannedWorkspaces({ section }: { section: string }) {
  const { t } = useTranslation()
  return <section className="planned-workspace page-enter"><h1>{t(`v22.nav.${section}`)}</h1><p className="planned-notice">{t('v22.preview')} · {t('v22.previewHint')}</p>
    {section === 'map' ? <div className="planned-columns"><div className="map-preview"><div className="map-river" /><span>{t('v22.mapCaption')}</span><div className="map-tools">{['zoomIn', 'zoomOut', 'reset'].map((key, i) => <button className="fs-button" disabled key={key} aria-label={t(`v22.${key}`)}>{['＋', '−', '↺'][i]}</button>)}</div></div><aside className="fs-panel"><h2>{t('v22.selected')}</h2><p>{t('v22.preview')}</p></aside></div>
      : section === 'gear' ? <div className="gear-grid"><article className="fs-panel gear-preview"><WorkspaceIcon name="gear" /><h2>{t('v22.nav.gear')}</h2><dl>{['rod', 'reel', 'line', 'lure'].map(key => <div key={key}><dt>{t(`v22.${key}`)}</dt><dd>—</dd></div>)}</dl><button className="fs-button" disabled>{t('catchLogs.edit')}</button></article><button className="fs-button gear-add" disabled>＋ {t('v22.newGear')}</button></div>
        : <div className="planned-columns"><section className="fs-panel ai-conversation"><h2>{t('v22.chat')}</h2><div className="ai-empty"><WorkspaceIcon name="ai" /><p>{t('v22.basisText')}</p></div><textarea disabled aria-label={t('v22.prompt')} placeholder={t('v22.prompt')} /><button className="fs-button primary" disabled>{t('v22.send')}</button></section><aside className="fs-panel"><h2>{t('v22.context')}</h2>{['home', 'logs', 'map', 'gear'].map(key => <label className="context-option" key={key}><input type="checkbox" disabled />{t(`v22.nav.${key}`)}</label>)}</aside></div>}
  </section>
}
