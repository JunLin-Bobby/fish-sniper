import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { HttpStatusError } from '../../api/http.ts'
import { Button } from '../../components/ui/button.tsx'
import { Card } from '../../components/ui/card.tsx'
import { WorkspaceIcon } from '../../dashboard/components/DashboardNavigation.tsx'
import { WorkspaceDialog } from '../../dashboard/components/WorkspaceDialog.tsx'
import { saveLanguagePreference, type AppLanguage } from '../../i18n/config.ts'
import { updateCurrentUserDisplayName } from '../../users/api/userApi.ts'
import type { CurrentUser } from '../../users/api/userTypes.ts'
import '../settings.css'

const LANGUAGE_OPTIONS: ReadonlyArray<{ id: AppLanguage; label: string; code: string }> = [
  { id: 'zh-TW', label: '繁體中文', code: 'zh-TW' },
  { id: 'en', label: 'English', code: 'en' },
]

function languageDisplayLabel(lang: AppLanguage): string {
  const match = LANGUAGE_OPTIONS.find(option => option.id === lang) ?? LANGUAGE_OPTIONS[0]
  return `${match.label} (${match.code})`
}

// 集中式個人偏好設定工作區：包含個人資訊（唯讀 Email、可編輯使用者名稱）與介面語言確認重整。
export function SettingsWorkspace(props: {
  apiBaseUrl: string
  user: CurrentUser | null
  userLoading: boolean
  hasUnresolvedSubmission: boolean
  onUserUpdated: (user: CurrentUser) => void
  onUnauthorized: () => void
}) {
  const { t, i18n } = useTranslation()
  const activeLanguage: AppLanguage = i18n.language === 'en' ? 'en' : 'zh-TW'

  const [usernameDraft, setUsernameDraft] = useState(props.user?.display_name ?? '')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileFeedback, setProfileFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const [languageDraft, setLanguageDraft] = useState<AppLanguage>(activeLanguage)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [storageError, setStorageError] = useState(false)

  // 當使用者資料初次載入或從外部更新時同步表單草稿。
  useEffect(() => {
    setUsernameDraft(props.user?.display_name ?? '')
  }, [props.user?.id, props.user?.display_name])

  const trimmedUsername = usernameDraft.trim()
  const currentSavedUsername = (props.user?.display_name ?? '').trim()
  const isProfileDirty =
    Boolean(props.user) &&
    !props.userLoading &&
    trimmedUsername.length > 0 &&
    trimmedUsername !== currentSavedUsername
  const isLanguageDirty = languageDraft !== activeLanguage

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (!isProfileDirty || profileSaving) return

    setProfileSaving(true)
    setProfileFeedback(null)
    try {
      const updatedUser = await updateCurrentUserDisplayName(props.apiBaseUrl, trimmedUsername)
      props.onUserUpdated(updatedUser)
      setUsernameDraft(updatedUser.display_name ?? trimmedUsername)
      setProfileFeedback({ kind: 'ok', text: t('settings.profileSaved') })
    } catch (error) {
      if (error instanceof HttpStatusError && error.status === 401) {
        props.onUnauthorized()
        return
      }
      setProfileFeedback({ kind: 'error', text: t('settings.profileSaveFailed') })
    } finally {
      setProfileSaving(false)
    }
  }

  function handleOpenLanguageConfirm(): void {
    if (!isLanguageDirty) return
    setStorageError(false)
    setConfirmOpen(true)
  }

  function handleConfirmLanguageReload(): void {
    if (!isLanguageDirty || props.hasUnresolvedSubmission) return
    const saved = saveLanguagePreference(languageDraft)
    if (!saved) {
      setStorageError(true)
      return
    }
    window.location.reload()
  }

  return (
    <section className="settings-page" aria-labelledby="settings-heading">
      <div className="settings-mobile-nav">
        <a href="#home" className="settings-back-nav">
          <WorkspaceIcon name="arrowLeft" />
          <span>{t('settings.backToDashboard')}</span>
        </a>
        <span className="settings-mobile-pill">{t('settings.preferences')}</span>
      </div>

      <header className="settings-page-head">
        <h1 id="settings-heading">{t('settings.preferences')}</h1>
      </header>

      <section className="settings-section" aria-labelledby="settings-profile-heading">
        <h2 id="settings-profile-heading" className="settings-section-title">
          {t('settings.profileTitle')}
        </h2>
        <Card asChild className="panel-card settings-group-card">
          <form onSubmit={event => void handleSaveProfile(event)} noValidate>
            <div className="settings-form-row">
              <label className="settings-row-label" htmlFor="settings-email-input">
                {t('settings.email')}
              </label>
              <div className="settings-row-control">
                <div className="settings-readonly-wrap">
                  <input
                    id="settings-email-input"
                    type="email"
                    value={props.user?.email ?? ''}
                    readOnly
                    disabled
                  />
                  <span className="settings-lock-icon" aria-hidden="true">
                    <WorkspaceIcon name="lock" />
                  </span>
                </div>
              </div>
            </div>

            <div className="settings-form-row">
              <label className="settings-row-label" htmlFor="settings-username-input">
                {t('settings.username')}
              </label>
              <div className="settings-row-control">
                <input
                  id="settings-username-input"
                  name="display_name"
                  type="text"
                  maxLength={40}
                  value={usernameDraft}
                  placeholder={t('settings.usernamePlaceholder')}
                  autoComplete="username"
                  disabled={!props.user || props.userLoading || profileSaving}
                  onChange={event => {
                    setUsernameDraft(event.target.value)
                    if (profileFeedback) setProfileFeedback(null)
                  }}
                />
              </div>
            </div>

            <div className="settings-card-footer">
              <div className="settings-footer-status" role="status" aria-live="polite">
                {profileFeedback && (
                  <span className={`settings-feedback settings-feedback--${profileFeedback.kind}`}>
                    {profileFeedback.text}
                  </span>
                )}
              </div>
              <Button
                type="submit"
                className="settings-save-btn"
                disabled={!isProfileDirty || profileSaving}
              >
                {profileSaving ? t('settings.saving') : t('settings.save')}
              </Button>
            </div>
          </form>
        </Card>
      </section>

      <section className="settings-section" aria-labelledby="settings-language-heading">
        <h2 id="settings-language-heading" className="settings-section-title">
          {t('settings.languageTitle')}
        </h2>
        <Card className="panel-card settings-group-card">
          <div className="settings-form-row">
            <label className="settings-row-label" htmlFor="settings-lang-select">
              {t('settings.interfaceLanguage')}
            </label>
            <div className="settings-row-control">
              <select
                id="settings-lang-select"
                className="settings-select"
                value={languageDraft}
                onChange={event => {
                  const value: AppLanguage = event.target.value === 'en' ? 'en' : 'zh-TW'
                  setLanguageDraft(value)
                }}
              >
                {LANGUAGE_OPTIONS.map(option => (
                  <option key={option.id} value={option.id}>
                    {option.label} ({option.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="settings-card-footer">
            <div className="settings-footer-status" />
            <Button
              type="button"
              className="settings-save-btn"
              disabled={!isLanguageDirty}
              onClick={handleOpenLanguageConfirm}
            >
              {t('settings.save')}
            </Button>
          </div>
        </Card>
      </section>

      {confirmOpen && (
        <WorkspaceDialog
          title={t('settings.confirmTitle')}
          onClose={() => setConfirmOpen(false)}
          footer={(
            <>
              <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>
                {t('settings.cancel')}
              </Button>
              <Button
                type="button"
                disabled={props.hasUnresolvedSubmission}
                onClick={handleConfirmLanguageReload}
              >
                {t('settings.confirmReload')}
              </Button>
            </>
          )}
        >
          <div className="settings-confirm-body">
            <div className="settings-confirm-diff">
              <span className="settings-diff-pill">{languageDisplayLabel(activeLanguage)}</span>
              <span className="settings-confirm-arrow" aria-hidden="true">→</span>
              <span className="settings-diff-pill settings-diff-pill--target">
                {languageDisplayLabel(languageDraft)}
              </span>
            </div>
            <p className="settings-confirm-text">{t('settings.confirmText')}</p>
            {props.hasUnresolvedSubmission && (
              <p className="settings-confirm-alert" role="alert">
                {t('settings.unresolvedSubmission')}
              </p>
            )}
            {storageError && (
              <p className="settings-confirm-alert" role="alert">
                {t('settings.storageError')}
              </p>
            )}
          </div>
        </WorkspaceDialog>
      )}
    </section>
  )
}
