import { useTranslation } from 'react-i18next'

// 預覽標示能力邊界，不填入虛構私人資料或產生假成功。
export function PlannedWorkspaces({ section }: { section: 'gear' | 'ai' }) {
  const { t } = useTranslation()
  return <section className="planned-workspace">
    <h1>{t(`v22.nav.${section}`)}</h1>
    <p className="planned-notice">{t('v22.preview')}</p>
  </section>
}
