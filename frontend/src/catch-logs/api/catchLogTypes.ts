import type { FishSpecies } from '../../fish-species/api/fishSpeciesApi.ts'
import type { GearSetupSummary } from '../../gear/api/gearTypes.ts'

export const fishingMethods = ['lure', 'front_strike', 'bottom', 'hand_pole', 'fly_fishing', 'other'] as const
export type FishingMethod = typeof fishingMethods[number]

export type CatchLocation = { latitude: number; longitude: number }
export type MapBounds = { west: number; south: number; east: number; north: number }

export type CatchLogInput = {
  species_id: string
  caught_at: string
  length_cm: number | null
  weight_g: number | null
  fishing_method: FishingMethod
  notes: string | null
  location?: CatchLocation | null
  gear_setup_id?: string | null
}

export type CatchLog = Omit<CatchLogInput, 'species_id' | 'fishing_method'> & {
  species_id: string | null
  fishing_method: FishingMethod | null
  id: string
  user_id: string
  created_at: string
  updated_at: string
  species: FishSpecies | null
  location: CatchLocation | null
  gear_setup_id: string | null
  gear_setup: GearSetupSummary | null
}

export type CatchLogPage = {
  items: CatchLog[]
  limit: number
  offset: number
  has_more: boolean
}

export type CatchMapMarker = Pick<CatchLog, 'id' | 'caught_at' | 'species'> & {
  location: CatchLocation
}

export type CatchMapPage = Omit<CatchLogPage, 'items'> & {
  items: CatchMapMarker[]
}

export type PhotoMetadata = {
  captured_at: string | null
  local_captured_at: string | null
  latitude: number | null
  longitude: number | null
}

export type CatchPhoto = {
  id: string
  photo_order: number
  width: number
  height: number
  url: string
  expires_at: string
  metadata: PhotoMetadata
}
