import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { GoogleSignInButton } from '../components/GoogleSignInButton.tsx'
import { Card } from '../../components/ui/card.tsx'
import { readGoogleOAuthPublicConfig } from '../../config/env.ts'
import { beginGoogleOAuthAuthorizationFlowFromBrowser } from '../lib/googleOAuthPkce.ts'
import { LanguageSwitcher } from '../../i18n/LanguageSwitcher.tsx'

// 顯示登入入口，使用者點擊後開始 Google OAuth 授權流程。
export function SignInPage() {
  const { t } = useTranslation()
  const [failureKey, setFailureKey] = useState<string | null>(null)
  const googleOAuthConfig = useMemo(() => readGoogleOAuthPublicConfig(), [])

  // 確認前端環境設定完整，再將瀏覽器導向 Google 登入與同意畫面。
  const handleContinueWithGoogle = async (): Promise<void> => {
    setFailureKey(null)
    if (!googleOAuthConfig) {
      setFailureKey('auth.notConfigured')
      return
    }

    try {
      await beginGoogleOAuthAuthorizationFlowFromBrowser(googleOAuthConfig)
    } catch {
      setFailureKey('auth.couldNotStart')
    }
  }

  return (
    <main className="relative grid min-h-dvh place-items-center px-4 py-10 text-(--fs-ink)">
      <Card asChild className="w-full max-w-md rounded-2xl bg-card p-6 shadow-(--fs-dialog-shadow) sm:p-8">
        <section>
          <div className="mb-5 flex justify-end"><LanguageSwitcher segmented /></div>
          <div className="mb-6 flex flex-col items-center text-center">
            <span className="mb-4 block size-20 overflow-hidden rounded-[18px] border border-(--fs-green-line) bg-white">
              <img src="/images/logo-crystal-bass.jpg" alt="" className="size-full scale-125 object-cover" />
            </span>
            <h1 className="text-3xl font-extrabold text-(--fs-green-soft)">FishSniper</h1>
            <p className="mt-3 text-sm leading-relaxed text-(--fs-muted)">{t('auth.intro')}</p>
          </div>
          <GoogleSignInButton onSignIn={handleContinueWithGoogle} />

          {failureKey ? (
            <p role="alert" className="mt-4 text-sm text-(--fs-danger)">
              {t(failureKey)}
            </p>
          ) : null}
        </section>
      </Card>
    </main>
  )
}
