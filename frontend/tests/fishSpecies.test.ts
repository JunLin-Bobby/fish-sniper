import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fetchFishSpecies, type FishSpecies } from '../src/fish-species/api/fishSpeciesApi.ts'
import { filterFishSpecies, fishSpeciesName } from '../src/fish-species/lib/presentation.ts'

const species: FishSpecies[] = [
  { id: 'bass', name_zh_tw: '大嘴黑鱸', name_en: 'Largemouth bass', alias_zh_tw: null, is_active: true },
  { id: 'snakehead', name_zh_tw: '線鱧', name_en: 'Striped snakehead', alias_zh_tw: '泰國鱧', is_active: true },
  { id: 'inactive', name_zh_tw: '已停用', name_en: 'Inactive', alias_zh_tw: null, is_active: false },
]

// 清單搜尋大小寫不敏感，同時涵蓋中英文和別名，不回傳停用選項。
test('catalog filters Chinese names, English names and aliases without creating entries', () => {
  assert.deepEqual(filterFishSpecies(species, '大嘴'), [species[0]])
  assert.deepEqual(filterFishSpecies(species, ' LARGEMOUTH '), [species[0]])
  assert.deepEqual(filterFishSpecies(species, '泰國鱧'), [species[1]])
  assert.deepEqual(filterFishSpecies(species, 'arbitrary free text'), [])
  assert.equal(filterFishSpecies(species, '').length, 2)
  assert.equal(species.length, 3)
})

// 換語言只更換標籤；空魚種及停用歷史資料仍可安全顯示。
test('localized labels preserve IDs and display unspecified species', () => {
  assert.equal(fishSpeciesName(species[0], 'zh-TW', '未指定魚種'), '大嘴黑鱸')
  assert.equal(fishSpeciesName(species[0], 'en', 'Species not specified'), 'Largemouth bass')
  assert.equal(fishSpeciesName(null, 'zh-TW', '未指定魚種'), '未指定魚種')
  assert.equal(fishSpeciesName(species[2], 'en', ''), 'Inactive')
  assert.equal(species[0].id, 'bass')
})

// 官方目錄使用共用 API client 和 Bearer，不直接連到 Supabase 或送自由搜尋 filter。
test('catalog API uses shared authentication and cancellation', async () => {
  const originalFetch = globalThis.fetch
  const previousWindow = globalThis.window
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    localStorage: { getItem: () => 'test-token' },
  } })
  const controller = new AbortController()
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'http://test/api/v1/fish-species')
    assert.equal(new Headers(options?.headers).get('Authorization'), 'Bearer test-token')
    assert.ok(options?.signal instanceof AbortSignal)
    return Response.json(species.slice(0, 2))
  }
  try { assert.equal((await fetchFishSpecies('http://test', controller.signal)).length, 2) }
  finally {
    globalThis.fetch = originalFetch
    Object.defineProperty(globalThis, 'window', { configurable: true, value: previousWindow })
  }
})
