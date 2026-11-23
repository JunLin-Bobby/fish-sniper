import { useTranslation } from 'react-i18next'

import { changeAppLanguage, type AppLanguage } from './config.ts'

const languageOptions: { code: AppLanguage; label: string }[] = [
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'en', label: 'English' },
]

// 登入頁將兩種語言放在同一外框，選取狀態由 aria-pressed 表達。
export function LanguageSwitcher(props: { compact?: boolean; segmented?: boolean } = {}) {
  const { t, i18n } = useTranslation()
  const groupClass = props.segmented
    ? 'inline-flex rounded-lg border border-(--fs-line) bg-black/20 p-1'
    : 'language-options'
  const buttonClass = props.segmented
    ? 'min-h-11 min-w-11 cursor-pointer rounded-md px-2.5 text-xs font-semibold text-(--fs-muted) hover:text-(--fs-ink) aria-pressed:bg-(--fs-green)/18 aria-pressed:text-(--fs-green-soft) motion-safe:transition-colors'
    : 'fs-button'

  return (
    <div className={groupClass} role="group" aria-label={t('common.language')}>
      {languageOptions.map(({ code, label }) => (
        <button
          key={code}
          type="button"
          aria-label={label}
          aria-pressed={i18n.resolvedLanguage === code}
          className={buttonClass}
          onClick={() => void changeAppLanguage(code)}
        >
          {props.compact ? code === 'zh-TW' ? '中' : 'EN' : label}
        </button>
      ))}
    </div>
  )
}
