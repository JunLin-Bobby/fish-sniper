import assert from 'node:assert/strict'
import { test } from 'node:test'

import { HttpStatusError } from '../src/api/http.ts'
import { rodPowers, type GearSetup } from '../src/gear/api/gearTypes.ts'
import {
  computeRodLengthCm,
  formatGearSetupOption,
  formatGearSetupParts,
  formatLureSpec,
  formatRodSpec,
  gearTopSpeciesName,
  parseGearConflictSetupNames,
  pickPrimaryGearSetup,
} from '../src/gear/lib/gearPresentation.ts'

const sampleSetup: GearSetup = {
  id: 'setup-1',
  user_id: 'user-1',
  name: '溪流微物組',
  rod_id: 'rod-1',
  reel_id: 'reel-1',
  lure_id: 'lure-1',
  is_primary: false,
  created_at: '2026-12-22T08:00:00Z',
  updated_at: '2026-12-22T08:00:00Z',
  rod: {
    id: 'rod-1',
    name: 'EXPRIDE 265UL+',
    brand: 'Shimano',
    rod_type: 'spinning',
    lure_weight_min_g: 2,
    lure_weight_max_g: 10,
    length_feet: 6,
    length_inches: 5,
    length_cm: 196,
    power: 'UL+',
  },
  reel: { id: 'reel-1', name: 'VANFORD C2000S', brand: 'Shimano', spec: '5.1:1' },
  lure: {
    id: 'lure-1',
    name: 'VIB 46S',
    brand: 'HR',
    weight_g: 7,
    length_value: 4.6,
    length_unit: 'cm',
  },
  catch_count: 3,
  top_species: { name_zh_tw: '吉利非鯽', name_en: 'Redbelly Tilapia' },
}

test('computeRodLengthCm rounds feet and inches to integer centimeters cleanly', () => {
  assert.equal(computeRodLengthCm(6, 5), 196)
  assert.equal(computeRodLengthCm(6, 6), 198)
  assert.equal(computeRodLengthCm(7, ''), 213)
  assert.equal(computeRodLengthCm('', ''), null)
  assert.equal(computeRodLengthCm(6, 12), null)
  assert.equal((rodPowers as readonly string[]).includes('XUL+'), false)
  assert.equal((rodPowers as readonly string[]).includes('MH+'), true)
})

test('formatRodSpec and formatLureSpec format structured specs accurately', () => {
  assert.equal(
    formatRodSpec(sampleSetup.rod!, { spinning: '直柄', casting: '槍柄' }),
    `直柄 · 6'5" (196cm) · UL+ · 2–10g`,
  )
  assert.equal(formatLureSpec(sampleSetup.lure!, '路亞'), '4.6 cm · 7g')
  assert.equal(
    formatLureSpec(
      { id: 'l2', name: 'Senko', brand: null, weight_g: 8.5, length_value: 4, length_unit: 'in' },
      '路亞',
    ),
    '4 in · 8.5g',
  )
})

test('gearTopSpeciesName returns localized species name for zh-TW and en', () => {
  assert.equal(gearTopSpeciesName(sampleSetup.top_species, 'zh-TW'), '吉利非鯽')
  assert.equal(gearTopSpeciesName(sampleSetup.top_species, 'en'), 'Redbelly Tilapia')
  assert.equal(gearTopSpeciesName(null, 'zh-TW'), null)
})

test('formatGearSetupParts omits empty lure cleanly', () => {
  assert.equal(
    formatGearSetupParts({ rod_name: 'EXPRIDE', reel_name: 'VANFORD', lure_name: 'VIB 46S' }),
    'EXPRIDE / VANFORD / VIB 46S',
  )
  assert.equal(
    formatGearSetupParts({ rod_name: 'EXPRIDE', reel_name: 'VANFORD', lure_name: null }),
    'EXPRIDE / VANFORD',
  )
})

test('formatGearSetupOption and pickPrimaryGearSetup prefer primary setup', () => {
  assert.equal(formatGearSetupOption(sampleSetup), '溪流微物組（EXPRIDE 265UL+ + VANFORD C2000S）')
  const primarySetup: GearSetup = { ...sampleSetup, id: 'setup-2', name: '主力組', is_primary: true }
  assert.equal(pickPrimaryGearSetup([sampleSetup, primarySetup])?.id, 'setup-2')
  assert.equal(pickPrimaryGearSetup([sampleSetup])?.id, 'setup-1')
  assert.equal(pickPrimaryGearSetup([]), null)
})

test('parseGearConflictSetupNames extracts setup names only from 409 gear_item_in_use', () => {
  const conflict = new HttpStatusError(
    409,
    JSON.stringify({ detail: { code: 'gear_item_in_use', setup_names: ['溪流微物組', '岸拋組'] } }),
  )
  assert.deepEqual(parseGearConflictSetupNames(conflict), ['溪流微物組', '岸拋組'])

  const otherConflict = new HttpStatusError(409, JSON.stringify({ detail: { code: 'other' } }))
  assert.equal(parseGearConflictSetupNames(otherConflict), null)

  const serverError = new HttpStatusError(503, 'unavailable')
  assert.equal(parseGearConflictSetupNames(serverError), null)
})
