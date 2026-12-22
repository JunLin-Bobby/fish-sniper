import { deleteResource, getJson, patchJson, postJson } from '../../api/http.ts'
import type {
  GearInventory,
  GearLure,
  GearLureInput,
  GearReel,
  GearReelInput,
  GearRod,
  GearRodInput,
  GearSetup,
  GearSetupCreateInput,
  GearSetupPatchInput,
} from './gearTypes.ts'

const basePath = '/api/v1/gear'

// 檢查後端回傳的裝備工作台快照結構，避免異常回應造成介面崩潰。
function isGearInventory(value: unknown): value is GearInventory {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  if (!Array.isArray(record.setups) || !record.items || typeof record.items !== 'object') return false
  const items = record.items as Record<string, unknown>
  return Array.isArray(items.rods) && Array.isArray(items.reels) && Array.isArray(items.lures)
}

// 一次讀取登入使用者的釣竿、捲線器、路亞、套裝與實戰魚獲統計。
export async function fetchGearInventory(
  apiBaseUrl: string,
  signal?: AbortSignal,
): Promise<GearInventory> {
  const result = await getJson<unknown>({ apiBaseUrl, path: basePath, signal })
  if (!isGearInventory(result)) throw new SyntaxError('Invalid gear inventory response.')
  return result
}

// --- 釣竿 ---
export function createGearRod(apiBaseUrl: string, body: GearRodInput): Promise<GearRod> {
  return postJson({ apiBaseUrl, path: `${basePath}/rods`, body })
}

export function updateGearRod(
  apiBaseUrl: string,
  id: string,
  body: Partial<GearRodInput>,
): Promise<GearRod> {
  return patchJson({ apiBaseUrl, path: `${basePath}/rods/${encodeURIComponent(id)}`, body })
}

export function deleteGearRod(apiBaseUrl: string, id: string): Promise<void> {
  return deleteResource({ apiBaseUrl, path: `${basePath}/rods/${encodeURIComponent(id)}` })
}

// --- 捲線器 ---
export function createGearReel(apiBaseUrl: string, body: GearReelInput): Promise<GearReel> {
  return postJson({ apiBaseUrl, path: `${basePath}/reels`, body })
}

export function updateGearReel(
  apiBaseUrl: string,
  id: string,
  body: Partial<GearReelInput>,
): Promise<GearReel> {
  return patchJson({ apiBaseUrl, path: `${basePath}/reels/${encodeURIComponent(id)}`, body })
}

export function deleteGearReel(apiBaseUrl: string, id: string): Promise<void> {
  return deleteResource({ apiBaseUrl, path: `${basePath}/reels/${encodeURIComponent(id)}` })
}

// --- 路亞 ---
export function createGearLure(apiBaseUrl: string, body: GearLureInput): Promise<GearLure> {
  return postJson({ apiBaseUrl, path: `${basePath}/lures`, body })
}

export function updateGearLure(
  apiBaseUrl: string,
  id: string,
  body: Partial<GearLureInput>,
): Promise<GearLure> {
  return patchJson({ apiBaseUrl, path: `${basePath}/lures/${encodeURIComponent(id)}`, body })
}

export function deleteGearLure(apiBaseUrl: string, id: string): Promise<void> {
  return deleteResource({ apiBaseUrl, path: `${basePath}/lures/${encodeURIComponent(id)}` })
}

// --- 套裝組合 ---
export function createGearSetup(
  apiBaseUrl: string,
  body: GearSetupCreateInput,
): Promise<GearSetup> {
  return postJson({ apiBaseUrl, path: `${basePath}/setups`, body })
}

export function updateGearSetup(
  apiBaseUrl: string,
  id: string,
  body: GearSetupPatchInput,
): Promise<GearSetup> {
  return patchJson({ apiBaseUrl, path: `${basePath}/setups/${encodeURIComponent(id)}`, body })
}

export function deleteGearSetup(apiBaseUrl: string, id: string): Promise<void> {
  return deleteResource({ apiBaseUrl, path: `${basePath}/setups/${encodeURIComponent(id)}` })
}
