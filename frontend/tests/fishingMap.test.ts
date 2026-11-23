import assert from 'node:assert/strict'
import test from 'node:test'
import { isCatchMapPage } from '../src/catch-logs/lib/catchMapPage.ts'
import { cameraZoom, mapLocation, normalizeMapBounds } from '../src/fishing-map/lib/viewport.ts'
import { readMapCamera, writeMapCamera } from '../src/fishing-map/lib/mapCameraStorage.ts'

test('initial camera covers the same distance across mobile widths and latitudes', () => {
  for (const latitude of [0, 25, 47.6]) {
    for (const width of [288, 358, 440, 900]) {
      for (const widthMeters of [1000, 5000]) {
        const zoom = cameraZoom({ location: { latitude, longitude: 121 }, widthMeters }, width, 400)
        const actual = 78271.516964 * Math.cos(latitude * Math.PI / 180) / 2 ** zoom * width
        assert.ok(Math.abs(actual - widthMeters) < 0.001)
      }
    }
  }
  const location = { latitude: 25, longitude: 121 }
  assert.ok(cameraZoom({ location, widthMeters: 5000, accuracy: 20000 }, 400, 200)
    < cameraZoom({ location, widthMeters: 5000 }, 400, 200))
})

test('skipped location restores only the current account camera and tolerates blocked storage', () => {
  const data = new Map<string, string>()
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value) },
  } })
  const camera = { location: { latitude: 24, longitude: 121 }, zoom: 13 }
  writeMapCamera('account-a', camera)
  assert.deepEqual(readMapCamera('account-a'), camera)
  assert.equal(readMapCamera('account-b'), null)
  assert.equal(readMapCamera(undefined), null)
  data.set('fishsniper.map-camera.account-a', '{invalid')
  assert.equal(readMapCamera('account-a'), null)
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get() { throw Error('blocked') } })
  assert.equal(readMapCamera('account-a'), null)
  assert.doesNotThrow(() => writeMapCamera('account-a', camera))
  delete globalThis.sessionStorage
})

test('wrapped map clicks produce coordinates accepted by the catch API', () => {
  assert.deepEqual(mapLocation(181, 24), { latitude: 24, longitude: -179 })
  assert.deepEqual(mapLocation(-184, -25), { latitude: -25, longitude: 176 })
})

test('normalizes multiple world copies and an antimeridian-crossing viewport', () => {
  assert.deepEqual(normalizeMapBounds({ west: 170, south: -20, east: 191, north: 50 }),
    { west: 170, east: -169, south: -20, north: 50 })
  assert.deepEqual(normalizeMapBounds({ west: -350, south: -91, east: 365, north: 91 }),
    { west: -180, east: 180, south: -90, north: 90 })
  assert.deepEqual(normalizeMapBounds({ west: 170, south: -20, east: 180, north: 50 }),
    { west: 170, east: 180, south: -20, north: 50 })
  assert.equal(normalizeMapBounds({ west: 30, south: 0, east: 30, north: 10 }), null)
})

test('requires safe pagination and valid map markers before pinning', () => {
  const marker = { id: 'test', caught_at: '2026-11-16T12:00:00Z', species: null,
    location: { latitude: 24, longitude: 121 } }
  const page = { offset: 0, limit: 1, has_more: true, items: [marker] }
  assert.equal(isCatchMapPage(page, 0), true)
  assert.equal(isCatchMapPage(page, 1), false)
  assert.equal(isCatchMapPage({ ...page, items: [] }, 0), false)
  assert.equal(isCatchMapPage({ ...page, limit: 0 }, 0), false)
  assert.equal(isCatchMapPage({ ...page, items: [{ ...marker, location: null }] }, 0), false)
  assert.equal(isCatchMapPage({ ...page, items: [{ ...marker, caught_at: 'unknown' }] }, 0), false)
})
