import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import type { TranslationSchema } from './locales/zh-TW.ts'

export type AppLanguage = 'en' | 'zh-TW'

export const DEFAULT_APP_LANGUAGE: AppLanguage = 'zh-TW'
export const LANGUAGE_STORAGE_KEY = 'fishsniper.language'

// 讀取使用者已保存的語言偏好；未設定、值無效或儲存空間不可用時一律預設繁體中文。
export function readInitialLanguage(storage?: Pick<Storage, 'getItem'>): AppLanguage {
  try {
    const targetStorage = storage ?? window.localStorage
    const storedLanguage = targetStorage.getItem(LANGUAGE_STORAGE_KEY)
    if (storedLanguage === 'en' || storedLanguage === 'zh-TW') {
      return storedLanguage
    }
  } catch {
    // 瀏覽器封鎖 localStorage 時回退預設繁體中文。
  }

  return DEFAULT_APP_LANGUAGE
}

// 寫入語言偏好並同步更新 HTML lang；若瀏覽器阻擋儲存則回傳 false。
export function saveLanguagePreference(
  language: AppLanguage,
  storage?: Pick<Storage, 'setItem'>,
): boolean {
  try {
    const targetStorage = storage ?? window.localStorage
    targetStorage.setItem(LANGUAGE_STORAGE_KEY, language)
  } catch {
    return false
  }

  if (typeof document !== 'undefined') {
    document.documentElement.lang = language
  }
  return true
}

// 動態載入單一目標語系字典，避免初始頁面同時下載中英文兩份翻譯檔。
async function loadLocaleBundle(language: AppLanguage): Promise<TranslationSchema> {
  if (language === 'en') {
    const module = await import('./locales/en.ts')
    return module.en
  }
  const module = await import('./locales/zh-TW.ts')
  return module.zhTW
}

// 啟動時只載入目前語系 chunk 並完成 i18next 初始化，避免掛載初期鍵名閃爍。
export async function initAppI18n(): Promise<AppLanguage> {
  const initialLanguage = readInitialLanguage()
  if (typeof document !== 'undefined') {
    document.documentElement.lang = initialLanguage
  }
  const translation = await loadLocaleBundle(initialLanguage)

  await i18n.use(initReactI18next).init({
    resources: {
      [initialLanguage]: { translation },
    },
    lng: initialLanguage,
    fallbackLng: initialLanguage,
    supportedLngs: ['zh-TW', 'en'],
    interpolation: { escapeValue: false },
  })

  return initialLanguage
}

export default i18n
