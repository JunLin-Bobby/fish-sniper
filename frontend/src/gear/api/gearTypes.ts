export const gearCategories = ['rod', 'reel', 'lure'] as const
export type GearCategory = typeof gearCategories[number]

export const rodTypes = ['spinning', 'casting'] as const
export type RodType = typeof rodTypes[number]

export const rodPowers = [
  'XUL',
  'UL',
  'UL+',
  'L',
  'L+',
  'ML',
  'ML+',
  'M',
  'M+',
  'MH',
  'MH+',
  'H',
  'XH',
  'XXH',
] as const
export type RodPower = typeof rodPowers[number]

export const lureLengthUnits = ['cm', 'in'] as const
export type LureLengthUnit = typeof lureLengthUnits[number]

export type GearTopSpecies = {
  name_zh_tw: string
  name_en: string
}

export type GearRodRef = {
  id: string
  name: string
  brand: string | null
  rod_type: RodType
  lure_weight_min_g: number | null
  lure_weight_max_g: number | null
  length_feet: number | null
  length_inches: number | null
  length_cm: number | null
  power: RodPower | null
}

export type GearReelRef = {
  id: string
  name: string
  brand: string | null
  spec: string | null
}

export type GearLureRef = {
  id: string
  name: string
  brand: string | null
  weight_g: number | null
  length_value: number | null
  length_unit: LureLengthUnit | null
}

export type GearSetupSummary = {
  id: string
  name: string
  rod_name: string
  reel_name: string
  lure_name: string | null
}

type GearStatsFields = {
  user_id: string
  created_at: string
  updated_at: string
  catch_count: number
  top_species: GearTopSpecies | null
}

export type GearRod = GearRodRef & GearStatsFields
export type GearReel = GearReelRef & GearStatsFields
export type GearLure = GearLureRef & GearStatsFields

export type GearSetup = {
  id: string
  user_id: string
  name: string
  rod_id: string
  reel_id: string
  lure_id: string | null
  is_primary: boolean
  created_at: string
  updated_at: string
  rod: GearRodRef | null
  reel: GearReelRef | null
  lure: GearLureRef | null
  catch_count: number
  top_species: GearTopSpecies | null
}

export type GearInventory = {
  items: {
    rods: GearRod[]
    reels: GearReel[]
    lures: GearLure[]
  }
  setups: GearSetup[]
}

export type GearRodInput = {
  name: string
  brand: string | null
  rod_type: RodType
  lure_weight_min_g: number | null
  lure_weight_max_g: number | null
  length_feet: number | null
  length_inches: number | null
  power: RodPower | null
}

export type GearReelInput = {
  name: string
  brand: string | null
  spec: string | null
}

export type GearLureInput = {
  name: string
  brand: string | null
  weight_g: number | null
  length_value: number | null
  length_unit: LureLengthUnit | null
}

export type GearSetupCreateInput = {
  name: string
  rod_id: string
  reel_id: string
  lure_id: string | null
  is_primary: boolean
}

export type GearSetupPatchInput = {
  name?: string
  rod_id?: string
  reel_id?: string
  lure_id?: string | null
  is_primary?: boolean
}
