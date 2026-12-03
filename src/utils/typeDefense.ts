import { PokemonType } from '../types/pokemon';

export const ALL_POKEMON_TYPES: PokemonType[] = [
  'Normal',
  'Fire',
  'Water',
  'Electric',
  'Grass',
  'Ice',
  'Fighting',
  'Poison',
  'Ground',
  'Flying',
  'Psychic',
  'Bug',
  'Rock',
  'Ghost',
  'Dragon',
  'Dark',
  'Steel',
  'Fairy',
];

export const TYPE_CHART: Record<PokemonType, Partial<Record<PokemonType, number>>> = {
  Normal: { Rock: 0.5, Ghost: 0, Steel: 0.5 },
  Fire: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 2, Bug: 2, Rock: 0.5, Dragon: 0.5, Steel: 2 },
  Water: { Fire: 2, Water: 0.5, Grass: 0.5, Ground: 2, Rock: 2, Dragon: 0.5 },
  Electric: { Water: 2, Electric: 0.5, Grass: 0.5, Ground: 0, Flying: 2, Dragon: 0.5 },
  Grass: { Fire: 0.5, Water: 2, Grass: 0.5, Poison: 0.5, Ground: 2, Flying: 0.5, Bug: 0.5, Rock: 2, Dragon: 0.5, Steel: 0.5 },
  Ice: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 0.5, Ground: 2, Flying: 2, Dragon: 2, Steel: 0.5 },
  Fighting: { Normal: 2, Ice: 2, Poison: 0.5, Flying: 0.5, Psychic: 0.5, Bug: 0.5, Rock: 2, Ghost: 0, Dark: 2, Steel: 2, Fairy: 0.5 },
  Poison: { Grass: 2, Poison: 0.5, Ground: 0.5, Rock: 0.5, Ghost: 0.5, Steel: 0, Fairy: 2 },
  Ground: { Fire: 2, Electric: 2, Grass: 0.5, Poison: 2, Flying: 0, Bug: 0.5, Rock: 2, Steel: 2 },
  Flying: { Electric: 0.5, Grass: 2, Fighting: 2, Bug: 2, Rock: 0.5, Steel: 0.5 },
  Psychic: { Fighting: 2, Poison: 2, Psychic: 0.5, Dark: 0, Steel: 0.5 },
  Bug: { Fire: 0.5, Grass: 2, Fighting: 0.5, Poison: 0.5, Flying: 0.5, Psychic: 2, Ghost: 0.5, Dark: 2, Steel: 0.5, Fairy: 0.5 },
  Rock: { Fire: 2, Ice: 2, Fighting: 0.5, Ground: 0.5, Flying: 2, Bug: 2, Steel: 0.5 },
  Ghost: { Normal: 0, Psychic: 2, Ghost: 2, Dark: 0.5 },
  Dragon: { Dragon: 2, Steel: 0.5, Fairy: 0 },
  Dark: { Fighting: 0.5, Psychic: 2, Ghost: 2, Dark: 0.5, Fairy: 0.5 },
  Steel: { Fire: 0.5, Water: 0.5, Electric: 0.5, Ice: 2, Rock: 2, Steel: 0.5, Fairy: 2 },
  Fairy: { Fire: 0.5, Fighting: 2, Poison: 0.5, Dragon: 2, Dark: 2, Steel: 0.5 },
};

export type DefensiveAbilityId =
  | 'None'
  | 'Levitate'
  | 'Eelevate'
  | 'Flash Fire'
  | 'Well-Baked Body'
  | 'Earth Eater'
  | 'Water Absorb'
  | 'Storm Drain'
  | 'Dry Skin'
  | 'Volt Absorb'
  | 'Lightning Rod'
  | 'Motor Drive'
  | 'Sap Sipper'
  | 'Primordial Sea'
  | 'Desolate Land'
  | 'Thick Fat'
  | 'Heatproof'
  | 'Water Bubble'
  | 'Purifying Salt'
  | 'Filter'
  | 'Solid Rock'
  | 'Prism Armor'
  | 'Delta Stream'
  | 'Wonder Guard'
  | 'Tera Shell'
  | 'Fluffy';

export interface DefensiveAbilityOption {
  id: DefensiveAbilityId;
  group: 'None' | 'Immunities' | 'Resistances & Reductions' | 'Weakness';
  summary: string;
  typeMultipliers?: Partial<Record<PokemonType, number>>;
}

