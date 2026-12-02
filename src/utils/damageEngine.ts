import {
  FieldState,
  ItemData,
  MoveCalcResult,
  MoveData,
  PokemonBuild,
  PokemonType,
  SideConditions,
  SpeciesData,
} from '../types/pokemon';
import { applyStatStage, calcActualStat } from './statEngine';
import { TYPE_CHART } from './typeDefense';

const FALLBACK_SPREAD_MOVE_IDS = new Set([
  'acid',
  'aircutter',
  'astralbarrage',
  'bleakwindstorm',
  'blizzard',
  'boomburst',
  'breakingswipe',
  'brutalswing',
  'bubble',
  'bulldoze',
  'burningjealousy',
  'clangingscales',
  'coreenforcer',
  'dazzlinggleam',
  'diamondstorm',
  'disarmingvoice',
  'discharge',
  'dragonenergy',
  'earthquake',
  'electroweb',
  'eruption',
  'explosion',
  'fierywrath',
  'glaciallance',
  'glaciate',
  'heatwave',
  'hypervoice',
  'icywind',
  'incinerate',
  'landswrath',
  'lavaplume',
  'makeitrain',
  'matchagotcha',
  'mistyexplosion',
  'mortalspin',
  'muddywater',
  'originpulse',
  'overdrive',
  'paraboliccharge',
  'petalblizzard',
  'powdersnow',
  'precipiceblades',
  'razorleaf',
  'rockslide',
  'sandsearstorm',
  'selfdestruct',
  'sludgewave',
  'snarl',
  'sparklingaria',
  'springtidestorm',
  'strugglebug',
  'surf',
  'swift',
  'thousandarrows',
  'thousandwaves',
  'twister',
  'waterspout',
  'wildboltstorm',
]);

const SLICING_MOVE_IDS = new Set([
  'aerialace',
  'aircutter',
  'airslash',
  'aquacutter',
  'behemothblade',
  'bitterblade',
  'ceaselessedge',
  'crosspoison',
  'cut',
  'furycutter',
  'kowtowcleave',
  'leafblade',
  'mightycleave',
  'nightslash',
  'populationbomb',
  'psychocut',
  'psyblade',
  'razorleaf',
  'razorshell',
  'sacredsword',
  'secretsword',
  'slash',
  'solarblade',
  'stoneaxe',
  'tachyoncutter',
  'xscissor',
]);

const BITING_MOVE_IDS = new Set([
  'bite',
  'crunch',
  'firefang',
  'fishiousrend',
  'hyperfang',
  'icefang',
  'jawlock',
  'poisonfang',
  'psychicfangs',
  'thunderfang',
]);

const PUNCHING_MOVE_IDS = new Set([
  'bulletpunch',
  'closecombat', // excluded below, kept strict to canonical punches
  'cometpunch',
  'dizzyPunch'.toLowerCase(),
  'doubleironbash',
  'drainpunch',
  'dynamicpunch',
  'firepunch',
  'focuspunch',
  'hammerarm',
  'headlongrush',
  'icehammer',
  'icepunch',
  'jetpunch',
  'machpunch',
  'megapunch',
  'meteormash',
  'plasmafists',
  'poweruppunch',
  'ragefist',
  'shadowpunch',
  'skyuppercut',
  'surgingstrikes',
  'thunderpunch',
  'wickedblow',
]);
PUNCHING_MOVE_IDS.delete('closecombat');

const PULSE_MOVE_IDS = new Set([
  'aurasphere',
  'darkpulse',
  'dragonpulse',
  'healpulse',
  'originpulse',
  'terrainpulse',
  'waterpulse',
]);

const EXTRA_SHEER_FORCE_IDS = new Set([
  'ceaselessedge',
  'chatter',
  'direclaw',
  'esperwing',
  'jetpunch',
  'mountaingale',
  'mysticalpower',
  'orderup',
  'psyshieldbash',
  'secretpower',
  'spiritshackle',
  'stoneaxe',
  'triattack',
  'triplearrows',
]);

function hasSheerForceBoost(move: MoveData): boolean {
  if (EXTRA_SHEER_FORCE_IDS.has(move.id)) return true;
  const desc = move.description ?? '';
  return /\d+%\s*(?:chance\s+to|flinch|confuse|burn|paralyz|freez|poison)/i.test(desc);
}

function hasRecoilOrCrashBoost(move: MoveData): boolean {
  const desc = move.description ?? '';
  return /recoil|if it misses, user hurts itself/i.test(desc);
}

function pokeRound(num: number): number {
  return num % 1 > 0.5 ? Math.ceil(num) : Math.floor(num);
}

