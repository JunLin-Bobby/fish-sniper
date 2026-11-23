import type { CatchLocation, MapBounds } from '../../catch-logs/api/catchLogTypes.ts'

export type MapCamera = {
  location: CatchLocation
  widthMeters?: number
  zoom?: number
  accuracy?: number
}

// Web Mercator 在目前緯度的每像素距離，以 CSS 寬度換算橫向目標範圍。
export function cameraZoom(camera: MapCamera, width: number, height: number): number {
  if (camera.zoom !== undefined) return camera.zoom
  const latitude = Math.max(-85.051129, Math.min(85.051129, camera.location.latitude))
  const metersAtZoomZero = 78271.516964 * Math.cos(latitude * Math.PI / 180)
  const accuracyWidth = (camera.accuracy ?? 0) * 2.4 * Math.max(1, width / Math.max(1, height))
  const span = Math.max(camera.widthMeters ?? 5000, accuracyWidth)
  return Math.max(0, Math.min(22, Math.log2(metersAtZoomZero * Math.max(1, width) / span)))
}

// 以球面距離建立裝置定位誤差圈，供底圖顯示估計範圍。
export function accuracyRing(location: CatchLocation, radius: number): [number, number][] {
  const radians = Math.PI / 180
  const latitude = location.latitude * radians
  const longitude = location.longitude * radians
  const angle = Math.min(radius / 6371008.8, Math.PI / 2)
  const ring: [number, number][] = []
  for (let index = 0; index <= 64; index++) {
    const bearing = index * 2 * Math.PI / 64
    const lat = Math.asin(Math.sin(latitude) * Math.cos(angle)
      + Math.cos(latitude) * Math.sin(angle) * Math.cos(bearing))
    const lng = longitude + Math.atan2(
      Math.sin(bearing) * Math.sin(angle) * Math.cos(latitude),
      Math.cos(angle) - Math.sin(latitude) * Math.sin(lat),
    )
    ring.push([lng / radians, lat / radians])
  }
  return ring
}

// 地圖可平移到重複世界，寫入 API 前將經度折回合法範圍。
export function wrapLongitude(longitude: number): number {
  if (longitude >= -180 && longitude < 180) return longitude
  return ((((longitude + 180) % 360) + 360) % 360) - 180
}

// Mapbox 事件用 lng/lat，魚獲 API 採用有名稱的欄位。
export function mapLocation(lng: number, lat: number): CatchLocation {
  return { latitude: Math.max(-90, Math.min(90, lat)), longitude: wrapLongitude(lng) }
}

// 保留跨 180° 的視野，涵蓋整個世界時以合法的全經度表示。
export function normalizeMapBounds(bounds: MapBounds): MapBounds | null {
  const { west, south, east, north } = bounds
  if (![west, south, east, north].every(Number.isFinite) || east <= west) return null
  const minLatitude = Math.max(south, -90)
  const maxLatitude = Math.min(north, 90)
  if (minLatitude >= maxLatitude) return null
  const fullWorld = east - west >= 360
  const wrappedEast = wrapLongitude(east)
  return {
    west: fullWorld ? -180 : wrapLongitude(west),
    east: fullWorld || wrappedEast === -180 ? 180 : wrappedEast,
    south: minLatitude,
    north: maxLatitude,
  }
}
