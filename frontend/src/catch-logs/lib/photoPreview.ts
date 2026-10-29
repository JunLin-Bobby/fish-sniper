import { maxPhotoBytes } from './photoSelection.ts'

let conversionQueue: Promise<unknown> = Promise.resolve()

// 讀取 HEIF container 的格式標記，而非僅依賴可能缺漏或被改寫的 MIME／副檔名。
export async function hasHeicSignature(file: Blob): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 64).arrayBuffer())
  const text = new TextDecoder()
  if (bytes.length < 16 || text.decode(bytes.slice(4, 8)) !== 'ftyp') return false
  const brands = [text.decode(bytes.slice(8, 12))]
  for (let offset = 16; offset + 4 <= bytes.length; offset += 4) brands.push(text.decode(bytes.slice(offset, offset + 4)))
  return brands.some((brand) => ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand))
}

// 先測試瀏覽器能否原生顯示；載入、解碼或取消都結束等待並移除事件處理器。
function probeNativeImage(url: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    // 清理 probe 的暫時資源，object URL 則由呼叫端管理。
    function finish(error?: unknown): void {
      clearTimeout(timeout)
      signal.removeEventListener('abort', abort)
      image.onload = image.onerror = null
      image.src = ''
      if (error) reject(error)
      else resolve()
    }
    // 使用者移除照片或離開表單時，立即結束原生預覽測試。
    function abort(): void { finish(signal.reason ?? new DOMException('Aborted', 'AbortError')) }
    const timeout = setTimeout(() => finish(new Error('Native image preview timed out.')), 5_000)
    image.onload = () => finish()
    image.onerror = () => finish(new Error('Native image preview is unavailable.'))
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
    else image.src = url
  })
}

// HEIC 解碼隔離在可終止的 worker；原生預覽失敗時才載入大型解碼套件。
function convertInWorker(file: File, signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/heicPreview.worker.ts', import.meta.url), { type: 'module' })
    // 不論完成、錯誤、超時或取消，都終止 worker 並釋放解碼器記憶體。
    function finish(blob?: Blob, error?: unknown): void {
      clearTimeout(timeout)
      signal.removeEventListener('abort', abort)
      worker.terminate()
      if (blob) resolve(blob)
      else reject(error ?? new Error('HEIC preview failed.'))
    }
    // 取消只影響本機預覽，不影響原檔或魚獲提交狀態。
    function abort(): void { finish(undefined, signal.reason ?? new DOMException('Aborted', 'AbortError')) }
    const timeout = setTimeout(() => finish(undefined, new Error('HEIC preview timed out.')), 30_000)
    worker.onmessage = (event: MessageEvent<{ blob?: Blob }>) => {
      const blob = event.data.blob
      if (blob instanceof Blob && blob.size > 0) finish(blob)
      else finish(undefined, new Error('HEIC preview could not be decoded.'))
    }
    worker.onerror = () => finish(undefined, new Error('HEIC preview worker failed.'))
    worker.onmessageerror = () => finish(undefined, new Error('HEIC preview worker returned an invalid message.'))
    signal.addEventListener('abort', abort, { once: true })
    if (signal.aborted) abort()
    else {
      try { worker.postMessage(file) }
      catch (error) { finish(undefined, error) }
    }
  })
}

// 一次只解碼一張 HEIC，避免兩張高解析手機照片同時消耗大量記憶體。
function queueHeicConversion(file: File, signal: AbortSignal): Promise<Blob> {
  const result = conversionQueue.then(() => convertInWorker(file, signal))
  conversionQueue = result.catch(() => undefined)
  return result
}

// 建立本機預覽 URL；原檔不變、不上傳，成功後由呼叫端負責 revoke URL。
export async function createLocalPhotoPreview(file: File, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted()
  if (file.size <= 0 || file.size > maxPhotoBytes) throw new Error('Invalid photo size.')
  const nativeUrl = URL.createObjectURL(file)
  try {
    await probeNativeImage(nativeUrl, signal)
    return nativeUrl
  } catch (error) {
    URL.revokeObjectURL(nativeUrl)
    signal.throwIfAborted()
    if (!await hasHeicSignature(file)) throw error
    const preview = await queueHeicConversion(file, signal)
    signal.throwIfAborted()
    return URL.createObjectURL(preview)
  }
}
