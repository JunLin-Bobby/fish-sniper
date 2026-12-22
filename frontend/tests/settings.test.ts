import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  DEFAULT_APP_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  readInitialLanguage,
  saveLanguagePreference,
} from '../src/i18n/config.ts'
import { en } from '../src/i18n/locales/en.ts'
import { zhTW } from '../src/i18n/locales/zh-TW.ts'
import {
  dashboardSections,
  mainDashboardSections,
  sectionFromHash,
} from '../src/dashboard/hooks/useDashboardNavigation.ts'

function collectLeafKeys(record: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = []
  for (const [key, value] of Object.entries(record)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...collectLeafKeys(value as Record<string, unknown>, path))
    } else {
      keys.push(path)
    }
  }
  return keys.sort()
}

test('readInitialLanguage defaults strictly to zh-TW when storage is empty, invalid, or blocked', () => {
  const emptyStorage = { getItem: () => null }
  const invalidStorage = { getItem: () => 'ja-JP' }
  const blockedStorage = {
    getItem: () => {
      throw new Error('storage blocked')
    },
  }

  assert.equal(DEFAULT_APP_LANGUAGE, 'zh-TW')
  assert.equal(readInitialLanguage(emptyStorage), 'zh-TW')
  assert.equal(readInitialLanguage(invalidStorage), 'zh-TW')
  assert.equal(readInitialLanguage(blockedStorage), 'zh-TW')
})

test('readInitialLanguage and saveLanguagePreference persist supported languages safely', () => {
  const store = new Map<string, string>()
  const memoryStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
  }

  assert.equal(saveLanguagePreference('en', memoryStorage), true)
  assert.equal(store.get(LANGUAGE_STORAGE_KEY), 'en')
  assert.equal(readInitialLanguage(memoryStorage), 'en')

  assert.equal(saveLanguagePreference('zh-TW', memoryStorage), true)
  assert.equal(readInitialLanguage(memoryStorage), 'zh-TW')

  const failingStorage = {
    setItem: () => {
      throw new Error('QuotaExceededError')
    },
  }
  assert.equal(saveLanguagePreference('en', failingStorage), false)
})

test('dashboard navigation supports #settings without adding a 6th tab to main navigation', () => {
  assert.equal(mainDashboardSections.length, 5)
  assert.equal((mainDashboardSections as readonly string[]).includes('settings'), false)
  assert.equal((dashboardSections as readonly string[]).includes('settings'), true)
  assert.equal(sectionFromHash('#settings'), 'settings')
  assert.equal(sectionFromHash('#home'), 'home')
  assert.equal(sectionFromHash('#unknown'), 'home')
})

test('zh-TW and en locale dictionaries maintain identical translation keys', () => {
  assert.deepEqual(
    collectLeafKeys(en as unknown as Record<string, unknown>),
    collectLeafKeys(zhTW as unknown as Record<string, unknown>),
  )
})