function chainMod(current: number, mod4096: number): number {
  return Math.floor((current * mod4096 + 2048) / 4096);
}

export function getCurrentHPFromPercent(maxHP: number, hpPercent?: number): number {
  const pct = Math.max(1, Math.min(100, hpPercent ?? 100));
  if (pct >= 100) return maxHP;
  return Math.max(1, Math.floor((maxHP * pct) / 100));
}

export function isGrounded(species: SpeciesData, build: PokemonBuild): boolean {
  if (species.types.includes('Flying')) return false;
  if (build.ability === 'Levitate') return false;
  if (build.item === 'Air Balloon') return false;
  return true;
}

export function isMoveSpreadInContext(
  move: MoveData,
  species: SpeciesData,
  build: PokemonBuild,
  terrain: FieldState['terrain']
): boolean {
  if (move.category === 'Status') return false;
  if (move.id === 'expandingforce' && terrain === 'Psychic' && isGrounded(species, build)) {
    return true;
  }
  return Boolean(move.isSpread || FALLBACK_SPREAD_MOVE_IDS.has(move.id));
}

export function getTypeEffectiveness(
  moveType: PokemonType,
  defenderTypes: PokemonType[],
  moveId?: string,
  attackerAbility?: string
): number {
  let mult = 1;
  const ignoresGhostImmunity =
    (attackerAbility === 'Scrappy' || attackerAbility === "Mind's Eye") &&
    (moveType === 'Normal' || moveType === 'Fighting');
  for (const defType of defenderTypes) {
    if (moveId === 'freezedry' && defType === 'Water') {
      mult *= 2;
      continue;
    }
    if (ignoresGhostImmunity && defType === 'Ghost') {
      continue;
    }
    const chartVal = TYPE_CHART[moveType]?.[defType];
    if (chartVal !== undefined) mult *= chartVal;
  }
  return mult;
}

function computeWeightBP(
  moveId: string,
  attackerWeight: number,
  defenderWeight: number
): number | null {
  if (moveId === 'lowkick' || moveId === 'grassknot') {
    if (defenderWeight >= 200) return 120;
    if (defenderWeight >= 100) return 100;
    if (defenderWeight >= 50) return 80;
    if (defenderWeight >= 25) return 60;
    if (defenderWeight >= 10) return 40;
    return 20;
  }
  if (moveId === 'heavyslam' || moveId === 'heatcrash') {
    const ratio = attackerWeight / Math.max(0.1, defenderWeight);
    if (ratio >= 5) return 120;
    if (ratio >= 4) return 100;
    if (ratio >= 3) return 80;
    if (ratio >= 2) return 60;
    return 40;
  }
  return null;
}

function computeFlailReversalBP(currentHP: number, maxHP: number): number {
  const p = Math.floor((48 * currentHP) / maxHP);
  if (p <= 1) return 200;
  if (p <= 4) return 150;
  if (p <= 9) return 100;
  if (p <= 16) return 80;
  if (p <= 32) return 40;
  return 20;
}

