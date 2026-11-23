import { maxPhotoBytes } from './photoSelection.ts'
import type { CatchLocation } from '../api/catchLogTypes.ts'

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

export type PhotoCaptureMetadata = PhotoCaptureTime & { location: CatchLocation | null }

// GPS 依 EXIF 的分數、度分秒及方向驗證，時間與時區缺漏不影響位置。
export function parsePhotoLocation(exif: Partial<Record<
  'GPSLatitude' | 'GPSLatitudeRef' | 'GPSLongitude' | 'GPSLongitudeRef', { value: unknown }
>> | undefined): CatchLocation | null {
  // 只接受三個合法的度分秒分數，轉換前先驗證分母與方向。
  function coordinate(raw: unknown, reference: unknown, maximum: number, positive: string, negative: string) {
    if (!Array.isArray(raw) || raw.length !== 3 || !Array.isArray(reference)) return null
    const direction = reference[0]
    if (direction !== positive && direction !== negative) return null
    const values = raw.map(part => Array.isArray(part) && part.length === 2
      && typeof part[0] === 'number' && typeof part[1] === 'number' && part[1] !== 0
      ? part[0] / part[1] : NaN)
    const [degrees, minutes, seconds] = values
    if (!values.every(Number.isFinite) || degrees < 0 || minutes < 0 || minutes >= 60
      || seconds < 0 || seconds >= 60) return null
    const value = degrees + minutes / 60 + seconds / 3600
    return value <= maximum ? value * (direction === negative ? -1 : 1) : null
  }
  const latitude = coordinate(exif?.GPSLatitude?.value, exif?.GPSLatitudeRef?.value, 90, 'N', 'S')
  const longitude = coordinate(exif?.GPSLongitude?.value, exif?.GPSLongitudeRef?.value, 180, 'E', 'W')
  return latitude === null || longitude === null ? null : { latitude, longitude }
}

// 一次讀取原檔的時間及 GPS，保留原始 File 供正式提交使用。
export async function readPhotoMetadata(file: File): Promise<PhotoCaptureMetadata> {
  if (file.size <= 0 || file.size > maxPhotoBytes) return { status: 'unavailable', capturedAt: null, location: null }
  try {
    const { default: reader } = await import('exifreader')
    // 瀏覽器分段讀 Blob；Node 測試沒有 FileReader，改用有界的 byte array。
    const input = typeof FileReader === 'undefined' ? new Uint8Array(await file.arrayBuffer()) : file
    const tags = await reader.load(input, {
      expanded: true, includeOffsets: true, length: 'auto',
      includeTags: { exif: ['DateTimeOriginal', 'OffsetTimeOriginal', 'GPSLatitude', 'GPSLatitudeRef', 'GPSLongitude', 'GPSLongitudeRef'] },
    })
    const time = parsePhotoCaptureTime({
      DateTimeOriginal: tags.exif?.DateTimeOriginal?.value?.[0],
      OffsetTimeOriginal: tags.exif?.OffsetTimeOriginal?.value?.[0],
    })
    return { ...time, location: parsePhotoLocation(tags.exif) }
  } catch { return { status: 'unavailable', capturedAt: null, location: null } }
}

// 保留既有時間讀取介面，使用者可獨立判斷拍攝時間。
export async function readPhotoCaptureTime(file: File): Promise<PhotoCaptureTime> {
  const { status, capturedAt } = await readPhotoMetadata(file)
  return { status, capturedAt }
}