export const DEFENSIVE_ABILITIES: DefensiveAbilityOption[] = [
  { id: 'None', group: 'None', summary: 'No defensive type modifier.' },
  {
    id: 'Levitate',
    group: 'Immunities',
    summary: 'Immune to Ground-type moves (0x).',
    typeMultipliers: { Ground: 0 },
  },
  {
    id: 'Eelevate',
    group: 'Immunities',
    summary: 'Immune to Ground-type moves (0x) and raises highest stat on KO.',
    typeMultipliers: { Ground: 0 },
  },
  {
    id: 'Earth Eater',
    group: 'Immunities',
    summary: 'Immune to Ground-type moves and restores HP (0x).',
    typeMultipliers: { Ground: 0 },
  },
  {
    id: 'Flash Fire',
    group: 'Immunities',
    summary: 'Immune to Fire-type moves (0x).',
    typeMultipliers: { Fire: 0 },
  },
  {
    id: 'Well-Baked Body',
    group: 'Immunities',
    summary: 'Immune to Fire-type moves and raises Defense (0x).',
    typeMultipliers: { Fire: 0 },
  },
  {
    id: 'Water Absorb',
    group: 'Immunities',
    summary: 'Immune to Water-type moves and restores HP (0x).',
    typeMultipliers: { Water: 0 },
  },
  {
    id: 'Storm Drain',
    group: 'Immunities',
    summary: 'Draws in Water-type moves for 0x damage and +1 SpA.',
    typeMultipliers: { Water: 0 },
  },
  {
    id: 'Dry Skin',
    group: 'Immunities',
    summary: 'Immune to Water (0x), but takes 1.25x damage from Fire.',
    typeMultipliers: { Water: 0, Fire: 1.25 },
  },
  {
    id: 'Volt Absorb',
    group: 'Immunities',
    summary: 'Immune to Electric-type moves and restores HP (0x).',
    typeMultipliers: { Electric: 0 },
  },
  {
    id: 'Lightning Rod',
    group: 'Immunities',
    summary: 'Draws in Electric-type moves for 0x damage and +1 SpA.',
    typeMultipliers: { Electric: 0 },
  },
  {
    id: 'Motor Drive',
    group: 'Immunities',
    summary: 'Immune to Electric-type moves and raises Speed (0x).',
    typeMultipliers: { Electric: 0 },
  },
  {
    id: 'Sap Sipper',
    group: 'Immunities',
    summary: 'Immune to Grass-type moves and raises Attack (0x).',
    typeMultipliers: { Grass: 0 },
  },
  {
    id: 'Wonder Guard',
    group: 'Immunities',
    summary: 'Only super-effective moves (> 1x) deal damage; all others deal 0x.',
  },
  {
    id: 'Primordial Sea',
    group: 'Immunities',
    summary: 'Heavy Rain nullifies Fire-type attacks (0x).',
    typeMultipliers: { Fire: 0 },
  },
  {
    id: 'Desolate Land',
    group: 'Immunities',
    summary: 'Harsh Sunlight nullifies Water-type attacks (0x).',
    typeMultipliers: { Water: 0 },
  },
  {
    id: 'Thick Fat',
    group: 'Resistances & Reductions',
    summary: 'Halves damage taken from Fire (0.5x) and Ice (0.5x) moves.',
    typeMultipliers: { Fire: 0.5, Ice: 0.5 },
  },
  {
    id: 'Heatproof',
    group: 'Resistances & Reductions',
    summary: 'Halves damage taken from Fire-type moves (0.5x).',
    typeMultipliers: { Fire: 0.5 },
  },
  {
    id: 'Water Bubble',
    group: 'Resistances & Reductions',
    summary: 'Halves damage taken from Fire-type moves (0.5x).',
    typeMultipliers: { Fire: 0.5 },
  },
  {
    id: 'Purifying Salt',
    group: 'Resistances & Reductions',
    summary: 'Halves damage taken from Ghost-type moves (0.5x).',
    typeMultipliers: { Ghost: 0.5 },
  },
  {
    id: 'Filter',
    group: 'Resistances & Reductions',
    summary: 'Reduces super-effective damage taken by 25% (x0.75).',
  },
  {
    id: 'Solid Rock',
    group: 'Resistances & Reductions',
    summary: 'Reduces super-effective damage taken by 25% (x0.75).',
  },
  {
    id: 'Prism Armor',
    group: 'Resistances & Reductions',
    summary: 'Reduces super-effective damage taken by 25% (x0.75).',
  },
  {
    id: 'Delta Stream',
    group: 'Resistances & Reductions',
    summary: 'Removes super-effective weaknesses of the Flying type.',
  },
  {
    id: 'Tera Shell',
    group: 'Resistances & Reductions',
    summary: 'At full HP, all non-immune damaging moves become 0.5x.',
  },
  {
    id: 'Fluffy',
    group: 'Weakness',
    summary: 'Doubles damage taken from Fire-type moves (2x).',
    typeMultipliers: { Fire: 2 },
  },
];

const DEFENSIVE_ABILITY_MAP = new Map<DefensiveAbilityId, DefensiveAbilityOption>(
  DEFENSIVE_ABILITIES.map((a) => [a.id, a])
);

export function findDefensiveAbility(abilities: string[]): DefensiveAbilityId {
  for (const ab of abilities) {
    if (DEFENSIVE_ABILITY_MAP.has(ab as DefensiveAbilityId)) {
      return ab as DefensiveAbilityId;
    }
  }
  return 'None';
}

