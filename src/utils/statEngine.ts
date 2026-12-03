import {
  BoostableStatKey,
  FieldState,
  NatureInfo,
  PokemonBuild,
  SpeciesData,
  StatKey,
  StatSpread,
} from '../types/pokemon';

export const MAX_SP_PER_STAT = 32;
export const MAX_TOTAL_SP = 66;

export const NATURES: NatureInfo[] = [
  { name: 'Hardy', plus: null, minus: null },
  { name: 'Lonely', plus: 'atk', minus: 'def' },
  { name: 'Brave', plus: 'atk', minus: 'spe' },
  { name: 'Adamant', plus: 'atk', minus: 'spa' },
  { name: 'Naughty', plus: 'atk', minus: 'spd' },
  { name: 'Bold', plus: 'def', minus: 'atk' },
  { name: 'Docile', plus: null, minus: null },
  { name: 'Relaxed', plus: 'def', minus: 'spe' },
  { name: 'Impish', plus: 'def', minus: 'spa' },
  { name: 'Lax', plus: 'def', minus: 'spd' },
  { name: 'Timid', plus: 'spe', minus: 'atk' },
  { name: 'Hasty', plus: 'spe', minus: 'def' },
  { name: 'Serious', plus: null, minus: null },
  { name: 'Jolly', plus: 'spe', minus: 'spa' },
  { name: 'Naive', plus: 'spe', minus: 'spd' },
  { name: 'Modest', plus: 'spa', minus: 'atk' },
  { name: 'Mild', plus: 'spa', minus: 'def' },
  { name: 'Quiet', plus: 'spa', minus: 'spe' },
  { name: 'Bashful', plus: null, minus: null },
  { name: 'Rash', plus: 'spa', minus: 'spd' },
  { name: 'Calm', plus: 'spd', minus: 'atk' },
  { name: 'Gentle', plus: 'spd', minus: 'def' },
  { name: 'Sassy', plus: 'spd', minus: 'spe' },
  { name: 'Careful', plus: 'spd', minus: 'spa' },
  { name: 'Quirky', plus: null, minus: null },
];

export function getNatureInfo(natureName: string): NatureInfo {
  return (
    NATURES.find((n) => n.name.toLowerCase() === natureName.toLowerCase()) ||
    NATURES[12]
  );
}

export function findNatureByModifiers(
  plus: BoostableStatKey | null,
  minus: BoostableStatKey | null
): string {
  if (!plus || !minus || plus === minus) return 'Serious';
  const match = NATURES.find((n) => n.plus === plus && n.minus === minus);
  return match ? match.name : 'Serious';
}

export function getNatureMultiplier(natureName: string, stat: StatKey): number {
  if (stat === 'hp') return 1.0;
  const info = getNatureInfo(natureName);
  if (info.plus === stat && info.minus !== stat) return 1.1;
  if (info.minus === stat && info.plus !== stat) return 0.9;
  return 1.0;
}

export function getTotalSP(sp: StatSpread): number {
  return sp.hp + sp.atk + sp.def + sp.spa + sp.spd + sp.spe;
}

export function clampStatSP(
  currentSpread: StatSpread,
  stat: StatKey,
  requestedValue: number
): StatSpread {
  const cleanReq = Math.max(0, Math.min(MAX_SP_PER_STAT, Math.round(requestedValue)));
  const othersTotal = (Object.keys(currentSpread) as StatKey[])
    .filter((k) => k !== stat)
    .reduce((acc, k) => acc + currentSpread[k], 0);

  const remainingBudget = Math.max(0, MAX_TOTAL_SP - othersTotal);
  return {
    ...currentSpread,
    [stat]: Math.min(cleanReq, remainingBudget),
  };
}

/**
 * Returns the Pokémon Champions Level 50 Starting Stat (0 SP, Neutral Nature):
 * - HP: base + 75 (e.g., Torkoal = 145)
 * - Other stats: base + 20 (e.g., Torkoal Spe = 40)
 */
export function getInitialChampionsStat(species: SpeciesData, stat: StatKey): number {
  if (species.championsStats) {
    return species.championsStats[stat];
  }
  return stat === 'hp' ? species.baseStats.hp + 75 : species.baseStats[stat] + 20;
}

/**
 * Computes Level 50 stat after +SP and Nature (before battle stages):
 * - HP: StartHP + SP (= base + 75 + SP)
 * - Other: floor((StartStat + SP) * NatureMultiplier)
 */
