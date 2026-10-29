import type { FishSpecies } from '../api/fishSpeciesApi.ts'

// 只依介面語言決定顯示名稱，不改變已選魚種的 ID。
export function fishSpeciesName(species: FishSpecies | null, language: string, unspecified: string): string {
  if (!species) return unspecified
  return language.startsWith('zh') ? species.name_zh_tw : species.name_en
}

// 在已載入的目錄搜尋中英文與別名；不確定固定排在最後，不改寫原始目錄順序。
export function filterFishSpecies(species: FishSpecies[], query: string): FishSpecies[] {
  const normalized = query.trim().toLowerCase()
  return species.filter((item) => item.is_active && (item.is_unknown ||
    [item.name_zh_tw, item.name_en, item.alias_zh_tw ?? '']
      .some((name) => name.toLowerCase().includes(normalized))))
    .sort((first, second) => Number(first.is_unknown) - Number(second.is_unknown))
}
