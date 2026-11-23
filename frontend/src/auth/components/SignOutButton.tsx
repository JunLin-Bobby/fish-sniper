import { useTranslation } from 'react-i18next'

// 登出操作按鈕，點擊後交由登入狀態 hook 清除 FishSniper token。
export function SignOutButton(props: { onSignOut: () => void }) {
  const { t } = useTranslation()
  return (
    <button
      type="button"
      className="fs-button"
      onClick={props.onSignOut}
    >
      {t('common.signOut')}
    </button>
  )
}