export function calculateMoveDamage(params: {
  attackerSpecies: SpeciesData;
  attackerBuild: PokemonBuild;
  defenderSpecies: SpeciesData;
  defenderBuild: PokemonBuild;
  move: MoveData;
  field: FieldState;
  attackerSide: SideConditions;
  defenderSide: SideConditions;
  itemsMap: Map<string, ItemData>;
}): MoveCalcResult {
  const {
    attackerSpecies,
    attackerBuild,
    defenderSpecies,
    defenderBuild,
    move,
    field,
    attackerSide,
    defenderSide,
    itemsMap,
  } = params;

  const attackerMaxHP = calcActualStat(
    attackerSpecies.baseStats.hp,
    attackerBuild.sp.hp,
    'hp',
    attackerBuild.nature
  );
  const attackerCurrentHP = getCurrentHPFromPercent(
    attackerMaxHP,
    attackerBuild.hpPercent
  );

  const defenderMaxHP = calcActualStat(
    defenderSpecies.baseStats.hp,
    defenderBuild.sp.hp,
    'hp',
    defenderBuild.nature
  );
  const defenderCurrentHP = getCurrentHPFromPercent(
    defenderMaxHP,
    defenderBuild.hpPercent
  );

  // Current HP slider drives HP-ratio Base Power & HP/Status abilities only;
  // damage %, remaining HP, and KO odds always evaluate against defenderMaxHP.
  let initialBP =
    computeWeightBP(
      move.id,
      attackerSpecies.weightKg ?? 50,
      defenderSpecies.weightKg ?? 50
    ) ?? move.basePower;

  if (move.id === 'eruption' || move.id === 'waterspout' || move.id === 'dragonenergy') {
    initialBP = Math.max(1, Math.floor((150 * attackerCurrentHP) / attackerMaxHP));
  } else if (move.id === 'flail' || move.id === 'reversal') {
    initialBP = computeFlailReversalBP(attackerCurrentHP, attackerMaxHP);
  } else if (move.id === 'hardpress') {
    initialBP = Math.max(1, Math.floor((100 * defenderCurrentHP) / defenderMaxHP));
  } else if (move.id === 'crushgrip' || move.id === 'wringout') {
    initialBP = Math.max(1, Math.floor((120 * defenderCurrentHP) / defenderMaxHP));
  } else if (move.id === 'brine' && defenderCurrentHP * 2 <= defenderMaxHP) {
    initialBP = 130;
  }

  if (move.id === 'superfang' || move.id === 'ruination' || move.id === 'naturesmadness') {
    const eff = getTypeEffectiveness(move.type, defenderSpecies.types, move.id);
    if (eff === 0) {
      return {
        moveName: move.name,
        effectiveType: move.type,
        category: move.category,
        effectiveBP: 0,
        isSpreadApplied: false,
        isCriticalHit: false,
        typeEffectiveness: 0,
        defenderMaxHP,
        defenderCurrentHP,
        rolls: Array(16).fill(0),
        lowRoll: 0,
        midRoll: 0,
        highRoll: 0,
        lowPercent: 0,
        midPercent: 0,
        highPercent: 0,
        koBadge: 'Immune',
        koDetail: 'Immune (0x)',
      };
    }
    const fixedDmg = Math.max(1, Math.floor(defenderCurrentHP / 2));
    const pct = Number(((fixedDmg / defenderMaxHP) * 100).toFixed(1));
    const isKO = fixedDmg >= defenderCurrentHP;
    return {
      moveName: move.name,
      effectiveType: move.type,
      category: move.category,
      effectiveBP: 0,
      isSpreadApplied: false,
      isCriticalHit: false,
      typeEffectiveness: 1,
      defenderMaxHP,
      defenderCurrentHP,
      rolls: Array(16).fill(fixedDmg),
      lowRoll: fixedDmg,
      midRoll: fixedDmg,
      highRoll: fixedDmg,
      lowPercent: pct,
      midPercent: pct,
      highPercent: pct,
      koBadge: isKO ? 'OHKO' : '2HKO',
      koDetail: isKO ? 'Guaranteed OHKO' : '50% Current HP',
    };
  }

  if (move.category === 'Status' || initialBP === 0) {
    return {
      moveName: move.name,
      effectiveType: move.type,
      category: move.category,
      effectiveBP: 0,
      isSpreadApplied: false,
      isCriticalHit: false,
      typeEffectiveness: 1,
      defenderMaxHP,
      defenderCurrentHP,
      rolls: Array(16).fill(0),
      lowRoll: 0,
      midRoll: 0,
      highRoll: 0,
      lowPercent: 0,
      midPercent: 0,
      highPercent: 0,
      koBadge: 'Status',
      koDetail: 'Status Move',
    };
  }

  const attackerGrounded = isGrounded(attackerSpecies, attackerBuild);
  const defenderGrounded = isGrounded(defenderSpecies, defenderBuild);

  let effectiveType: PokemonType = move.type;
  let baseBP = initialBP;
  let moveIsSpread = Boolean(move.isSpread || FALLBACK_SPREAD_MOVE_IDS.has(move.id));
  let priority = move.priority ?? 0;

  const attackerHasBurn =
    attackerBuild.status === 'Burn' ||
    (attackerBuild.status === 'None' && attackerBuild.item === 'Flame Orb');
  const attackerHasPoison =
    attackerBuild.status === 'Poison' ||
    (attackerBuild.status === 'None' && attackerBuild.item === 'Toxic Orb');
  const attackerHasParalysis = attackerBuild.status === 'Paralysis';
  const attackerHasStatus = attackerHasBurn || attackerHasPoison || attackerHasParalysis;

  const defenderHasBurn =
    defenderBuild.status === 'Burn' ||
    (defenderBuild.status === 'None' && defenderBuild.item === 'Flame Orb');
  const defenderHasPoison =
    defenderBuild.status === 'Poison' ||
    (defenderBuild.status === 'None' && defenderBuild.item === 'Toxic Orb');
  const defenderHasParalysis = defenderBuild.status === 'Paralysis';
  const defenderHasStatus = defenderHasBurn || defenderHasPoison || defenderHasParalysis;

  if (move.id === 'weatherball' && field.weather !== 'None') {
    baseBP = 100;
    if (field.weather === 'Sun') effectiveType = 'Fire';
    else if (field.weather === 'Rain') effectiveType = 'Water';
    else if (field.weather === 'Sand') effectiveType = 'Rock';
    else if (field.weather === 'Snow') effectiveType = 'Ice';
  } else if (move.id === 'risingvoltage' && field.terrain === 'Electric' && defenderGrounded) {
    baseBP = 140;
  } else if (move.id === 'expandingforce' && field.terrain === 'Psychic' && attackerGrounded) {
    baseBP = 120;
    moveIsSpread = true;
  } else if (move.id === 'grassyglide' && field.terrain === 'Grassy' && attackerGrounded) {
    priority = 1;
  } else if (
    attackerBuild.ability === 'Gale Wings' &&
    effectiveType === 'Flying' &&
    attackerCurrentHP === attackerMaxHP
  ) {
    priority += 1;
  } else if (move.id === 'acrobatics' && attackerBuild.item === '(No Item)') {
    baseBP = 110;
  } else if (move.id === 'facade' && attackerHasStatus) {
    baseBP = 140;
  } else if (move.id === 'venoshock' && defenderHasPoison) {
    baseBP = 130;
  } else if (move.id === 'barbbarrage' && defenderHasPoison) {
    baseBP = 120;
  } else if ((move.id === 'hex' || move.id === 'infernalparade') && defenderHasStatus) {
    baseBP = 130;
  }

  let ateBoost = false;
  if (attackerBuild.ability === 'Pixilate' && effectiveType === 'Normal') {
    effectiveType = 'Fairy';
    ateBoost = true;
  } else if (attackerBuild.ability === 'Aerilate' && effectiveType === 'Normal') {
    effectiveType = 'Flying';
    ateBoost = true;
  } else if (attackerBuild.ability === 'Refrigerate' && effectiveType === 'Normal') {
    effectiveType = 'Ice';
    ateBoost = true;
  } else if (attackerBuild.ability === 'Galvanize' && effectiveType === 'Normal') {
    effectiveType = 'Electric';
    ateBoost = true;
  } else if (attackerBuild.ability === 'Liquid Voice' && move.isSound) {
    effectiveType = 'Water';
  }

  let typeEffectiveness = getTypeEffectiveness(
    effectiveType,
    defenderSpecies.types,
    move.id,
    attackerBuild.ability
  );

  let immunityReason = '';
  if (effectiveType === 'Ground' && (defenderBuild.ability === 'Levitate' || defenderBuild.item === 'Air Balloon' || defenderBuild.ability === 'Earth Eater')) {
    typeEffectiveness = 0;
    immunityReason = `Immune (${defenderBuild.ability === 'Levitate' || defenderBuild.ability === 'Earth Eater' ? defenderBuild.ability : 'Air Balloon'})`;
  } else if (effectiveType === 'Electric' && (defenderBuild.ability === 'Lightning Rod' || defenderBuild.ability === 'Volt Absorb' || defenderBuild.ability === 'Motor Drive')) {
    typeEffectiveness = 0;
    immunityReason = `Immune (${defenderBuild.ability})`;
  } else if (effectiveType === 'Water' && (defenderBuild.ability === 'Water Absorb' || defenderBuild.ability === 'Storm Drain' || defenderBuild.ability === 'Dry Skin')) {
    typeEffectiveness = 0;
    immunityReason = `Immune (${defenderBuild.ability})`;
  } else if (effectiveType === 'Fire' && (defenderBuild.ability === 'Flash Fire' || defenderBuild.ability === 'Well-Baked Body')) {
    typeEffectiveness = 0;
    immunityReason = `Immune (${defenderBuild.ability})`;
  } else if (effectiveType === 'Grass' && defenderBuild.ability === 'Sap Sipper') {
    typeEffectiveness = 0;
    immunityReason = 'Immune (Sap Sipper)';
  } else if (priority > 0 && (defenderBuild.ability === 'Armor Tail' || defenderBuild.ability === 'Queenly Majesty' || defenderBuild.ability === 'Dazzling')) {
    typeEffectiveness = 0;
    immunityReason = `Blocked (${defenderBuild.ability})`;
  } else if (priority > 0 && field.terrain === 'Psychic' && defenderGrounded) {
    typeEffectiveness = 0;
    immunityReason = 'Blocked (Psychic Terrain)';
  }

  if (typeEffectiveness === 0) {
    return {
      moveName: move.name,
      effectiveType,
      category: move.category,
      effectiveBP: baseBP,
      isSpreadApplied: false,
      isCriticalHit: false,
      typeEffectiveness: 0,
      defenderMaxHP,
      defenderCurrentHP,
      rolls: Array(16).fill(0),
      lowRoll: 0,
      midRoll: 0,
      highRoll: 0,
      lowPercent: 0,
      midPercent: 0,
      highPercent: 0,
      koBadge: 'Immune',
      koDetail: immunityReason || 'Immune (0x)',
    };
  }

  const critBlocked =
    defenderBuild.ability === 'Shell Armor' || defenderBuild.ability === 'Battle Armor';
  const mercilessCrit =
    attackerBuild.ability === 'Merciless' && defenderHasPoison;
  const isCriticalHit =
    !critBlocked && Boolean(attackerSide.criticalHit || move.willCrit || mercilessCrit);

  let bpMod = 4096;
  const attackerItem = itemsMap.get(attackerBuild.item);
  const defenderItem = itemsMap.get(defenderBuild.item);
  const sheerForceActive =
    attackerBuild.ability === 'Sheer Force' && hasSheerForceBoost(move);

  const isPunchMove = PUNCHING_MOVE_IDS.has(move.id);
  const punchGloveBlocksContact = attackerBuild.item === 'Punching Glove' && isPunchMove;

  if (attackerBuild.ability === 'Technician' && baseBP <= 60) {
    bpMod = chainMod(bpMod, 6144);
  }
  if (ateBoost) {
    bpMod = chainMod(bpMod, 4915);
  }
  if (attackerBuild.ability === 'Tough Claws' && move.isContact && !punchGloveBlocksContact) {
    bpMod = chainMod(bpMod, 5325);
  }
  if (sheerForceActive) {
    bpMod = chainMod(bpMod, 5325);
  }
  if (
    attackerBuild.ability === 'Toxic Boost' &&
    move.category === 'Physical' &&
    attackerHasPoison
  ) {
    bpMod = chainMod(bpMod, 6144);
  }
  if (attackerBuild.ability === 'Sharpness' && SLICING_MOVE_IDS.has(move.id)) {
    bpMod = chainMod(bpMod, 6144);
  }
  if (attackerBuild.ability === 'Strong Jaw' && BITING_MOVE_IDS.has(move.id)) {
    bpMod = chainMod(bpMod, 6144);
  }
  if (attackerBuild.ability === 'Iron Fist' && isPunchMove) {
    bpMod = chainMod(bpMod, 4915);
  }
  if (attackerBuild.ability === 'Mega Launcher' && PULSE_MOVE_IDS.has(move.id)) {
    bpMod = chainMod(bpMod, 6144);
  }
  if (attackerBuild.ability === 'Reckless' && hasRecoilOrCrashBoost(move)) {
    bpMod = chainMod(bpMod, 4915);
  }
  if (
    attackerBuild.ability === 'Sand Force' &&
    field.weather === 'Sand' &&
    (effectiveType === 'Rock' || effectiveType === 'Ground' || effectiveType === 'Steel')
  ) {
    bpMod = chainMod(bpMod, 5325);
  }
  if (
    move.id === 'knockoff' &&
    defenderBuild.item &&
    defenderBuild.item !== '(No Item)' &&
    defenderSpecies.requiredItem !== defenderBuild.item
  ) {
    bpMod = chainMod(bpMod, 6144);
  }
  if (attackerSide.helpingHand) {
    bpMod = chainMod(bpMod, 6144);
  }
  if (attackerItem?.boostType === effectiveType) {
    bpMod = chainMod(bpMod, 4915);
  }
  if (attackerBuild.item === 'Muscle Band' && move.category === 'Physical') {
    bpMod = chainMod(bpMod, 4505);
  }
  if (attackerBuild.item === 'Wise Glasses' && move.category === 'Special') {
    bpMod = chainMod(bpMod, 4505);
  }
  if (punchGloveBlocksContact) {
    bpMod = chainMod(bpMod, 4506);
  }

  if (field.terrain === 'Electric' && attackerGrounded && effectiveType === 'Electric') {
    bpMod = chainMod(bpMod, 5325);
  } else if (field.terrain === 'Grassy' && attackerGrounded && effectiveType === 'Grass') {
    bpMod = chainMod(bpMod, 5325);
  } else if (field.terrain === 'Psychic' && attackerGrounded && effectiveType === 'Psychic') {
    bpMod = chainMod(bpMod, 5325);
  }

  if (field.terrain === 'Grassy' && defenderGrounded && (move.id === 'earthquake' || move.id === 'bulldoze')) {
    bpMod = chainMod(bpMod, 2048);
  }
  if (field.terrain === 'Misty' && defenderGrounded && effectiveType === 'Dragon') {
    bpMod = chainMod(bpMod, 2048);
  }

  const effectiveBP = Math.max(1, pokeRound((baseBP * bpMod) / 4096));

  const atkStatKey = move.offensiveStat ?? (move.category === 'Physical' ? 'atk' : 'spa');
  const rawAtk = calcActualStat(
    attackerSpecies.baseStats[atkStatKey],
    attackerBuild.sp[atkStatKey],
    atkStatKey,
    attackerBuild.nature
  );
  const atkStage =
    defenderBuild.ability === 'Unaware'
      ? 0
      : isCriticalHit && attackerBuild.stages[atkStatKey] < 0
      ? 0
      : attackerBuild.stages[atkStatKey];
  let effectiveAtk = applyStatStage(rawAtk, atkStage);

  let atkMod = 4096;
  if (
    move.category === 'Physical' &&
    (attackerBuild.ability === 'Huge Power' || attackerBuild.ability === 'Pure Power')
  ) {
    atkMod = chainMod(atkMod, 8192);
  }
  if (attackerBuild.ability === 'Slow Start' && atkStatKey === 'atk') {
    atkMod = chainMod(atkMod, 2048);
  }
  if (attackerBuild.ability === 'Transistor' && effectiveType === 'Electric') {
    atkMod = chainMod(atkMod, 5325);
  }
  if (attackerBuild.ability === "Dragon's Maw" && effectiveType === 'Dragon') {
    atkMod = chainMod(atkMod, 6144);
  }
  if (
    move.category === 'Physical' &&
    attackerBuild.ability === 'Guts' &&
    attackerHasStatus
  ) {
    atkMod = chainMod(atkMod, 6144);
  }
  if (
    defenderBuild.ability === 'Tablets of Ruin' &&
    attackerBuild.ability !== 'Tablets of Ruin' &&
    atkStatKey === 'atk'
  ) {
    atkMod = chainMod(atkMod, 3072);
  }
  if (
    defenderBuild.ability === 'Vessel of Ruin' &&
    attackerBuild.ability !== 'Vessel of Ruin' &&
    atkStatKey === 'spa'
  ) {
    atkMod = chainMod(atkMod, 3072);
  }

  const inPinchRange = attackerCurrentHP <= Math.floor(attackerMaxHP / 3);
  if (inPinchRange) {
    if (
      (attackerBuild.ability === 'Blaze' && effectiveType === 'Fire') ||
      (attackerBuild.ability === 'Torrent' && effectiveType === 'Water') ||
      (attackerBuild.ability === 'Overgrow' && effectiveType === 'Grass') ||
      (attackerBuild.ability === 'Swarm' && effectiveType === 'Bug')
    ) {
      atkMod = chainMod(atkMod, 6144);
    }
  }

  if (
    attackerBuild.ability === 'Defeatist' &&
    attackerCurrentHP * 2 <= attackerMaxHP
  ) {
    atkMod = chainMod(atkMod, 2048);
  }

  if (
    move.category === 'Special' &&
    attackerBuild.ability === 'Solar Power' &&
    field.weather === 'Sun'
  ) {
    atkMod = chainMod(atkMod, 6144);
  }
  if (
    defenderBuild.ability === 'Thick Fat' &&
    (effectiveType === 'Fire' || effectiveType === 'Ice')
  ) {
    atkMod = chainMod(atkMod, 2048);
  }
  if (move.category === 'Physical' && attackerBuild.item === 'Choice Band') {
    atkMod = chainMod(atkMod, 6144);
  }
  if (move.category === 'Special' && attackerBuild.item === 'Choice Specs') {
    atkMod = chainMod(atkMod, 6144);
  }
  if (
    attackerBuild.item === 'Light Ball' &&
    (attackerSpecies.id === 'pikachu' || attackerSpecies.baseSpecies === 'Pikachu')
  ) {
    atkMod = chainMod(atkMod, 8192);
  }
  if (
    attackerBuild.item === 'Thick Club' &&
    move.category === 'Physical' &&
    (attackerSpecies.id.startsWith('marowak') || attackerSpecies.id.startsWith('cubone'))
  ) {
    atkMod = chainMod(atkMod, 8192);
  }
  effectiveAtk = Math.max(1, pokeRound((effectiveAtk * atkMod) / 4096));

  const defStatKey = move.defensiveStat ?? (move.category === 'Physical' ? 'def' : 'spd');
  const rawDef = calcActualStat(
    defenderSpecies.baseStats[defStatKey],
    defenderBuild.sp[defStatKey],
    defStatKey,
    defenderBuild.nature
  );
  let defStage =
    move.ignoresDefStages || attackerBuild.ability === 'Unaware'
      ? 0
      : defenderBuild.stages[defStatKey];
  if (isCriticalHit && defStage > 0) defStage = 0;
  let effectiveDef = applyStatStage(rawDef, defStage);

  if (field.weather === 'Sand' && defStatKey === 'spd' && defenderSpecies.types.includes('Rock')) {
    effectiveDef = Math.floor(effectiveDef * 1.5);
  } else if (
    field.weather === 'Snow' &&
    defStatKey === 'def' &&
    defenderSpecies.types.includes('Ice')
  ) {
    effectiveDef = Math.floor(effectiveDef * 1.5);
  }

  let defMod = 4096;
  if (defStatKey === 'def' && defenderBuild.ability === 'Fur Coat') {
    defMod = chainMod(defMod, 8192);
  }
  if (
    defStatKey === 'def' &&
    defenderBuild.ability === 'Marvel Scale' &&
    defenderHasStatus
  ) {
    defMod = chainMod(defMod, 6144);
  }
  if (
    attackerBuild.ability === 'Sword of Ruin' &&
    defenderBuild.ability !== 'Sword of Ruin' &&
    defStatKey === 'def'
  ) {
    defMod = chainMod(defMod, 3072);
  }
  if (
    attackerBuild.ability === 'Beads of Ruin' &&
    defenderBuild.ability !== 'Beads of Ruin' &&
    defStatKey === 'spd'
  ) {
    defMod = chainMod(defMod, 3072);
  }
  if (defStatKey === 'spd' && defenderBuild.item === 'Assault Vest') {
    defMod = chainMod(defMod, 6144);
  }
  if (defenderBuild.item === 'Eviolite' && defenderSpecies.notFullyEvolved) {
    defMod = chainMod(defMod, 6144);
  }
  effectiveDef = Math.max(1, pokeRound((effectiveDef * defMod) / 4096));

  let baseDamage = Math.floor(
    Math.floor((22 * effectiveBP * effectiveAtk) / effectiveDef) / 50
  ) + 2;

  const isSpreadApplied = moveIsSpread && attackerSide.isDoubles;
  if (isSpreadApplied) {
    baseDamage = pokeRound((baseDamage * 3072) / 4096);
  }

  if (field.weather === 'Sun') {
    if (effectiveType === 'Fire') baseDamage = pokeRound((baseDamage * 6144) / 4096);
    else if (effectiveType === 'Water') baseDamage = pokeRound((baseDamage * 2048) / 4096);
  } else if (field.weather === 'Rain') {
    if (effectiveType === 'Water') baseDamage = pokeRound((baseDamage * 6144) / 4096);
    else if (effectiveType === 'Fire') baseDamage = pokeRound((baseDamage * 2048) / 4096);
  }

  if (isCriticalHit) {
    baseDamage = pokeRound((baseDamage * 6144) / 4096);
  }

  const hasStab = attackerSpecies.types.includes(effectiveType);
  const stabMod = hasStab
    ? attackerBuild.ability === 'Adaptability'
      ? 8192
      : 6144
    : 4096;

  const isBurnedPhysical =
    attackerHasBurn &&
    move.category === 'Physical' &&
    attackerBuild.ability !== 'Guts' &&
    move.id !== 'facade';

  let finalMod = 4096;
  const defenderUsesDoublesScreens = Boolean(
    defenderSide.isDoubles || defenderSide.autoSingleFromMove
  );
  if (!isCriticalHit) {
    if (
      move.category === 'Physical' &&
      (defenderSide.reflect || defenderSide.auroraVeil)
    ) {
      finalMod = chainMod(finalMod, defenderUsesDoublesScreens ? 2732 : 2048);
    } else if (
      move.category === 'Special' &&
      (defenderSide.lightScreen || defenderSide.auroraVeil)
    ) {
      finalMod = chainMod(finalMod, defenderUsesDoublesScreens ? 2732 : 2048);
    }
  }

  if (
    (defenderBuild.ability === 'Multiscale' ||
      defenderBuild.ability === 'Shadow Shield') &&
    defenderCurrentHP === defenderMaxHP
  ) {
    finalMod = chainMod(finalMod, 2048);
  }
  if (move.category === 'Special' && defenderBuild.ability === 'Ice Scales') {
    finalMod = chainMod(finalMod, 2048);
  }
  if (
    typeEffectiveness > 1 &&
    (defenderBuild.ability === 'Filter' ||
      defenderBuild.ability === 'Solid Rock' ||
      defenderBuild.ability === 'Prism Armor')
  ) {
    finalMod = chainMod(finalMod, 3072);
  }
  if (typeEffectiveness < 1 && attackerBuild.ability === 'Tinted Lens') {
    finalMod = chainMod(finalMod, 8192);
  }
  if (isCriticalHit && attackerBuild.ability === 'Sniper') {
    finalMod = chainMod(finalMod, 6144);
  }
  if (typeEffectiveness > 1 && attackerBuild.ability === 'Neuroforce') {
    finalMod = chainMod(finalMod, 5120);
  }
  if (attackerBuild.item === 'Expert Belt' && typeEffectiveness > 1) {
    finalMod = chainMod(finalMod, 4915);
  }
  if (attackerBuild.item === 'Life Orb') {
    finalMod = chainMod(finalMod, 5324);
  }
  if (typeEffectiveness > 1 && defenderItem?.resistType === effectiveType) {
    finalMod = chainMod(finalMod, 2048);
  }

  const rolls: number[] = [];
  const hitCount = move.hits ?? 1;

  for (let r = 85; r <= 100; r++) {
    let d = Math.floor((baseDamage * r) / 100);
    if (stabMod !== 4096) d = pokeRound((d * stabMod) / 4096);
    d = Math.floor(d * typeEffectiveness);
    if (isBurnedPhysical) d = pokeRound((d * 2048) / 4096);
    if (finalMod !== 4096) d = pokeRound((d * finalMod) / 4096);
    d = Math.max(1, d);

    if (hitCount > 1) {
      d *= hitCount;
    } else if (attackerBuild.ability === 'Parental Bond' && !moveIsSpread) {
      d += Math.max(1, Math.floor(d * 0.25));
    }

    rolls.push(d);
  }

  const lowRoll = rolls[0];
  const midRoll = rolls[7];
  const highRoll = rolls[15];

  const lowPercent = Number(((lowRoll / defenderMaxHP) * 100).toFixed(1));
  const midPercent = Number(((midRoll / defenderMaxHP) * 100).toFixed(1));
  const highPercent = Number(((highRoll / defenderMaxHP) * 100).toFixed(1));

  // Damage % stays relative to defenderMaxHP, while KO odds evaluate against defenderCurrentHP.
  const ohkoCount = rolls.filter((d) => d >= defenderCurrentHP).length;
  let koBadge: MoveCalcResult['koBadge'] = '4HKO+';
  let koDetail = '4HKO+';

  if (ohkoCount === 16) {
    koBadge = 'OHKO';
    koDetail = 'Guaranteed OHKO';
  } else if (ohkoCount > 0) {
    const pct = Math.round((ohkoCount / 16) * 1000) / 10;
    koBadge = 'Possible OHKO';
    koDetail = `${pct}% OHKO (${ohkoCount}/16)`;
  } else if (lowRoll * 2 >= defenderCurrentHP) {
    koBadge = '2HKO';
    koDetail = 'Guaranteed 2HKO';
  } else if (highRoll * 2 >= defenderCurrentHP) {
    let twoHitKOs = 0;
    for (const r1 of rolls) {
      for (const r2 of rolls) {
        if (r1 + r2 >= defenderCurrentHP) twoHitKOs++;
      }
    }
    const pct = Math.round((twoHitKOs / 256) * 1000) / 10;
    koBadge = 'Possible 2HKO';
    koDetail = `${pct}% 2HKO`;
  } else if (highRoll * 3 >= defenderCurrentHP) {
    koBadge = '3HKO';
    koDetail = lowRoll * 3 >= defenderCurrentHP ? 'Guaranteed 3HKO' : 'Possible 3HKO';
  } else if (highRoll > 0) {
    const minHits = Math.ceil(defenderCurrentHP / highRoll);
    const maxHits = Math.ceil(defenderCurrentHP / Math.max(1, lowRoll));
    koBadge = '4HKO+';
    koDetail =
      minHits === maxHits ? `Guaranteed ${minHits}HKO` : `Possible ${minHits}HKO`;
  }

  return {
    moveName: move.name,
    effectiveType,
    category: move.category,
    effectiveBP,
    isSpreadApplied,
    isCriticalHit,
    typeEffectiveness,
    defenderMaxHP,
    defenderCurrentHP,
    rolls,
    lowRoll,
    midRoll,
    highRoll,
    lowPercent,
    midPercent,
    highPercent,
    koBadge,
    koDetail,
  };
}
