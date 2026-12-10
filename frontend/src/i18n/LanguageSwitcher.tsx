import { useTranslation } from 'react-i18next'
import { Button } from '../components/ui/button.tsx'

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
  return (
    <div className={groupClass} role="group" aria-label={t('common.language')}>
      {languageOptions.map(({ code, label }) => (
        <Button
          key={code}
          type="button"
          aria-label={label}
          aria-pressed={i18n.resolvedLanguage === code}
          variant={props.segmented ? 'ghost' : 'outline'}
          className={props.segmented ? 'cursor-pointer rounded-md px-2.5 text-xs text-muted-foreground hover:text-foreground aria-pressed:bg-primary/18 aria-pressed:text-secondary-foreground' : undefined}
          onClick={() => void changeAppLanguage(code)}
        >
          {props.compact ? code === 'zh-TW' ? '中' : 'EN' : label}
        </Button>
      ))}
    </div>
  )
}
