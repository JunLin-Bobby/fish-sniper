import type { FishSpecies } from '../api/fishSpeciesApi.ts'

// 只依介面語言決定顯示名稱，不改變已選魚種的 ID。
export function fishSpeciesName(species: FishSpecies | null, language: string, unspecified: string): string {
  if (!species) return unspecified
  return language.startsWith('zh') ? species.name_zh_tw : species.name_en
}

// 搜尋兩種主要名稱和一個中文別名；搜尋文字本身永遠不成為提交資料。
export function filterFishSpecies(species: FishSpecies[], query: string): FishSpecies[] {
  const normalized = query.trim().toLowerCase()
  return species.filter((item) => item.is_active && [item.name_zh_tw, item.name_en, item.alias_zh_tw ?? '']
    .some((name) => name.toLowerCase().includes(normalized)))
}
