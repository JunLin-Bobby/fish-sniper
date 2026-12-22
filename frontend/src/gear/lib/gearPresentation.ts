import { HttpStatusError } from '../../api/http.ts'
import type {
  GearLureRef,
  GearRodRef,
  GearSetup,
  GearSetupSummary,
  GearTopSpecies,
} from '../api/gearTypes.ts'

// 依呎與寸即時計算四捨五入整數公分；輸入無效或留空時回傳 null。
export function computeRodLengthCm(
  feetInput: number | string | null | undefined,
  inchesInput: number | string | null | undefined,
): number | null {
  if (feetInput === '' || feetInput === null || feetInput === undefined) return null
  const feet = Number(feetInput)
  const inches =
    inchesInput === '' || inchesInput === null || inchesInput === undefined ? 0 : Number(inchesInput)
  if (!Number.isInteger(feet) || feet < 1 || feet > 30) return null
  if (!Number.isInteger(inches) || inches < 0 || inches > 11) return null
  return Math.round((feet * 12 + inches) * 2.54)
}

// 組合釣竿卡片頂部的單行精簡規格摘要。
export function formatRodSpec(
  rod: GearRodRef,
  labels: { spinning: string; casting: string },
): string {
  const parts: string[] = [rod.rod_type === 'casting' ? labels.casting : labels.spinning]
  if (rod.length_feet != null) {
    const inc = rod.length_inches ?? 0
    const cm = rod.length_cm ?? computeRodLengthCm(rod.length_feet, inc)
    parts.push(`${rod.length_feet}'${inc}"${cm != null ? ` (${cm}cm)` : ''}`)
  }
  if (rod.power) parts.push(rod.power)
  if (rod.lure_weight_min_g != null && rod.lure_weight_max_g != null) {
    parts.push(`${rod.lure_weight_min_g}–${rod.lure_weight_max_g}g`)
  } else if (rod.lure_weight_min_g != null) {
    parts.push(`≥${rod.lure_weight_min_g}g`)
  } else if (rod.lure_weight_max_g != null) {
    parts.push(`≤${rod.lure_weight_max_g}g`)
  }
  return parts.join(' · ')
}

// 組合路亞卡片頂部的單行精簡規格摘要（保留原單位不強制換算）。
export function formatLureSpec(lure: GearLureRef, fallbackLabel: string): string {
  const parts: string[] = []
  if (lure.length_value != null && lure.length_unit) {
    parts.push(`${lure.length_value} ${lure.length_unit}`)
  }
  if (lure.weight_g != null) {
    parts.push(`${lure.weight_g}g`)
  }
  return parts.join(' · ') || fallbackLabel
}

// 依目前介面語系回傳代表魚種名稱。
export function gearTopSpeciesName(species: GearTopSpecies | null | undefined, locale: string): string | null {
  if (!species) return null
  return locale.startsWith('zh') ? species.name_zh_tw : species.name_en
}

// 產生套裝零件的單行精簡摘要（釣竿 / 捲線器 [/ 路亞]）。
export function formatGearSetupParts(setup: Pick<GearSetupSummary, 'rod_name' | 'reel_name' | 'lure_name'>): string {
  return [setup.rod_name, setup.reel_name, setup.lure_name].filter(Boolean).join(' / ')
}

// 產生魚獲表單套裝選單的選項標籤。
export function formatGearSetupOption(setup: GearSetup): string {
  const parts = [setup.rod?.name, setup.reel?.name].filter(Boolean).join(' + ')
  return parts ? `${setup.name}（${parts}）` : setup.name
}

// 挑選首頁裝備卡要顯示的主力套裝；若無標記主力則回傳最新一組。
export function pickPrimaryGearSetup(setups: GearSetup[]): GearSetup | null {
  if (!setups.length) return null
  return setups.find(setup => setup.is_primary) ?? setups[0]
}

// 解析 409 刪除保護回應中的關聯套裝名稱清單；非衝突錯誤回傳 null。
export function parseGearConflictSetupNames(error: unknown): string[] | null {
  if (!(error instanceof HttpStatusError) || error.status !== 409) return null
  try {
    const parsed = JSON.parse(error.responseText) as {
      detail?: { code?: string; setup_names?: unknown }
    }
    if (parsed.detail?.code !== 'gear_item_in_use') return null
    if (!Array.isArray(parsed.detail.setup_names)) return []
    return parsed.detail.setup_names.filter((name): name is string => typeof name === 'string' && name.length > 0)
  } catch {
    return null
  }
}
