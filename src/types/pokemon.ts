export type PokemonType =
  | 'Normal'
  | 'Fire'
  | 'Water'
  | 'Electric'
  | 'Grass'
  | 'Ice'
  | 'Fighting'
  | 'Poison'
  | 'Ground'
  | 'Flying'
  | 'Psychic'
  | 'Bug'
  | 'Rock'
  | 'Ghost'
  | 'Dragon'
  | 'Dark'
  | 'Steel'
  | 'Fairy';

export type StatKey = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
export type BoostableStatKey = 'atk' | 'def' | 'spa' | 'spd' | 'spe';

export type StatSpread = Record<StatKey, number>;
export type StatStages = Record<BoostableStatKey, number>;

export type StatusCondition = 'None' | 'Burn' | 'Poison' | 'Paralysis';

export type Weather = 'None' | 'Sun' | 'Rain' | 'Sand' | 'Snow';
export type Terrain = 'None' | 'Electric' | 'Grassy' | 'Psychic' | 'Misty';

export interface SideConditions {
  isDoubles: boolean;
  autoSingleFromMove?: boolean;
  helpingHand: boolean;
  criticalHit: boolean;
  reflect: boolean;
  lightScreen: boolean;
  auroraVeil: boolean;
}

export interface FieldState {
  weather: Weather;
  terrain: Terrain;
  leftSide: SideConditions;
  rightSide: SideConditions;
}

export interface DefaultPokemonSet {
  ability: string;
  nature: string;
  item: string;
  sp: StatSpread;
  moves: [string, string, string, string];
}

export interface SpeciesData {
  id: string;
  name: string;
  spriteFile: string;
  types: PokemonType[];
  baseStats: StatSpread;
  championsStats: StatSpread; // Level 50 Starting Stats (0 SP, Neutral Nature)
  weightKg?: number;
  notFullyEvolved?: boolean;
  abilities: string[];
  isMega?: boolean;
  baseSpecies?: string;
  requiredItem?: string;
  legalMoves: string[];
  defaultSet?: DefaultPokemonSet;
}

export type MoveCategory = 'Physical' | 'Special' | 'Status';

export interface MoveData {
  id: string;
  name: string;
  type: PokemonType;
  category: MoveCategory;
  basePower: number;
  accuracy?: number | true;
  isSpread?: boolean;
  isContact?: boolean;
  isSound?: boolean;
  priority?: number;
  hits?: number;
  defensiveStat?: 'def' | 'spd';
  offensiveStat?: 'atk' | 'def' | 'spa';
  willCrit?: boolean;
  ignoresDefStages?: boolean;
  description?: string;
}

export interface ItemData {
  id: string;
  name: string;
  category: 'Offensive' | 'Defensive' | 'Utility' | 'Mega Stone';
  boostType?: PokemonType;
  resistType?: PokemonType;
  description: string;
}

export interface NatureInfo {
  name: string;
  plus: BoostableStatKey | null;
  minus: BoostableStatKey | null;
}

export interface PokemonBuild {
  uid: string;
  speciesId: string;
  item: string;
  ability: string;
  nature: string;
  sp: StatSpread;
  stages: StatStages;
  hpPercent?: number; // 1..100, defaults to 100
  status: StatusCondition;
  moves: [string, string, string, string];
  activeMoveIndex: number | null;
}

export interface MoveCalcResult {
  moveName: string;
  effectiveType: PokemonType;
  category: MoveCategory;
  effectiveBP: number;
  isSpreadApplied: boolean;
  isCriticalHit: boolean;
  typeEffectiveness: number;
  defenderMaxHP: number;
  defenderCurrentHP: number;
  rolls: number[]; // 16 damage rolls (85%..100%)
  lowRoll: number;
  midRoll: number;
  highRoll: number;
  lowPercent: number;
  midPercent: number;
  highPercent: number;
  koBadge:
    | 'OHKO'
    | 'Possible OHKO'
    | '2HKO'
    | 'Possible 2HKO'
    | '3HKO'
    | '4HKO+'
    | 'Immune'
    | 'Status';
  koDetail: string;
}
