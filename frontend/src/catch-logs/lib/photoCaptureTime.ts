import { maxPhotoBytes } from './photoSelection.ts'

export type PhotoCaptureTime = {
  status: 'ready' | 'missing' | 'missingTimeZone' | 'unavailable'
  capturedAt: string | null
}

// 只接受原始拍攝時間及明確時區，不將檔案修改時間或裝置時區當作照片時區。
export function parsePhotoCaptureTime(tags: Record<string, unknown> | undefined): PhotoCaptureTime {
  if (!tags?.DateTimeOriginal) return { status: 'missing', capturedAt: null }
  const raw = tags.DateTimeOriginal
  if (typeof raw !== 'string' || !/^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)) {
    return { status: 'unavailable', capturedAt: null }
  }
  const local = `${raw.slice(0, 10).replaceAll(':', '-')}T${raw.slice(11)}`
  const date = new Date(`${local}Z`)
  if (!Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1 || date.toISOString().slice(0, 19) !== local) {
    return { status: 'unavailable', capturedAt: null }
  }
  const offset = tags.OffsetTimeOriginal
  if (offset === undefined || offset === null || offset === '') return { status: 'missingTimeZone', capturedAt: null }
  if (typeof offset !== 'string' || !/^(Z|[+-](0\d|1[0-4]):[0-5]\d)$/.test(offset) ||
    (/^[+-]14:/.test(offset) && !offset.endsWith(':00'))) return { status: 'unavailable', capturedAt: null }
  const instant = new Date(local + offset)
  if (!Number.isFinite(instant.getTime()) || instant.getUTCFullYear() < 1 || instant.getUTCFullYear() > 9999) {
    return { status: 'unavailable', capturedAt: null }
  }
  return { status: 'ready', capturedAt: instant.toISOString() }
}

// 按需載入 EXIF reader，只讀拍攝日期與時區；不擷取 GPS，也不修改原始 File。
export async function readPhotoCaptureTime(file: File): Promise<PhotoCaptureTime> {
  if (file.size <= 0 || file.size > maxPhotoBytes) return { status: 'unavailable', capturedAt: null }
  try {
    const { default: reader } = await import('exifreader')
    // 瀏覽器分段讀 Blob；Node 測試沒有 FileReader，改用有界的 byte array。
    const input = typeof FileReader === 'undefined' ? new Uint8Array(await file.arrayBuffer()) : file
    const tags = await reader.load(input, {
      expanded: true, includeOffsets: true, length: 'auto',
      includeTags: { exif: ['DateTimeOriginal', 'OffsetTimeOriginal'] },
    })
    return parsePhotoCaptureTime({
      DateTimeOriginal: tags.exif?.DateTimeOriginal?.value?.[0],
      OffsetTimeOriginal: tags.exif?.OffsetTimeOriginal?.value?.[0],
    })
  } catch { return { status: 'unavailable', capturedAt: null } }
}
