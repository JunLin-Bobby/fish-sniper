import { heicTo } from 'heic-to/next'

// 只產生最長邊 1024px 的顯示縮圖，不改寫原檔，也不把 EXIF 複製到預覽中。
self.onmessage = async (event: MessageEvent<File>): Promise<void> => {
  let bitmap: ImageBitmap | undefined
  let canvas: OffscreenCanvas | undefined
  try {
    bitmap = await heicTo({ blob: event.data, type: 'bitmap' })
    if (bitmap.width * bitmap.height > 60_000_000) throw new Error('Preview pixel limit exceeded.')
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height))
    canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Preview canvas is unavailable.')
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })
    self.postMessage({ blob })
  } catch { self.postMessage({ error: true }) }
  finally {
    bitmap?.close()
    if (canvas) { canvas.width = 1; canvas.height = 1 }
  }
}
