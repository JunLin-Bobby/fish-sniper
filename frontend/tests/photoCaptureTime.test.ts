import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { parsePhotoCaptureTime, parsePhotoLocation, readPhotoCaptureTime, readPhotoMetadata } from '../src/catch-logs/lib/photoCaptureTime.ts'
import { hasHeicSignature } from '../src/catch-logs/lib/photoPreview.ts'

// 以原始 EXIF 字串及明確時區計算時間，包含跨日與夏令時間重複時段。
test('capture time preserves explicit offsets and the DST fold instant', () => {
  assert.deepEqual(parsePhotoCaptureTime({ DateTimeOriginal: '2026:10:20 07:30:15', OffsetTimeOriginal: '+08:00' }),
    { status: 'ready', capturedAt: '2026-10-19T23:30:15.000Z' })
  assert.equal(parsePhotoCaptureTime({ DateTimeOriginal: '2026:11:01 01:30:00', OffsetTimeOriginal: '-08:00' }).capturedAt,
    '2026-11-01T09:30:00.000Z')
  assert.equal(parsePhotoCaptureTime({ DateTimeOriginal: '2026:10:20 07:30:15', OffsetTimeOriginal: 'Z' }).capturedAt,
    '2026-10-20T07:30:15.000Z')
})

// 缺少拍攝時間或時區時不猜測，也不使用其他 EXIF 日期或檔案修改時間。
test('missing photo metadata never guesses a capture instant', () => {
  assert.equal(parsePhotoCaptureTime(undefined).status, 'missing')
  assert.equal(parsePhotoCaptureTime({ DateTime: '2026:10:20 07:30:15' }).status, 'missing')
  assert.deepEqual(parsePhotoCaptureTime({ DateTimeOriginal: '2026:10:20 07:30:15' }),
    { status: 'missingTimeZone', capturedAt: null })
})

// 無效日期與 offset 不可由 JavaScript 的自動進位修正成看似有效的拍攝時間。
test('invalid photo dates and offsets are rejected without normalization', () => {
  for (const date of ['0000:01:01 00:00:00', '2026:02:30 07:30:00', '2026:13:01 00:00:00', '2026:10:20 24:00:00', '2026-10-20T07:30:00']) {
    assert.equal(parsePhotoCaptureTime({ DateTimeOriginal: date, OffsetTimeOriginal: '+08:00' }).status, 'unavailable')
  }
  assert.equal(parsePhotoCaptureTime({ DateTimeOriginal: '9999:12:31 23:59:59', OffsetTimeOriginal: '-14:00' }).status, 'unavailable')
  for (const offset of ['8', '+25:00', '+14:30', '+08:99', 8]) {
    assert.equal(parsePhotoCaptureTime({ DateTimeOriginal: '2026:10:20 07:30:15', OffsetTimeOriginal: offset }).status, 'unavailable')
  }
})

// 真正解析 JPEG／HEIC／PNG，原始資料保持不變，沒有副作用或網路呼叫。
test('real photo fixtures expose the first-file capture time without modifying bytes', async () => {
  for (const [name, status, capturedAt] of [
    ['first.jpg', 'ready', '2026-10-19T23:30:15.000Z'],
    ['second.heic', 'ready', '2026-10-21T01:45:30.000Z'],
    ['missing-offset.jpg', 'missingTimeZone', null],
    ['no-time.png', 'missing', null],
    ['dst-fold.jpg', 'ready', '2026-11-01T09:30:00.000Z'],
  ] as const) {
    const bytes = await readFile(new URL(`./fixtures/${name}`, import.meta.url))
    const file = new File([bytes], name, { lastModified: 0 })
    assert.deepEqual(await readPhotoCaptureTime(file), { status, capturedAt }, name)
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), new Uint8Array(bytes))
  }
})

// HEIC 格式偵測採 container signature，空 MIME 或錯誤檔名不會影響預覽 fallback。
test('HEIC signature detection does not trust filename or MIME', async () => {
  const bytes = await readFile(new URL('./fixtures/second.heic', import.meta.url))
  assert.equal(await hasHeicSignature(new File([bytes], 'renamed.jpg', { type: 'image/jpeg' })), true)
  assert.equal(await hasHeicSignature(new File(['not a photo'], 'fake.heic', { type: 'image/heic' })), false)
  assert.equal(await hasHeicSignature(new Blob()), false)
})

// 損壞及空白圖片不使表單流程拋錯，更不把 lastModified 當成拍攝日期。
test('invalid files do not invent capture times', async () => {
  assert.deepEqual(await readPhotoCaptureTime(new File(['broken'], 'bad.heic', { lastModified: Date.now() })),
    { status: 'unavailable', capturedAt: null })
  assert.equal((await readPhotoCaptureTime(new File([], 'empty.jpg'))).status, 'unavailable')
})

test('original JPEG PNG and HEIC expose GPS without a capture time or offset', async () => {
  for (const extension of ['jpg', 'png', 'heic']) {
    const bytes = await readFile(new URL(`./fixtures/gps-no-time.${extension}`, import.meta.url))
    const result = await readPhotoMetadata(new File([bytes], `photo.${extension}`))
    assert.equal(result.status, 'missing')
    assert.equal(result.capturedAt, null)
    assert.deepEqual(result.location, { latitude: -25.05, longitude: -121.5 })
  }
})

test('GPS accepts zero and rejects missing pairs, directions, fractions and invalid minutes', () => {
  const tags = {
    GPSLatitude: { value: [[0, 1], [0, 1], [0, 1]] },
    GPSLatitudeRef: { value: ['N'] },
    GPSLongitude: { value: [[0, 1], [0, 1], [0, 1]] },
    GPSLongitudeRef: { value: ['E'] },
  }
  assert.deepEqual(parsePhotoLocation(tags), { latitude: 0, longitude: 0 })
  assert.equal(parsePhotoLocation({ GPSLatitude: tags.GPSLatitude }), null)
  assert.equal(parsePhotoLocation({ ...tags, GPSLatitudeRef: { value: ['E'] } }), null)
  for (const value of [[[1, 0], [0, 1], [0, 1]], [[90, 1], [0, 1], [1, 1]], [[1, 1], [60, 1], [0, 1]]]) {
    assert.equal(parsePhotoLocation({ ...tags, GPSLatitude: { value } }), null)
  }
})
