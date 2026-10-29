import assert from 'node:assert/strict'
import { afterEach, beforeEach, test } from 'node:test'
import { createLocalPhotoPreview } from '../src/catch-logs/lib/photoPreview.ts'

const originalImage = globalThis.Image
const originalWorker = globalThis.Worker
const originalCreate = URL.createObjectURL
const originalRevoke = URL.revokeObjectURL
let nativeSupported = true
let holdWorker = false
let objects = new Map<string, Blob>()
let revoked: string[] = []
let workers: PreviewWorker[] = []
let sequence = 0

// 僅模擬瀏覽器的解碼事件，不載入完整 HEIC library；真實解碼另由瀏覽器整合驗證。
class PreviewImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  // 原生成功／失敗事件保持非同步，讓取消與 cleanup 路徑也接受測試。
  set src(value: string) {
    if (value) queueMicrotask(() => nativeSupported ? this.onload?.() : this.onerror?.())
  }
}

// 可控制完成時機的 worker mock，用來驗證序列化、取消與釋放，不替代 codec 相容性測試。
class PreviewWorker {
  onmessage: ((event: { data: { blob: Blob } }) => void) | null = null
  onerror: (() => void) | null = null
  terminated = false
  // 記錄實際建立的工作，確認原生支援時完全不載入 worker。
  constructor() { workers.push(this) }
  // 收到原始照片後才產生預覽，必要時暫停讓測試主動取消。
  postMessage(): void { if (!holdWorker) queueMicrotask(() => this.complete()) }
  // 完成只回傳預覽 Blob，不回傳替代的上傳 File。
  complete(): void { this.onmessage?.({ data: { blob: new Blob(['preview'], { type: 'image/jpeg' }) } }) }
  // 真正 worker 在任一終局都應被終止。
  terminate(): void { this.terminated = true }
}

// 每筆測試建立隔離的 URL registry 與瀏覽器 API，避免與其他單元測試互相干擾。
beforeEach(() => {
  nativeSupported = true
  holdWorker = false
  objects = new Map()
  revoked = []
  workers = []
  Object.defineProperty(globalThis, 'Image', { configurable: true, value: PreviewImage })
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value: PreviewWorker })
  URL.createObjectURL = (blob) => { const url = `blob:test-${sequence++}`; objects.set(url, blob); return url }
  URL.revokeObjectURL = (url) => { revoked.push(url); objects.delete(url) }
})

// 測試結束一律還原全域 API，包含 assertion 失敗的場合。
afterEach(() => {
  Object.defineProperty(globalThis, 'Image', { configurable: true, value: originalImage })
  Object.defineProperty(globalThis, 'Worker', { configurable: true, value: originalWorker })
  URL.createObjectURL = originalCreate
  URL.revokeObjectURL = originalRevoke
})

// 小型合法 HEIF signature 即可啟動被 mock 的 fallback，無需複製大型解碼器。
function heicFile(): File {
  const bytes = new Uint8Array(24)
  new DataView(bytes.buffer).setUint32(0, 24)
  bytes.set(new TextEncoder().encode('ftypheic'), 4)
  return new File([bytes], 'photo.heic', { type: 'image/heic' })
}

// 等待微任務與 Blob 讀取完成，不以任意 sleep 秒數拖慢測試。
async function waitForWorkers(count: number): Promise<void> {
  for (let index = 0; index < 20 && workers.length < count; index++) await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(workers.length, count)
}

// 原生可顯示時只保留原檔的 URL，不下載 worker，也不修改 File。
test('native photo previews avoid loading HEIC workers', async () => {
  const file = new File(['photo'], 'photo.jpg')
  const url = await createLocalPhotoPreview(file, new AbortController().signal)
  assert.equal(objects.get(url), file)
  assert.equal(workers.length, 0)
  assert.deepEqual(revoked, [])
})

// HEIC fallback 釋放失敗的原生 URL，產生 JPEG 預覽並終止已完成的 worker。
test('HEIC fallback releases native URLs and terminates its worker', async () => {
  nativeSupported = false
  const file = heicFile()
  const url = await createLocalPhotoPreview(file, new AbortController().signal)
  assert.equal(objects.get(url)?.type, 'image/jpeg')
  assert.notEqual(objects.get(url), file)
  assert.equal(revoked.length, 1)
  assert.equal(workers.length, 1)
  assert.equal(workers[0].terminated, true)
})

// 移除正在轉圖的照片立即終止工作；後續另一張仍能執行，不被 rejected queue 卡住。
test('cancelling a HEIC preview frees the worker and unblocks the queue', async () => {
  nativeSupported = false
  holdWorker = true
  const controller = new AbortController()
  const pending = createLocalPhotoPreview(heicFile(), controller.signal)
  const rejected = assert.rejects(pending, { name: 'AbortError' })
  await waitForWorkers(1)
  controller.abort()
  await rejected
  assert.equal(workers[0].terminated, true)
  holdWorker = false
  await createLocalPhotoPreview(heicFile(), new AbortController().signal)
  assert.equal(workers.length, 2)
  assert.equal(workers[1].terminated, true)
})

// 兩張 HEIC 必須逐張處理，不能同時建立兩組高記憶體解碼器。
test('HEIC workers run one at a time', async () => {
  nativeSupported = false
  holdWorker = true
  const first = createLocalPhotoPreview(heicFile(), new AbortController().signal)
  const second = createLocalPhotoPreview(heicFile(), new AbortController().signal)
  await waitForWorkers(1)
  workers[0].complete()
  await first
  await waitForWorkers(2)
  workers[1].complete()
  await second
  assert.ok(workers.every(worker => worker.terminated))
})

// 取消原生解碼或載入壞檔時，不遺留 URL、worker 或偽裝成功的結果。
test('aborted and non-HEIC failures release native URLs without conversion', async () => {
  const controller = new AbortController()
  const native = createLocalPhotoPreview(new File(['photo'], 'photo.jpg'), controller.signal)
  controller.abort()
  await assert.rejects(native, { name: 'AbortError' })
  nativeSupported = false
  await assert.rejects(createLocalPhotoPreview(new File(['bad'], 'bad.jpg'), new AbortController().signal))
  assert.equal(objects.size, 0)
  assert.equal(workers.length, 0)
})
