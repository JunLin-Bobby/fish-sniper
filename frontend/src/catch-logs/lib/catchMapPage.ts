import type { FishSpecies } from '../../fish-species/api/fishSpeciesApi.ts'
import type { CatchMapMarker, CatchMapPage } from '../api/catchLogTypes.ts'

// 縮小未知 JSON 的型別，讓資料元件只接收可用的魚獲標記。
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// 舊魚獲可能沒有魚種，其他標記沿用 API 的魚種資料。
function isSpecies(value: unknown): value is FishSpecies | null {
  return value === null || (isObject(value)
    && typeof value.id === 'string' && typeof value.name_en === 'string'
    && typeof value.name_zh_tw === 'string' && typeof value.is_active === 'boolean'
    && typeof value.is_unknown === 'boolean'
    && (value.alias_zh_tw === null || typeof value.alias_zh_tw === 'string'))
}

// 拒絕無法放置圖釘或顯示摘要的資料。
function isMarker(value: unknown): value is CatchMapMarker {
  if (!isObject(value) || !isObject(value.location)) return false
  const { latitude, longitude } = value.location
  return typeof value.id === 'string' && value.id.length > 0
    && typeof value.caught_at === 'string' && Number.isFinite(Date.parse(value.caught_at))
    && typeof latitude === 'number' && Math.abs(latitude) <= 90
    && typeof longitude === 'number' && Math.abs(longitude) <= 180
    && isSpecies(value.species)
}

// 驗證回傳頁屬於這次請求，避免錯誤的 has_more 造成重複抓取。
export function isCatchMapPage(value: unknown, offset: number): value is CatchMapPage {
  return isObject(value) && value.offset === offset && typeof value.limit === 'number'
    && Number.isInteger(value.limit) && value.limit >= 1 && value.limit <= 100
    && typeof value.has_more === 'boolean' && Array.isArray(value.items)
    && value.items.length <= value.limit && (!value.has_more || value.items.length === value.limit)
    && value.items.every(isMarker)
}