export function formatMultiplierLabel(value: number): string {
  if (value === 0) return '0×';
  if (value === 0.125) return '⅛×';
  if (value === 0.25) return '¼×';
  if (value === 0.3125) return '⁵⁄₁₆×';
  if (value === 0.5) return '½×';
  if (value === 0.625) return '⅝×';
  if (value === 1) return '1×';
  if (value === 1.25) return '1.25×';
  if (value === 1.5) return '1.5×';
  if (value === 2) return '2×';
  if (value === 2.5) return '2.5×';
  if (value === 3) return '3×';
  if (value === 4) return '4×';
  if (value === 8) return '8×';
  return `${Number(value.toFixed(3))}×`;
}

export interface TypeDefenseEntry {
  attackType: PokemonType;
  multiplier: number;
  label: string;
  breakdown: string;
}

export type DefenseTier =
  | 'quad-weak'
  | 'weak'
  | 'neutral'
  | 'resist-half'
  | 'resist-quarter'
  | 'immune';

export interface DefenseMultiplierBucket {
  multiplier: number;
  label: string;
  tier: DefenseTier;
  entries: TypeDefenseEntry[];
}

export interface SoloDefenseResult {
  defenseTypes: PokemonType[];
  ability: DefensiveAbilityId;
  buckets: DefenseMultiplierBucket[];
  counts: {
    weak: number;
    neutral: number;
    resist: number;
    immune: number;
  };
}

export function calcDefensiveMultiplier(
  attackType: PokemonType,
  defenseTypes: PokemonType[],
  ability: DefensiveAbilityId = 'None'
): TypeDefenseEntry {
  const uniqueDefTypes = Array.from(new Set(defenseTypes));
  const abilityInfo = DEFENSIVE_ABILITY_MAP.get(ability);
  const parts: string[] = [];

  let n = 1;

  for (const defType of uniqueDefTypes) {
    let pair = TYPE_CHART[attackType]?.[defType] ?? 1;
    let deltaModified = false;
    if (defType === 'Flying' && ability === 'Delta Stream' && pair > 1) {
      pair = 1;
      deltaModified = true;
    }
    n *= pair;
    parts.push(
      deltaModified
        ? `vs ${defType} (1× via Delta Stream)`
        : `vs ${defType} (${formatMultiplierLabel(pair)})`
    );
  }

  const abMult = abilityInfo?.typeMultipliers?.[attackType];
  if (abMult !== undefined) {
    n *= abMult;
    parts.push(`${ability} (${formatMultiplierLabel(abMult)})`);
  }

  if (ability === 'Wonder Guard' && n <= 1) {
    n = 0;
    parts.push('Wonder Guard (0×)');
  }

  if (
    (ability === 'Filter' || ability === 'Solid Rock' || ability === 'Prism Armor') &&
    n > 1
  ) {
    n *= 0.75;
    parts.push(`${ability} (×0.75)`);
  }

  if (ability === 'Tera Shell' && n > 0) {
    n = 0.5;
    parts.push('Tera Shell (½×)');
  }

  const label = formatMultiplierLabel(n);
  return {
    attackType,
    multiplier: n,
    label,
    breakdown: `${attackType}: ${parts.join(' × ')} = ${label}`,
  };
}

export function calcSoloDefense(
  primaryType: PokemonType,
  secondaryType: PokemonType | null,
  ability: DefensiveAbilityId = 'None'
): SoloDefenseResult {
  const defenseTypes: PokemonType[] =
    secondaryType && secondaryType !== primaryType
      ? [primaryType, secondaryType]
      : [primaryType];

  const entries = ALL_POKEMON_TYPES.map((atkType) =>
    calcDefensiveMultiplier(atkType, defenseTypes, ability)
  );

  const grouped = new Map<number, TypeDefenseEntry[]>();
  const counts = { weak: 0, neutral: 0, resist: 0, immune: 0 };

  for (const entry of entries) {
    if (entry.multiplier > 1) counts.weak++;
    else if (entry.multiplier === 1) counts.neutral++;
    else if (entry.multiplier === 0) counts.immune++;
    else counts.resist++;

    const list = grouped.get(entry.multiplier) ?? [];
    list.push(entry);
    grouped.set(entry.multiplier, list);
  }

  const sortedMultipliers = Array.from(grouped.keys()).sort((a, b) => b - a);
  const buckets: DefenseMultiplierBucket[] = sortedMultipliers.map((mult) => ({
    multiplier: mult,
    label: formatMultiplierLabel(mult),
    tier:
      mult >= 3
        ? 'quad-weak'
        : mult > 1
        ? 'weak'
        : mult === 1
        ? 'neutral'
        : mult === 0
        ? 'immune'
        : mult >= 0.5
        ? 'resist-half'
        : 'resist-quarter',
    entries: grouped.get(mult) ?? [],
  }));

  return {
    defenseTypes,
    ability,
    buckets,
    counts,
  };
}
