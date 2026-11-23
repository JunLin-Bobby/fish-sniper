import type { MapCamera } from './viewport.ts'

// 視野只在當次分頁保存，帳號由登入後的使用者資料決定。
export function readMapCamera(owner: string | undefined): MapCamera | null {
  if (!owner) return null
  try {
    const value = JSON.parse(sessionStorage.getItem(`fishsniper.map-camera.${owner}`) ?? 'null')
    if (!value || typeof value.zoom !== 'number' || !Number.isFinite(value.zoom)
      || value.zoom < 0 || value.zoom > 22 || !value.location
      || typeof value.location.latitude !== 'number' || !Number.isFinite(value.location.latitude) || Math.abs(value.location.latitude) > 90
      || typeof value.location.longitude !== 'number' || !Number.isFinite(value.location.longitude) || Math.abs(value.location.longitude) > 180) return null
    return { location: value.location, zoom: value.zoom }
  } catch { return null }
}

// 儲存失敗時仍可在目前工作區操作地圖。
export function writeMapCamera(owner: string | undefined, camera: MapCamera) {
  if (!owner) return
  try { sessionStorage.setItem(`fishsniper.map-camera.${owner}`, JSON.stringify(camera)) }
  catch { /* 瀏覽器停用儲存時保留地圖互動。 */ }
}