export function calcActualStat(
  base: number,
  sp: number,
  stat: StatKey,
  natureName: string
): number {
  const clampedSP = Math.max(0, Math.min(MAX_SP_PER_STAT, sp));
  if (stat === 'hp') {
    return base + clampedSP + 75;
  }
  const mult = getNatureMultiplier(natureName, stat);
  return Math.floor((base + clampedSP + 20) * mult);
}

export function calcAllActualStats(species: SpeciesData, build: PokemonBuild): StatSpread {
  return {
    hp: calcActualStat(species.baseStats.hp, build.sp.hp, 'hp', build.nature),
    atk: calcActualStat(species.baseStats.atk, build.sp.atk, 'atk', build.nature),
    def: calcActualStat(species.baseStats.def, build.sp.def, 'def', build.nature),
    spa: calcActualStat(species.baseStats.spa, build.sp.spa, 'spa', build.nature),
    spd: calcActualStat(species.baseStats.spd, build.sp.spd, 'spd', build.nature),
    spe: calcActualStat(species.baseStats.spe, build.sp.spe, 'spe', build.nature),
  };
}

export function applyStatStage(statValue: number, stage: number): number {
  const clamped = Math.max(-6, Math.min(6, stage));
  if (clamped >= 0) {
    return Math.floor((statValue * (2 + clamped)) / 2);
  }
  return Math.floor((statValue * 2) / (2 - clamped));
}

export function calcBuildEffectiveSpeed(
  species: SpeciesData,
  build: PokemonBuild
): number {
  const baseSpe = calcActualStat(species.baseStats.spe, build.sp.spe, 'spe', build.nature);
  let spe = applyStatStage(baseSpe, build.stages.spe);

  const effectiveItem = build.ability === 'Klutz' ? '(No Item)' : build.item;
  if (effectiveItem === 'Choice Scarf') {
    spe = Math.floor(spe * 1.5);
  }
  if (build.ability === 'Slow Start') {
    spe = Math.floor(spe * 0.5);
  }

  const hasAnyStatus =
    build.status !== 'None' ||
    effectiveItem === 'Flame Orb' ||
    effectiveItem === 'Toxic Orb';

  if (build.ability === 'Quick Feet' && hasAnyStatus) {
    spe = Math.floor(spe * 1.5);
  } else if (build.status === 'Paralysis') {
    spe = Math.floor(spe * 0.5);
  }

  return Math.max(1, spe);
}

export function calcEffectiveSpeed(
  species: SpeciesData,
  build: PokemonBuild,
  field: FieldState
): number {
  let spe = calcBuildEffectiveSpeed(species, build);

  if (build.ability === 'Surge Surfer' && field.terrain === 'Electric') spe *= 2;
  else if (build.ability === 'Swift Swim' && field.weather === 'Rain') spe *= 2;
  else if (build.ability === 'Chlorophyll' && field.weather === 'Sun') spe *= 2;
  else if (build.ability === 'Sand Rush' && field.weather === 'Sand') spe *= 2;
  else if (build.ability === 'Slush Rush' && field.weather === 'Snow') spe *= 2;

  return Math.max(1, spe);
}

export function createBuildFromSpecies(species: SpeciesData, uid: string): PokemonBuild {
  const def = species.defaultSet;
  const rawSp = def?.sp ?? { hp: 32, atk: 32, def: 0, spa: 0, spd: 2, spe: 0 };
  let sp: StatSpread = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  for (const k of ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as StatKey[]) {
    sp = clampStatSP(sp, k, rawSp[k] ?? 0);
  }

  const moves = (def?.moves ?? species.legalMoves.slice(0, 4)) as [
    string,
    string,
    string,
    string,
  ];

  const initialItem = species.requiredItem ?? def?.item ?? 'Sitrus Berry';

  return {
    uid,
    speciesId: species.id,
    item: initialItem,
    ability: def?.ability ?? species.abilities[0] ?? 'None',
    nature: def?.nature ?? 'Serious',
    sp,
    stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    hpPercent: 100,
    status:
      initialItem === 'Flame Orb'
        ? 'Burn'
        : initialItem === 'Toxic Orb'
        ? 'Poison'
        : 'None',
    moves: [
      moves[0] ?? 'Protect',
      moves[1] ?? 'Protect',
      moves[2] ?? 'Protect',
      moves[3] ?? 'Protect',
    ],
    activeMoveIndex: null,
  };
}

export function evToSP(ev: number): number {
  if (ev < 4) return 0;
  return Math.min(MAX_SP_PER_STAT, Math.floor((ev - 4) / 8) + 1);
}
