import { getJson } from '../../api/http.ts'

export type FishSpecies = {
  id: string
  name_zh_tw: string
  name_en: string
  alias_zh_tw: string | null
  is_active: boolean
  is_unknown: boolean
}

// 從已驗證的後端讀取官方目錄，不在前端維護另一份魚種清單。
export function fetchFishSpecies(apiBaseUrl: string, signal?: AbortSignal): Promise<FishSpecies[]> {
  return getJson({ apiBaseUrl, path: '/api/v1/fish-species', signal })
}
