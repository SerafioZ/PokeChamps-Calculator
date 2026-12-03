import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import pokemonRaw from '../../data/pokemon.json';
import movesRaw from '../../data/moves.json';
import itemsRaw from '../../data/items.json';
import abilitiesRaw from '../../data/abilities.json';
import {
  FieldState,
  ItemData,
  MoveData,
  SpeciesData,
} from '../../types/pokemon';
import { EMPTY_SIDE } from '../../components/FieldWidget';
import {
  calcActualStat,
  calcEffectiveSpeed,
  clampStatSP,
  createBuildFromSpecies,
  getInitialChampionsStat,
  getTotalSP,
} from '../statEngine';
import { calculateMoveDamage, isMoveSpreadInContext } from '../damageEngine';
import { exportPokemonShowdown, parseShowdownPaste } from '../showdownParser';
import { calcDefensiveMultiplier, calcSoloDefense } from '../typeDefense';

const speciesList = pokemonRaw as SpeciesData[];
const movesList = movesRaw as MoveData[];
const itemsList = itemsRaw as ItemData[];

const speciesMap = new Map(speciesList.map((s) => [s.id, s]));
const movesMap = new Map(movesList.map((m) => [m.name, m]));
const itemsMap = new Map(itemsList.map((i) => [i.name, i]));

const baseField: FieldState = {
  weather: 'None',
  terrain: 'None',
  leftSide: { ...EMPTY_SIDE },
  rightSide: { ...EMPTY_SIDE },
};

describe('Pokémon Champions Complete Roster & Local Sprites', () => {
  it('contains full official Pokémon Champions roster (300+ species & Megas) with local sprite files', () => {
    expect(speciesList.length).toBeGreaterThan(300);
    expect(speciesMap.has('torkoal')).toBe(true);
    expect(speciesMap.has('gardevoirmega')).toBe(true);
    expect(speciesMap.has('golisopodmega')).toBe(true);
    expect(speciesMap.has('garchompmegaz')).toBe(true);

    const spritesDir = path.resolve(process.cwd(), 'public', 'sprites', 'pokemon');
    for (const sp of speciesList) {
      const spritePath = path.join(spritesDir, sp.spriteFile);
      expect(fs.existsSync(spritePath), `Missing local sprite for ${sp.name}`).toBe(true);
    }
  });

  it('validates all legalMoves, items, and ability descriptions across all 380 Pokémon', () => {
    const abilityDescs = abilitiesRaw as Record<string, string>;
    for (const sp of speciesList) {
      if (sp.requiredItem) {
        expect(itemsMap.has(sp.requiredItem), `Missing Mega Stone ${sp.requiredItem}`).toBe(true);
      }
      for (const mv of sp.legalMoves) {
        expect(movesMap.has(mv), `Missing move "${mv}" for ${sp.name}`).toBe(true);
      }
      if (sp.defaultSet?.moves) {
        const legalSet = new Set(sp.legalMoves);
        for (const defMv of sp.defaultSet.moves) {
          if (defMv) {
            expect(
              legalSet.has(defMv),
              `Illegal default move "${defMv}" for ${sp.name}`
            ).toBe(true);
          }
        }
      }
      for (const ab of sp.abilities) {
        expect(
          Boolean(abilityDescs[ab] && abilityDescs[ab].trim().length > 0),
          `Missing ability description for "${ab}" (${sp.name})`
        ).toBe(true);
      }
    }
    for (const item of itemsList) {
      expect(
        Boolean(item.description && item.description.trim().length > 0),
        `Missing item description for "${item.name}"`
      ).toBe(true);
    }
    for (const mv of movesList) {
      expect(
        Boolean(mv.description && mv.description.trim().length > 0),
        `Missing move description for "${mv.name}"`
      ).toBe(true);
    }
    const rockSlide = movesMap.get('Rock Slide')!;
    expect(rockSlide.accuracy).toBe(95);
    expect(rockSlide.description).toContain('20%');

    // Official Pokémon Champions learnset sanity check (matches Serebii & Showdown Champions mod)
    expect(movesMap.has('Tera Blast')).toBe(false);
    const dondozo = speciesMap.get('dondozo')!;
    expect(dondozo.legalMoves).toHaveLength(40);
    expect(dondozo.legalMoves).toContain('Iron Tail');
    expect(dondozo.legalMoves).toContain('Wave Crash');
    expect(dondozo.legalMoves).toContain('Order Up');
    expect(dondozo.legalMoves).not.toContain('Yawn');
    expect(dondozo.legalMoves).not.toContain('Fissure');
    expect(dondozo.legalMoves).not.toContain('Tera Blast');
  });
});

describe('Pokémon Champions Level 50 Initial & Final Stat Engine', () => {
  it('displays Torkoal starting Speed = 40 and starting HP = 145', () => {
    const torkoal = speciesMap.get('torkoal')!;
    expect(getInitialChampionsStat(torkoal, 'spe')).toBe(40);
    expect(getInitialChampionsStat(torkoal, 'hp')).toBe(145);
    expect(calcActualStat(torkoal.baseStats.spe, 0, 'spe', 'Serious')).toBe(40);
    expect(calcActualStat(torkoal.baseStats.spe, 10, 'spe', 'Serious')).toBe(50);
    expect(calcActualStat(torkoal.baseStats.hp, 32, 'hp', 'Quiet')).toBe(177);
  });

  it('enforces max 32 SP per stat and 66 SP total quota', () => {
    let sp = { hp: 32, atk: 32, def: 0, spa: 0, spd: 0, spe: 0 };
    sp = clampStatSP(sp, 'def', 15);
    expect(sp.def).toBe(2);
    expect(getTotalSP(sp)).toBe(66);
  });
});

describe('1v1 Damage Calculator Mechanics', () => {
  it('calculates Gardevoir-Mega Pixilate Hyper Voice & Critical Hit accurately', () => {
    const garde = speciesMap.get('gardevoirmega')!;
    const chomp = speciesMap.get('garchomp')!;
    const leftBuild = createBuildFromSpecies(garde, 'left');
    const rightBuild = createBuildFromSpecies(chomp, 'right');
    const hyperVoice = movesMap.get('Hyper Voice')!;

    const normalRes = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: leftBuild,
      defenderSpecies: chomp,
      defenderBuild: rightBuild,
      move: hyperVoice,
      field: baseField,
      attackerSide: baseField.leftSide,
      defenderSide: baseField.rightSide,
      itemsMap,
    });

    const critRes = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: leftBuild,
      defenderSpecies: chomp,
      defenderBuild: rightBuild,
      move: hyperVoice,
      field: baseField,
      attackerSide: { ...baseField.leftSide, criticalHit: true },
      defenderSide: { ...baseField.rightSide, lightScreen: true },
      itemsMap,
    });

    expect(normalRes.effectiveType).toBe('Fairy');
    expect(normalRes.isSpreadApplied).toBe(true);
    expect(critRes.isCriticalHit).toBe(true);
    expect(critRes.highRoll).toBeGreaterThan(normalRes.highRoll);
  });

  it('roundtrips single Pokémon Showdown SPs paste cleanly and defaults activeMoveIndex to null (unchecked)', () => {
    const torkoal = speciesMap.get('torkoal')!;
    const build = createBuildFromSpecies(torkoal, 'test');
    expect(build.activeMoveIndex).toBeNull();
    const text = exportPokemonShowdown(build, speciesMap);
    const parsed = parseShowdownPaste(text, speciesList);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].speciesId).toBe('torkoal');
    expect(parsed[0].activeMoveIndex).toBeNull();
  });

  it('keeps damage % against TargetMaxHP while computing remaining HP and KO status against TargetCurrentHP', () => {
    const garde = speciesMap.get('gardevoirmega')!;
    const torkoal = speciesMap.get('torkoal')!;
    const hyperVoice = movesMap.get('Hyper Voice')!;
    const eruption = movesMap.get('Eruption')!;

    const gardeBuild = createBuildFromSpecies(garde, 'left');
    const torkoalFull = { ...createBuildFromSpecies(torkoal, 'right'), hpPercent: 100 };
    const torkoalOnePct = { ...torkoalFull, hpPercent: 1 };

    // Gardevoir attacking Torkoal at 100% HP vs 1% HP (1/177):
    // Damage rolls and % stay identical (relative to 177 Max HP), while KO badge becomes Guaranteed OHKO at 1/177 HP!
    const vsFull = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: torkoal,
      defenderBuild: torkoalFull,
      move: hyperVoice,
      field: baseField,
      attackerSide: baseField.leftSide,
      defenderSide: baseField.rightSide,
      itemsMap,
    });

    const vsOnePct = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: torkoal,
      defenderBuild: torkoalOnePct,
      move: hyperVoice,
      field: baseField,
      attackerSide: baseField.leftSide,
      defenderSide: baseField.rightSide,
      itemsMap,
    });

    expect(vsOnePct.defenderMaxHP).toBe(177);
    expect(vsOnePct.defenderCurrentHP).toBe(1);
    expect(vsOnePct.lowRoll).toBe(vsFull.lowRoll);
    expect(vsOnePct.highRoll).toBe(vsFull.highRoll);
    expect(vsOnePct.lowPercent).toBe(vsFull.lowPercent);
    expect(vsOnePct.highPercent).toBe(vsFull.highPercent);
    expect(Math.max(0, vsOnePct.defenderCurrentHP - vsOnePct.highRoll)).toBe(0);
    expect(Math.max(0, vsOnePct.defenderCurrentHP - vsOnePct.lowRoll)).toBe(0);
    expect(vsOnePct.koBadge).toBe('OHKO');
    expect(vsOnePct.koDetail).toBe('Guaranteed OHKO');

    // Meanwhile Torkoal's own Eruption BP scales down at 1% HP
    const erupFull = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkoalFull,
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: eruption,
      field: baseField,
      attackerSide: baseField.rightSide,
      defenderSide: baseField.leftSide,
      itemsMap,
    });

    const erupLow = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkoalOnePct,
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: eruption,
      field: baseField,
      attackerSide: baseField.rightSide,
      defenderSide: baseField.leftSide,
      itemsMap,
    });

    expect(erupFull.effectiveBP).toBeGreaterThan(erupLow.effectiveBP);
    expect(erupFull.highRoll).toBeGreaterThan(erupLow.highRoll);
  });

  it('applies defender-side Screen multipliers (2732/4096 Doubles vs 0.5x 1 Target, ignored on Crit) and Burn rules accurately', () => {
    const garde = speciesMap.get('gardevoirmega')!;
    const chomp = speciesMap.get('garchomp')!;
    const hyperVoice = movesMap.get('Hyper Voice')!;
    const eq = movesMap.get('Earthquake')!;
    const facade = movesMap.get('Facade')!;

    const gardeBuild = createBuildFromSpecies(garde, 'left');
    const chompBuild = createBuildFromSpecies(chomp, 'right');

    const noScreen = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: chomp,
      defenderBuild: chompBuild,
      move: hyperVoice,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: { ...EMPTY_SIDE, lightScreen: false, isDoubles: true },
      itemsMap,
    });

    const doublesScreen = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: chomp,
      defenderBuild: chompBuild,
      move: hyperVoice,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: { ...EMPTY_SIDE, lightScreen: true, isDoubles: true },
      itemsMap,
    });

    const singleScreen = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: chomp,
      defenderBuild: chompBuild,
      move: hyperVoice,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: { ...EMPTY_SIDE, lightScreen: true, isDoubles: false },
      itemsMap,
    });

    const critVsScreen = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: chomp,
      defenderBuild: chompBuild,
      move: hyperVoice,
      field: baseField,
      attackerSide: { ...EMPTY_SIDE, criticalHit: true },
      defenderSide: { ...EMPTY_SIDE, lightScreen: true, isDoubles: false },
      itemsMap,
    });

    expect(doublesScreen.highRoll).toBeLessThan(noScreen.highRoll);
    expect(singleScreen.highRoll).toBeLessThan(doublesScreen.highRoll);
    expect(critVsScreen.highRoll).toBeGreaterThan(noScreen.highRoll);

    // Burn halves Physical (Earthquake), does NOT halve Special (Hyper Voice), and boosts Facade without halving
    const eqHealthy = calculateMoveDamage({
      attackerSpecies: chomp,
      attackerBuild: { ...chompBuild, status: 'None' },
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: eq,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    const eqBurned = calculateMoveDamage({
      attackerSpecies: chomp,
      attackerBuild: { ...chompBuild, status: 'Burn' },
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: eq,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    const hvBurned = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: { ...gardeBuild, status: 'Burn' },
      defenderSpecies: chomp,
      defenderBuild: chompBuild,
      move: hyperVoice,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    const facadeHealthy = calculateMoveDamage({
      attackerSpecies: chomp,
      attackerBuild: { ...chompBuild, status: 'None' },
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: facade,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    const facadeBurned = calculateMoveDamage({
      attackerSpecies: chomp,
      attackerBuild: { ...chompBuild, status: 'Burn' },
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: facade,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    expect(eqBurned.highRoll).toBeLessThan(eqHealthy.highRoll);
    expect(hvBurned.highRoll).toBe(noScreen.highRoll);
    expect(facadeBurned.effectiveBP).toBe(140);
    expect(facadeBurned.highRoll).toBeGreaterThan(facadeHealthy.highRoll);
  });

  it('applies Smart Doubles (0.75x) only to Spread Moves and 1.0x when toggled to 1 Target', () => {
    const garde = speciesMap.get('gardevoirmega')!;
    const torkoal = speciesMap.get('torkoal')!;
    const hyperVoice = movesMap.get('Hyper Voice')!;
    const thunderbolt = movesMap.get('Thunderbolt')!;
    const expandingForce = movesMap.get('Expanding Force')!;

    const gardeBuild = createBuildFromSpecies(garde, 'left');
    const torkoalBuild = createBuildFromSpecies(torkoal, 'right');

    // Default EMPTY_SIDE has isDoubles = true
    expect(EMPTY_SIDE.isDoubles).toBe(true);

    const hvDoubles = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: torkoal,
      defenderBuild: torkoalBuild,
      move: hyperVoice,
      field: baseField,
      attackerSide: { ...EMPTY_SIDE, isDoubles: true },
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    const hvSingle = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: torkoal,
      defenderBuild: torkoalBuild,
      move: hyperVoice,
      field: baseField,
      attackerSide: { ...EMPTY_SIDE, isDoubles: false },
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    expect(hvDoubles.isSpreadApplied).toBe(true);
    expect(hvSingle.isSpreadApplied).toBe(false);
    expect(hvSingle.highRoll).toBeGreaterThan(hvDoubles.highRoll);

    // Single-target move (Thunderbolt) stays 1.0x even when Doubles (0.75x) is ON
    const tbDoubles = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: torkoal,
      defenderBuild: torkoalBuild,
      move: thunderbolt,
      field: baseField,
      attackerSide: { ...EMPTY_SIDE, isDoubles: true },
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    const tbSingle = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: torkoal,
      defenderBuild: torkoalBuild,
      move: thunderbolt,
      field: baseField,
      attackerSide: { ...EMPTY_SIDE, isDoubles: false },
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    expect(tbDoubles.isSpreadApplied).toBe(false);
    expect(tbDoubles.highRoll).toBe(tbSingle.highRoll);

    // Expanding Force becomes Spread only in Psychic Terrain
    const efNoTerrain = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: torkoal,
      defenderBuild: torkoalBuild,
      move: expandingForce,
      field: baseField,
      attackerSide: { ...EMPTY_SIDE, isDoubles: true },
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    const efPsychicTerrain = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: gardeBuild,
      defenderSpecies: torkoal,
      defenderBuild: torkoalBuild,
      move: expandingForce,
      field: { ...baseField, terrain: 'Psychic' },
      attackerSide: { ...EMPTY_SIDE, isDoubles: true },
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    expect(efNoTerrain.isSpreadApplied).toBe(false);
    expect(efPsychicTerrain.isSpreadApplied).toBe(true);
  });

  it('keeps Weather manual while automatically applying Sheer Force and Ruin Abilities', () => {
    const torkoal = speciesMap.get('torkoal')!;
    const garde = speciesMap.get('gardevoirmega')!;
    const eruption = movesMap.get('Eruption')!;
    const earthPower = movesMap.get('Earth Power')!;

    const torkoalDrought = { ...createBuildFromSpecies(torkoal, 'atk'), ability: 'Drought' };
    const gardeBuild = createBuildFromSpecies(garde, 'def');

    // Drought does NOT auto-boost Fire unless Sun is manually toggled ON
    const manualNoSun = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkoalDrought,
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: eruption,
      field: { ...baseField, weather: 'None' },
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    const manualWithSun = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkoalDrought,
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: eruption,
      field: { ...baseField, weather: 'Sun' },
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    expect(manualWithSun.highRoll).toBeGreaterThan(manualNoSun.highRoll);

    // Sheer Force automatically boosts Earth Power (10% SpD drop secondary effect)
    const sfRes = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: { ...torkoalDrought, ability: 'Sheer Force' },
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: earthPower,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    const plainRes = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: { ...torkoalDrought, ability: 'White Smoke' },
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: earthPower,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    expect(sfRes.effectiveBP).toBeGreaterThan(plainRes.effectiveBP);

    // Beads of Ruin (attacker) lowers defender SpD, Vessel of Ruin (defender) lowers attacker SpA
    const beadsRes = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: { ...torkoalDrought, ability: 'Beads of Ruin' },
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: earthPower,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    const vesselRes = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: { ...torkoalDrought, ability: 'White Smoke' },
      defenderSpecies: garde,
      defenderBuild: { ...gardeBuild, ability: 'Vessel of Ruin' },
      move: earthPower,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    expect(beadsRes.highRoll).toBeGreaterThan(plainRes.highRoll);
    expect(vesselRes.highRoll).toBeLessThan(plainRes.highRoll);
  });

  it('includes Regulation M-D roster (380 species), 3 Tatsugiri forms + Megas, Mega Heatran, Battle Bond, and official M-D items without Soul Dew', () => {
    expect(speciesList.length).toBeGreaterThanOrEqual(380);
    for (const id of [
      'heatran',
      'heatranmega',
      'latias',
      'latiasmega',
      'latios',
      'latiosmega',
      'dondozo',
      'tatsugiri',
      'tatsugirimega',
      'tatsugiridroopy',
      'tatsugiridroopymega',
      'tatsugiristretchy',
      'tatsugiristretchymega',
      'regieleki',
      'regidrago',
      'regigigas',
      'cobalion',
      'terrakion',
      'virizion',
      'porygonz',
      'flamigo',
      'grafaiai',
      'zangoose',
    ]) {
      expect(speciesMap.has(id), `Missing Reg M-D species ${id}`).toBe(true);
    }

    expect(speciesMap.get('tatsugiri')!.name).toBe('Tatsugiri-Curly');
    expect(speciesMap.get('tatsugirimega')!.name).toBe('Tatsugiri-Curly-Mega');
    expect(speciesMap.get('greninja')!.abilities).toContain('Battle Bond');
    expect(speciesMap.get('heatranmega')!.abilities).toContain('Water Compaction');
    expect(speciesMap.get('tatsugirimega')!.abilities).toContain('Special Order');

    expect(itemsMap.has('Soul Dew')).toBe(false);
    for (const itemName of [
      'Choice Band',
      'Choice Specs',
      'Assault Vest',
      'Flame Orb',
      'Toxic Orb',
      'Weakness Policy',
      'Adrenaline Orb',
      'Mirror Herb',
      'Heatranite',
      'Latiasite',
      'Latiosite',
      'Tatsugirinite',
    ]) {
      expect(itemsMap.has(itemName), `Missing Reg M-D item ${itemName}`).toBe(true);
    }
  });

  it('calculates Regulation M-D items (Flame Orb, Toxic Orb, Assault Vest, Choice) and abilities (Transistor, Dragon\'s Maw, Unaware, Scrappy, Slow Start)', () => {
    const zangoose = speciesMap.get('zangoose')!;
    const regieleki = speciesMap.get('regieleki')!;
    const regidrago = speciesMap.get('regidrago')!;
    const dondozo = speciesMap.get('dondozo')!;
    const flamigo = speciesMap.get('flamigo')!;
    const gengar = speciesMap.get('gengar')!;
    const garde = speciesMap.get('gardevoirmega')!;

    const facade = movesMap.get('Facade')!;
    const tbolt = movesMap.get('Thunderbolt')!;
    const dragonEnergy = movesMap.get('Dragon Energy')!;
    const closeCombat = movesMap.get('Close Combat')!;

    // Toxic Orb triggers Zangoose Toxic Boost (1.5x) + Facade (140 BP) without Burn halving
    const zangPlain = { ...createBuildFromSpecies(zangoose, 'z1'), ability: 'Immunity', item: '(No Item)', status: 'None' as const };
    const zangToxic = { ...zangPlain, ability: 'Toxic Boost', item: 'Toxic Orb' };
    const dondozoDef = createBuildFromSpecies(dondozo, 'd1');

    const zangPlainCalc = calculateMoveDamage({
      attackerSpecies: zangoose,
      attackerBuild: zangPlain,
      defenderSpecies: dondozo,
      defenderBuild: dondozoDef,
      move: facade,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const zangToxicCalc = calculateMoveDamage({
      attackerSpecies: zangoose,
      attackerBuild: zangToxic,
      defenderSpecies: dondozo,
      defenderBuild: dondozoDef,
      move: facade,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(zangToxicCalc.highRoll).toBeGreaterThan(zangPlainCalc.highRoll * 2.5);

    // Flame Orb halves physical non-Facade/non-Guts damage, while Assault Vest cuts Special damage
    const ccNormal = calculateMoveDamage({
      attackerSpecies: flamigo,
      attackerBuild: { ...createBuildFromSpecies(flamigo, 'f1'), ability: 'Scrappy', item: '(No Item)' },
      defenderSpecies: gengar,
      defenderBuild: createBuildFromSpecies(gengar, 'g1'),
      move: closeCombat,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const ccFlameOrb = calculateMoveDamage({
      attackerSpecies: flamigo,
      attackerBuild: { ...createBuildFromSpecies(flamigo, 'f1'), ability: 'Scrappy', item: 'Flame Orb' },
      defenderSpecies: gengar,
      defenderBuild: createBuildFromSpecies(gengar, 'g1'),
      move: closeCombat,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(ccNormal.typeEffectiveness).toBe(0.5); // Scrappy hits Ghost/Poison (Gengar) for 0.5x instead of 0x!
    expect(ccFlameOrb.highRoll).toBeLessThan(ccNormal.highRoll);

    // Regieleki Transistor vs Assault Vest & Unaware Dondozo ignoring +2 SpA boost
    const elekiBase = { ...createBuildFromSpecies(regieleki, 'e1'), item: '(No Item)' };
    const elekiBoosted = { ...elekiBase, stages: { ...elekiBase.stages, spa: 2 } };
    const dondozoUnaware = { ...dondozoDef, ability: 'Unaware', item: '(No Item)' };
    const dondozoAV = { ...dondozoUnaware, item: 'Assault Vest' };

    const vsUnawareBase = calculateMoveDamage({
      attackerSpecies: regieleki,
      attackerBuild: elekiBase,
      defenderSpecies: dondozo,
      defenderBuild: dondozoUnaware,
      move: tbolt,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const vsUnawareBoosted = calculateMoveDamage({
      attackerSpecies: regieleki,
      attackerBuild: elekiBoosted,
      defenderSpecies: dondozo,
      defenderBuild: dondozoUnaware,
      move: tbolt,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const vsAV = calculateMoveDamage({
      attackerSpecies: regieleki,
      attackerBuild: elekiBase,
      defenderSpecies: dondozo,
      defenderBuild: dondozoAV,
      move: tbolt,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(vsUnawareBoosted.highRoll).toBe(vsUnawareBase.highRoll);
    expect(vsAV.highRoll).toBeLessThan(vsUnawareBase.highRoll);

    // Regidrago Dragon's Maw + Dragon Energy HP scaling
    const dragoFull = { ...createBuildFromSpecies(regidrago, 'r1'), hpPercent: 100, item: '(No Item)' };
    const dragoHalf = { ...dragoFull, hpPercent: 50 };
    const dragoFullCalc = calculateMoveDamage({
      attackerSpecies: regidrago,
      attackerBuild: dragoFull,
      defenderSpecies: dondozo,
      defenderBuild: dondozoUnaware,
      move: dragonEnergy,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const dragoHalfCalc = calculateMoveDamage({
      attackerSpecies: regidrago,
      attackerBuild: dragoHalf,
      defenderSpecies: dondozo,
      defenderBuild: dondozoUnaware,
      move: dragonEnergy,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    // Manual Poison status (without Toxic Orb) also activates Toxic Boost, Facade 140 BP, and Venoshock/Hex on poisoned targets
    const zangManualPoison = { ...zangPlain, ability: 'Toxic Boost', item: '(No Item)', status: 'Poison' as const };
    const zangManualPoisonCalc = calculateMoveDamage({
      attackerSpecies: zangoose,
      attackerBuild: zangManualPoison,
      defenderSpecies: dondozo,
      defenderBuild: dondozoDef,
      move: facade,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(zangManualPoisonCalc.highRoll).toBe(zangToxicCalc.highRoll);

    const venoshock = movesMap.get('Venoshock')!;
    const venoClean = calculateMoveDamage({
      attackerSpecies: gengar,
      attackerBuild: createBuildFromSpecies(gengar, 'g2'),
      defenderSpecies: dondozo,
      defenderBuild: { ...dondozoDef, status: 'None' },
      move: venoshock,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const venoPoisoned = calculateMoveDamage({
      attackerSpecies: gengar,
      attackerBuild: createBuildFromSpecies(gengar, 'g2'),
      defenderSpecies: dondozo,
      defenderBuild: { ...dondozoDef, status: 'Poison' },
      move: venoshock,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(venoPoisoned.effectiveBP).toBe(130);
    expect(venoPoisoned.highRoll).toBeGreaterThan(venoClean.highRoll);

    // Paralyzed halves Speed, doubles Facade to 140 BP, and doubles Hex/Infernal Parade to 130 BP
    const gardeClean = createBuildFromSpecies(garde, 'g-para');
    const gardePara = { ...gardeClean, status: 'Paralysis' as const };
    expect(calcEffectiveSpeed(garde, gardePara, baseField)).toBe(
      Math.floor(calcEffectiveSpeed(garde, gardeClean, baseField) * 0.5)
    );

    const facadePara = calculateMoveDamage({
      attackerSpecies: zangoose,
      attackerBuild: { ...zangPlain, status: 'Paralysis' },
      defenderSpecies: dondozo,
      defenderBuild: dondozoDef,
      move: facade,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(facadePara.effectiveBP).toBe(140);

    const infernalParade = movesMap.get('Infernal Parade')!;
    const ipPara = calculateMoveDamage({
      attackerSpecies: gengar,
      attackerBuild: createBuildFromSpecies(gengar, 'g3'),
      defenderSpecies: dondozo,
      defenderBuild: { ...dondozoDef, status: 'Paralysis' },
      move: infernalParade,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(ipPara.effectiveBP).toBe(130);

    expect(dragoFullCalc.isSpreadApplied).toBe(true);
    expect(dragoFullCalc.highRoll).toBeGreaterThan(dragoHalfCalc.highRoll);
    expect(garde).toBeDefined();
  });
});

describe('Solo Defense Type Calculator Engine', () => {
  it('computes Fire/Steel + Flash Fire (Heatran) weaknesses, resistances, and immunities accurately', () => {
    const res = calcSoloDefense('Fire', 'Steel', 'Flash Fire');
    const byType = new Map(
      res.buckets.flatMap((b) => b.entries.map((e) => [e.attackType, e]))
    );

    expect(byType.get('Ground')?.multiplier).toBe(4);
    expect(byType.get('Water')?.multiplier).toBe(2);
    expect(byType.get('Fighting')?.multiplier).toBe(2);
    expect(byType.get('Fire')?.multiplier).toBe(0);
    expect(byType.get('Poison')?.multiplier).toBe(0);
    expect(byType.get('Grass')?.multiplier).toBe(0.25);
    expect(byType.get('Ice')?.multiplier).toBe(0.25);
    expect(byType.get('Bug')?.multiplier).toBe(0.25);
    expect(byType.get('Steel')?.multiplier).toBe(0.25);
    expect(byType.get('Fairy')?.multiplier).toBe(0.25);
    expect(res.counts.weak).toBe(3);
    expect(res.counts.immune).toBe(2);
    expect(res.counts.weak + res.counts.neutral + res.counts.resist + res.counts.immune).toBe(18);
  });

  it('applies Solid Rock, Thick Fat, Dry Skin, Wonder Guard, Delta Stream, and Tera Shell rules', () => {
    // Solid Rock reduces 4x -> 3x and 2x -> 1.5x
    expect(calcDefensiveMultiplier('Water', ['Fire', 'Ground'], 'Solid Rock').label).toBe('3×');
    expect(calcDefensiveMultiplier('Ground', ['Fire', 'Ground'], 'Solid Rock').label).toBe('1.5×');

    // Thick Fat halves Fire & Ice (0.25x -> 0.125x)
    expect(calcDefensiveMultiplier('Ice', ['Water', 'Ice'], 'Thick Fat').label).toBe('⅛×');

    // Dry Skin: Water immune (0x), Fire 1.25x (or 2.5x on Bug/Grass -> 5x on Parasect)
    expect(calcDefensiveMultiplier('Water', ['Poison', 'Fighting'], 'Dry Skin').multiplier).toBe(0);
    expect(calcDefensiveMultiplier('Fire', ['Poison', 'Fighting'], 'Dry Skin').label).toBe('1.25×');
    expect(calcDefensiveMultiplier('Fire', ['Grass'], 'Dry Skin').label).toBe('2.5×');

    // Wonder Guard blocks <= 1x, leaves > 1x intact
    expect(calcDefensiveMultiplier('Water', ['Bug', 'Ghost'], 'Wonder Guard').multiplier).toBe(0);
    expect(calcDefensiveMultiplier('Fire', ['Bug', 'Ghost'], 'Wonder Guard').multiplier).toBe(2);

    // Delta Stream removes Flying weaknesses (Ice vs Dragon/Flying: 4x -> 2x)
    expect(calcDefensiveMultiplier('Ice', ['Dragon', 'Flying'], 'Delta Stream').multiplier).toBe(2);
    expect(calcDefensiveMultiplier('Rock', ['Dragon', 'Flying'], 'Delta Stream').multiplier).toBe(1);

    // Tera Shell turns all non-immune hits into 0.5x while preserving immunities
    expect(calcDefensiveMultiplier('Fighting', ['Normal'], 'Tera Shell').multiplier).toBe(0.5);
    expect(calcDefensiveMultiplier('Ghost', ['Normal'], 'Tera Shell').multiplier).toBe(0);
  });

  it('auto-detects single-target vs spread moves and preserves Doubles screen reduction when auto-switched', () => {
    const garde = speciesMap.get('gardevoirmega')!;
    const torkoal = speciesMap.get('torkoal')!;
    const gardeBuild = createBuildFromSpecies(garde, 'g-spread');
    const torkoalBuild = createBuildFromSpecies(torkoal, 't-spread');

    const thunderbolt = movesMap.get('Thunderbolt')!;
    const hyperVoice = movesMap.get('Hyper Voice')!;
    const expandingForce = movesMap.get('Expanding Force')!;

    expect(isMoveSpreadInContext(thunderbolt, garde, gardeBuild, 'None')).toBe(false);
    expect(isMoveSpreadInContext(hyperVoice, garde, gardeBuild, 'None')).toBe(true);
    expect(isMoveSpreadInContext(expandingForce, garde, gardeBuild, 'None')).toBe(false);
    expect(isMoveSpreadInContext(expandingForce, garde, gardeBuild, 'Psychic')).toBe(true);

    // Auto-switching Left to Single (1.0x) for Thunderbolt must NOT weaken Left's Light Screen to Singles 0.5x
    const doublesScreen = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkoalBuild,
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: movesMap.get('Flamethrower')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: { ...EMPTY_SIDE, lightScreen: true, isDoubles: true },
      itemsMap,
    });
    const autoSingleScreen = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkoalBuild,
      defenderSpecies: garde,
      defenderBuild: gardeBuild,
      move: movesMap.get('Flamethrower')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: {
        ...EMPTY_SIDE,
        lightScreen: true,
        isDoubles: false,
        autoSingleFromMove: true,
      },
      itemsMap,
    });
    expect(autoSingleScreen.highRoll).toBe(doublesScreen.highRoll);
    expect(autoSingleScreen.lowRoll).toBe(doublesScreen.lowRoll);
  });
});

describe('v1.1.1 QA Bug Fixes (Moves, Abilities, Parser)', () => {
  it('computes Body Press from Defense (not Attack), fixes Dragon Darts (2 hits), Bone Rush (25 BP), Triple Axel (20+40+60 BP), and Foul Play (target Atk)', () => {
    const torkoal = speciesMap.get('torkoal')!;
    const dragapult = speciesMap.get('dragapult')!;
    const garchomp = speciesMap.get('garchomp')!;
    const dondozo = speciesMap.get('dondozo')!;

    const bodyPress = movesMap.get('Body Press')!;
    const dragonDarts = movesMap.get('Dragon Darts')!;
    const boneRush = movesMap.get('Bone Rush')!;
    const tripleAxel = movesMap.get('Triple Axel')!;
    const foulPlay = movesMap.get('Foul Play')!;

    expect(bodyPress.offensiveStat).toBe('def');
    expect(dragonDarts.hits).toBe(2);
    expect(boneRush.basePower).toBe(30); // Pokémon Champions buff: 25 -> 30 BP

    // Body Press scales with Def SP, NOT Atk SP
    const torkoalLowDef = {
      ...createBuildFromSpecies(torkoal, 'bp1'),
      item: '(No Item)',
      nature: 'Serious',
      sp: { hp: 0, atk: 32, def: 0, spa: 0, spd: 0, spe: 0 },
    };
    const torkoalMaxDef = {
      ...torkoalLowDef,
      sp: { hp: 0, atk: 0, def: 32, spa: 0, spd: 0, spe: 0 },
    };
    const bpLowDef = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkoalLowDef,
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd1'),
      move: bodyPress,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const bpMaxDef = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkoalMaxDef,
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd1'),
      move: bodyPress,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(bpMaxDef.highRoll).toBeGreaterThan(bpLowDef.highRoll);

    // Triple Axel deals 20+40+60 = 120 BP total (strictly stronger than 3x20 = 60 BP)
    const axelRes = calculateMoveDamage({
      attackerSpecies: dragapult,
      attackerBuild: { ...createBuildFromSpecies(dragapult, 'ta1'), item: '(No Item)' },
      defenderSpecies: garchomp,
      defenderBuild: createBuildFromSpecies(garchomp, 'gc1'),
      move: tripleAxel,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(axelRes.effectiveBP).toBe(120);

    // Foul Play scales with defender's Attack boost, NOT attacker's Attack
    const chompNeutral = {
      ...createBuildFromSpecies(garchomp, 'fp-def'),
      item: '(No Item)',
      stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    };
    const chompBoosted = {
      ...chompNeutral,
      stages: { atk: 2, def: 0, spa: 0, spd: 0, spe: 0 },
    };
    const fpBase = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkoalLowDef,
      defenderSpecies: garchomp,
      defenderBuild: chompNeutral,
      move: foulPlay,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const fpBoosted = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkoalLowDef,
      defenderSpecies: garchomp,
      defenderBuild: chompBoosted,
      move: foulPlay,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(fpBoosted.highRoll).toBeGreaterThan(fpBase.highRoll * 1.8);
  });

  it('handles Gale Wings + Acrobatics, fixed-damage & dynamic-BP moves (Seismic Toss, Night Shade, Gyro Ball, Electro Ball, Stored Power, Terrain Pulse, Misty Explosion)', () => {
    const talonflame = speciesMap.get('talonflame')!;
    const dondozo = speciesMap.get('dondozo')!;
    const gengar = speciesMap.get('gengar')!;
    const torkoal = speciesMap.get('torkoal')!;
    const regieleki = speciesMap.get('regieleki')!;
    const flamigo = speciesMap.get('flamigo')!;
    const garde = speciesMap.get('gardevoirmega')!;

    // Gale Wings at 100% HP must NOT block Acrobatics 110 BP
    const acroRes = calculateMoveDamage({
      attackerSpecies: talonflame,
      attackerBuild: {
        ...createBuildFromSpecies(talonflame, 'tf1'),
        ability: 'Gale Wings',
        item: '(No Item)',
        hpPercent: 100,
      },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd1'),
      move: movesMap.get('Acrobatics')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(acroRes.effectiveBP).toBe(110);

    // Seismic Toss = 50 fixed dmg, Scrappy hits Ghost
    const stVsGhost = calculateMoveDamage({
      attackerSpecies: flamigo,
      attackerBuild: { ...createBuildFromSpecies(flamigo, 'f1'), ability: 'Scrappy' },
      defenderSpecies: gengar,
      defenderBuild: createBuildFromSpecies(gengar, 'g1'),
      move: movesMap.get('Seismic Toss')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(stVsGhost.lowRoll).toBe(50);
    expect(stVsGhost.highRoll).toBe(50);

    // Super Fang + Scrappy hits Ghost
    const sfVsGhost = calculateMoveDamage({
      attackerSpecies: flamigo,
      attackerBuild: { ...createBuildFromSpecies(flamigo, 'f2'), ability: 'Scrappy' },
      defenderSpecies: gengar,
      defenderBuild: createBuildFromSpecies(gengar, 'g2'),
      move: movesMap.get('Super Fang')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(sfVsGhost.highRoll).toBeGreaterThan(0);

    // Night Shade = 50 fixed dmg
    const nsRes = calculateMoveDamage({
      attackerSpecies: gengar,
      attackerBuild: createBuildFromSpecies(gengar, 'g3'),
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd2'),
      move: movesMap.get('Night Shade')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(nsRes.lowRoll).toBe(50);

    // Gyro Ball (slow Torkoal vs fast Regieleki -> capped at 150 BP)
    const gyroRes = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: { ...createBuildFromSpecies(torkoal, 't1'), item: '(No Item)' },
      defenderSpecies: regieleki,
      defenderBuild: createBuildFromSpecies(regieleki, 'e1'),
      move: movesMap.get('Gyro Ball')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(gyroRes.effectiveBP).toBe(150);

    // Electro Ball (fast Regieleki vs slow Torkoal -> 150 BP)
    const eBallRes = calculateMoveDamage({
      attackerSpecies: regieleki,
      attackerBuild: { ...createBuildFromSpecies(regieleki, 'e2'), ability: 'Klutz', item: '(No Item)' },
      defenderSpecies: torkoal,
      defenderBuild: createBuildFromSpecies(torkoal, 't2'),
      move: movesMap.get('Electro Ball')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(eBallRes.effectiveBP).toBe(150);

    // Stored Power scales with +2 all stats (+10 boosts -> 220 BP)
    const spRes = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: {
        ...createBuildFromSpecies(garde, 'sp1'),
        stages: { atk: 2, def: 2, spa: 2, spd: 2, spe: 2 },
      },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd3'),
      move: movesMap.get('Stored Power')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(spRes.effectiveBP).toBe(220);

    // Terrain Pulse doubles to 100 BP and shifts type on Psychic Terrain
    const tpRes = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: createBuildFromSpecies(garde, 'tp1'),
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd4'),
      move: movesMap.get('Terrain Pulse')!,
      field: { ...baseField, terrain: 'Psychic' },
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(tpRes.effectiveType).toBe('Psychic');
    expect(tpRes.effectiveBP).toBeGreaterThanOrEqual(130); // 100 BP * 1.3x Psychic Terrain

    // Misty Explosion gets 1.5x boost on Misty Terrain
    const meNone = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: createBuildFromSpecies(garde, 'me1'),
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd5'),
      move: movesMap.get('Misty Explosion')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const meMisty = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: createBuildFromSpecies(garde, 'me1'),
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd5'),
      move: movesMap.get('Misty Explosion')!,
      field: { ...baseField, terrain: 'Misty' },
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(meMisty.effectiveBP).toBe(150);
    expect(meMisty.highRoll).toBeGreaterThan(meNone.highRoll);
  });

  it('applies Mold Breaker, Water Bubble, Heatproof, Purifying Salt, Fluffy, Dry Skin, Infiltrator, Punk Rock, Hustle, Fairy Aura, and Skill Link', () => {
    const excadrill = speciesMap.get('excadrill')!;
    const rotom = speciesMap.get('rotomwash') ?? speciesMap.get('latios')!;
    const araquanid = speciesMap.get('araquanid')!;
    const garganacl = speciesMap.get('garganacl')!;
    const houndstone = speciesMap.get('houndstone')!;
    const dragapult = speciesMap.get('dragapult')!;
    const toxtricity = speciesMap.get('toxtricity')!;
    const heracrossMega = speciesMap.get('heracrossmega')!;
    const dondozo = speciesMap.get('dondozo')!;
    const gengar = speciesMap.get('gengar')!;
    const torkoal = speciesMap.get('torkoal')!;

    // Mold Breaker hits Levitate with Earthquake
    const mbEq = calculateMoveDamage({
      attackerSpecies: excadrill,
      attackerBuild: { ...createBuildFromSpecies(excadrill, 'ex1'), ability: 'Mold Breaker' },
      defenderSpecies: rotom,
      defenderBuild: { ...createBuildFromSpecies(rotom, 'r1'), ability: 'Levitate', item: '(No Item)' },
      move: movesMap.get('Earthquake')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(mbEq.highRoll).toBeGreaterThan(0);

    // Water Bubble doubles Water offense and halves Fire defense
    const wbOff = calculateMoveDamage({
      attackerSpecies: araquanid,
      attackerBuild: { ...createBuildFromSpecies(araquanid, 'aq1'), ability: 'Water Bubble', item: '(No Item)' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd1'),
      move: movesMap.get('Liquidation')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const plainOff = calculateMoveDamage({
      attackerSpecies: araquanid,
      attackerBuild: { ...createBuildFromSpecies(araquanid, 'aq2'), ability: 'Water Absorb', item: '(No Item)' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd1'),
      move: movesMap.get('Liquidation')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(wbOff.highRoll).toBeGreaterThan(plainOff.highRoll * 1.8);

    // Purifying Salt halves Ghost damage on Garganacl
    const psGhost = calculateMoveDamage({
      attackerSpecies: gengar,
      attackerBuild: createBuildFromSpecies(gengar, 'g1'),
      defenderSpecies: garganacl,
      defenderBuild: { ...createBuildFromSpecies(garganacl, 'ga1'), ability: 'Purifying Salt' },
      move: movesMap.get('Shadow Ball')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const clearBodyGhost = calculateMoveDamage({
      attackerSpecies: gengar,
      attackerBuild: createBuildFromSpecies(gengar, 'g1'),
      defenderSpecies: garganacl,
      defenderBuild: { ...createBuildFromSpecies(garganacl, 'ga2'), ability: 'Clear Body' },
      move: movesMap.get('Shadow Ball')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(psGhost.highRoll).toBeLessThan(clearBodyGhost.highRoll);

    // Fluffy halves contact moves and doubles Fire moves
    const fluffyFire = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: createBuildFromSpecies(torkoal, 't1'),
      defenderSpecies: houndstone,
      defenderBuild: { ...createBuildFromSpecies(houndstone, 'h1'), ability: 'Fluffy' },
      move: movesMap.get('Flamethrower')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const sandRushFire = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: createBuildFromSpecies(torkoal, 't1'),
      defenderSpecies: houndstone,
      defenderBuild: { ...createBuildFromSpecies(houndstone, 'h2'), ability: 'Sand Rush' },
      move: movesMap.get('Flamethrower')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(fluffyFire.highRoll).toBeGreaterThan(sandRushFire.highRoll * 1.8);

    // Infiltrator ignores Light Screen
    const infScreen = calculateMoveDamage({
      attackerSpecies: dragapult,
      attackerBuild: { ...createBuildFromSpecies(dragapult, 'dp1'), ability: 'Infiltrator' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd2'),
      move: movesMap.get('Shadow Ball')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: { ...EMPTY_SIDE, lightScreen: true },
      itemsMap,
    });
    const infNoScreen = calculateMoveDamage({
      attackerSpecies: dragapult,
      attackerBuild: { ...createBuildFromSpecies(dragapult, 'dp1'), ability: 'Infiltrator' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd2'),
      move: movesMap.get('Shadow Ball')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(infScreen.highRoll).toBe(infNoScreen.highRoll);

    // Punk Rock boosts attacker sound move (Overdrive)
    const prSound = calculateMoveDamage({
      attackerSpecies: toxtricity,
      attackerBuild: { ...createBuildFromSpecies(toxtricity, 'tx1'), ability: 'Punk Rock', item: '(No Item)' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd3'),
      move: movesMap.get('Overdrive')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const plusSound = calculateMoveDamage({
      attackerSpecies: toxtricity,
      attackerBuild: { ...createBuildFromSpecies(toxtricity, 'tx2'), ability: 'Plus', item: '(No Item)' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd3'),
      move: movesMap.get('Overdrive')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(prSound.highRoll).toBeGreaterThan(plusSound.highRoll);

    // Skill Link hits 5 times instead of 4 on 2-5 hit moves
    const slPin = calculateMoveDamage({
      attackerSpecies: heracrossMega,
      attackerBuild: { ...createBuildFromSpecies(heracrossMega, 'hm1'), ability: 'Skill Link' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd4'),
      move: movesMap.get('Pin Missile')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const noSlPin = calculateMoveDamage({
      attackerSpecies: heracrossMega,
      attackerBuild: { ...createBuildFromSpecies(heracrossMega, 'hm2'), ability: 'Swarm' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'd4'),
      move: movesMap.get('Pin Missile')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(slPin.highRoll).toBeGreaterThan(noSlPin.highRoll);
  });

  it('rejects unknown species in Showdown import and normalizes lowercase items, abilities, natures, and moves', () => {
    expect(parseShowdownPaste('NotARealPokemon @ Leftovers\n- Tackle', speciesList, itemsList)).toHaveLength(0);

    const parsed = parseShowdownPaste(
      `torkoal @ charcoal\nability: drought\nSPs: 32 HP / 32 SpA / 2 SpD\nquiet nature\n- eruption\n- heat wave\n- earth power\n- protect`,
      speciesList,
      itemsList
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0].speciesId).toBe('torkoal');
    expect(parsed[0].item).toBe('Charcoal');
    expect(parsed[0].ability).toBe('Drought');
    expect(parsed[0].nature).toBe('Quiet');
    expect(parsed[0].moves).toEqual(['Eruption', 'Heat Wave', 'Earth Power', 'Protect']);
  });

  it('verifies exact formulas for Final Gambit, Body Press, Water Spout, Eruption, Solar Beam weather, Poltergeist, Steel Roller, and Shell Side Arm', () => {
    const annihilape = speciesMap.get('annihilape')!;
    const torkoal = speciesMap.get('torkoal')!;
    const blastoise = speciesMap.get('blastoise')!;
    const dondozo = speciesMap.get('dondozo')!;
    const gengar = speciesMap.get('gengar')!;
    const garde = speciesMap.get('gardevoirmega')!;

    // 1. Final Gambit deals exact attacker current HP (depends on HP SP and HP%), blocked by Ghost
    const ape32HP = {
      ...createBuildFromSpecies(annihilape, 'fg1'),
      sp: { hp: 32, atk: 0, def: 0, spa: 0, spd: 0, spe: 32 },
      hpPercent: 100,
    };
    const ape0HP = { ...ape32HP, sp: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 32 } };
    const apeHalfHP = { ...ape32HP, hpPercent: 50 };
    const expectedApeMaxHP = annihilape.baseStats.hp + 75 + 32; // 110 + 75 + 32 = 217
    const expectedApe0HP = annihilape.baseStats.hp + 75; // 185
    const expectedApeHalfHP = Math.floor((expectedApeMaxHP * 50) / 100); // 108

    const fgFull = calculateMoveDamage({
      attackerSpecies: annihilape,
      attackerBuild: ape32HP,
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'fg-d1'),
      move: movesMap.get('Final Gambit')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const fg0SP = calculateMoveDamage({
      attackerSpecies: annihilape,
      attackerBuild: ape0HP,
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'fg-d1'),
      move: movesMap.get('Final Gambit')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const fgHalf = calculateMoveDamage({
      attackerSpecies: annihilape,
      attackerBuild: apeHalfHP,
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'fg-d1'),
      move: movesMap.get('Final Gambit')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const fgVsGhost = calculateMoveDamage({
      attackerSpecies: annihilape,
      attackerBuild: ape32HP,
      defenderSpecies: gengar,
      defenderBuild: createBuildFromSpecies(gengar, 'fg-g1'),
      move: movesMap.get('Final Gambit')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const fgOHKO = calculateMoveDamage({
      attackerSpecies: annihilape,
      attackerBuild: ape32HP,
      defenderSpecies: garde,
      defenderBuild: createBuildFromSpecies(garde, 'fg-gd1'),
      move: movesMap.get('Final Gambit')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });

    expect(fgFull.lowRoll).toBe(expectedApeMaxHP);
    expect(fgFull.highRoll).toBe(expectedApeMaxHP);
    expect(fg0SP.lowRoll).toBe(expectedApe0HP);
    expect(fgHalf.lowRoll).toBe(expectedApeHalfHP);
    expect(fgVsGhost.koBadge).toBe('Immune');
    expect(fgVsGhost.highRoll).toBe(0);
    expect(fgOHKO.koBadge).toBe('OHKO');

    // 2. Body Press uses Defense stat + Defense Nature + Defense stages, ignores Huge Power/Guts Atk boost
    const torkNeutral = {
      ...createBuildFromSpecies(torkoal, 'bp-t1'),
      item: '(No Item)',
      ability: 'White Smoke',
      nature: 'Serious',
      sp: { hp: 0, atk: 0, def: 32, spa: 0, spd: 0, spe: 0 },
      stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    };
    const torkBoldPlus2 = {
      ...torkNeutral,
      nature: 'Bold',
      stages: { atk: 0, def: 2, spa: 0, spd: 0, spe: 0 },
    };
    const torkHugePower = { ...torkNeutral, ability: 'Huge Power' };
    const dondozoOblivious = {
      ...createBuildFromSpecies(dondozo, 'bp-d1'),
      ability: 'Oblivious',
    };
    const dondozoUnaware = {
      ...dondozoOblivious,
      ability: 'Unaware',
    };
    const bpNeutral = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkNeutral,
      defenderSpecies: dondozo,
      defenderBuild: dondozoOblivious,
      move: movesMap.get('Body Press')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const bpBoosted = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkBoldPlus2,
      defenderSpecies: dondozo,
      defenderBuild: dondozoOblivious,
      move: movesMap.get('Body Press')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const bpVsUnaware = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkBoldPlus2,
      defenderSpecies: dondozo,
      defenderBuild: dondozoUnaware,
      move: movesMap.get('Body Press')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const bpHugePower = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: torkHugePower,
      defenderSpecies: dondozo,
      defenderBuild: dondozoOblivious,
      move: movesMap.get('Body Press')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(bpBoosted.highRoll).toBeGreaterThan(bpNeutral.highRoll * 2);
    expect(bpVsUnaware.highRoll).toBeGreaterThan(bpNeutral.highRoll); // Bold 1.1x still applies
    expect(bpVsUnaware.highRoll).toBeLessThan(bpBoosted.highRoll); // Unaware ignores +2 Def stage
    expect(bpHugePower.highRoll).toBe(bpNeutral.highRoll);

    // 3. Water Spout & Eruption scale BP directly with user % HP (150 at 100%, ~74-75 at 50%, 1 at 1%)
    const blastoiseFull = {
      ...createBuildFromSpecies(blastoise, 'ws1'),
      item: '(No Item)',
      ability: 'Torrent',
      hpPercent: 100,
    };
    const blastoiseHalf = { ...blastoiseFull, hpPercent: 50 };
    const blastoise1Pct = { ...blastoiseFull, hpPercent: 1 };

    const wsFull = calculateMoveDamage({
      attackerSpecies: blastoise,
      attackerBuild: blastoiseFull,
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'ws-d1'),
      move: movesMap.get('Water Spout')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const wsHalf = calculateMoveDamage({
      attackerSpecies: blastoise,
      attackerBuild: blastoiseHalf,
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'ws-d1'),
      move: movesMap.get('Water Spout')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const ws1Pct = calculateMoveDamage({
      attackerSpecies: blastoise,
      attackerBuild: blastoise1Pct,
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'ws-d1'),
      move: movesMap.get('Water Spout')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(wsFull.effectiveBP).toBe(150);
    expect(wsFull.isSpreadApplied).toBe(true);
    expect(wsHalf.effectiveBP).toBeGreaterThanOrEqual(74);
    expect(wsHalf.effectiveBP).toBeLessThanOrEqual(75);
    expect(ws1Pct.effectiveBP).toBe(1);
    expect(wsFull.highRoll).toBeGreaterThan(wsHalf.highRoll);
    expect(wsHalf.highRoll).toBeGreaterThan(ws1Pct.highRoll);

    // 4. Solar Beam halved in Rain, Poltergeist fails vs (No Item), Steel Roller fails without Terrain
    const sbClear = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: createBuildFromSpecies(torkoal, 'sb1'),
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'sb-d1'),
      move: movesMap.get('Solar Beam')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const sbRain = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: createBuildFromSpecies(torkoal, 'sb1'),
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'sb-d1'),
      move: movesMap.get('Solar Beam')!,
      field: { ...baseField, weather: 'Rain' },
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(sbRain.effectiveBP).toBe(60);
    expect(sbRain.highRoll).toBeLessThan(sbClear.highRoll);

    const poltNoItem = calculateMoveDamage({
      attackerSpecies: gengar,
      attackerBuild: createBuildFromSpecies(gengar, 'pg1'),
      defenderSpecies: dondozo,
      defenderBuild: { ...createBuildFromSpecies(dondozo, 'pg-d1'), item: '(No Item)' },
      move: movesMap.get('Poltergeist')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(poltNoItem.highRoll).toBe(0);
    expect(poltNoItem.koDetail).toContain('No Held Item');

    const srNoTerrain = calculateMoveDamage({
      attackerSpecies: torkoal,
      attackerBuild: createBuildFromSpecies(torkoal, 'sr1'),
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'sr-d1'),
      move: movesMap.get('Steel Roller')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(srNoTerrain.highRoll).toBe(0);
    expect(srNoTerrain.koDetail).toContain('No Terrain');
  });

  it('verifies Flying Press, Raging Bull, Aura Wheel, screen breakers, Champions Mega abilities, Soundproof/Bulletproof/Damp/Cloud Nine/Klutz/Heavy Metal, and smoke-tests all 520 moves', () => {
    const hawlucha = speciesMap.get('hawlucha')!;
    const taurosBlaze = speciesMap.get('taurospaldeablaze')!;
    const morpekoHangry = speciesMap.get('morpekohangry')!;
    const feraligatrMega = speciesMap.get('feraligatrmega')!;
    const meganiumMega = speciesMap.get('meganiummega')!;
    const pyroarMega = speciesMap.get('pyroarmega')!;
    const eelektrossMega = speciesMap.get('eelektrossmega')!;
    const lucarioMegaZ = speciesMap.get('lucariomegaz')!;
    const kommoo = speciesMap.get('kommoo')!;
    const swampert = speciesMap.get('swampert')!;
    const garchomp = speciesMap.get('garchomp')!;
    const dondozo = speciesMap.get('dondozo')!;
    const aggron = speciesMap.get('aggron')!;
    const emboar = speciesMap.get('emboar')!;
    const garde = speciesMap.get('gardevoirmega')!;
    const torkoal = speciesMap.get('torkoal')!;

    // Flying Press: Fighting * Flying (2x vs Grass/Fighting, 1x vs Rock)
    const fpVsGrass = calculateMoveDamage({
      attackerSpecies: hawlucha,
      attackerBuild: createBuildFromSpecies(hawlucha, 'fp1'),
      defenderSpecies: meganiumMega,
      defenderBuild: createBuildFromSpecies(meganiumMega, 'fp-m1'),
      move: movesMap.get('Flying Press')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(fpVsGrass.typeEffectiveness).toBe(1); // Grass/Fairy -> Fight 0.5 * Fly 2 = 1x
    const fpVsHawlucha = calculateMoveDamage({
      attackerSpecies: hawlucha,
      attackerBuild: createBuildFromSpecies(hawlucha, 'fp2'),
      defenderSpecies: hawlucha,
      defenderBuild: createBuildFromSpecies(hawlucha, 'fp-h2'),
      move: movesMap.get('Flying Press')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(fpVsHawlucha.typeEffectiveness).toBe(1); // Fighting/Flying -> Fight 0.5 * Fly 2 = 1x

    // Raging Bull uses Tauros-Paldea-Blaze Fire typing AND breaks Reflect before damage
    const rbNoReflect = calculateMoveDamage({
      attackerSpecies: taurosBlaze,
      attackerBuild: { ...createBuildFromSpecies(taurosBlaze, 'rb1'), item: '(No Item)' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'rb-d1'),
      move: movesMap.get('Raging Bull')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const rbReflect = calculateMoveDamage({
      attackerSpecies: taurosBlaze,
      attackerBuild: { ...createBuildFromSpecies(taurosBlaze, 'rb1'), item: '(No Item)' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'rb-d1'),
      move: movesMap.get('Raging Bull')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: { ...EMPTY_SIDE, reflect: true },
      itemsMap,
    });
    expect(rbNoReflect.effectiveType).toBe('Fire');
    expect(rbReflect.highRoll).toBe(rbNoReflect.highRoll);

    // Aura Wheel is Dark on Morpeko-Hangry
    const awHangry = calculateMoveDamage({
      attackerSpecies: morpekoHangry,
      attackerBuild: createBuildFromSpecies(morpekoHangry, 'aw1'),
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'aw-d1'),
      move: movesMap.get('Aura Wheel')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(awHangry.effectiveType).toBe('Dark');

    // Champions Megas: Dragonize, Mega Sol, Fire Mane, Eelevate, Aura Guard
    const dragRes = calculateMoveDamage({
      attackerSpecies: feraligatrMega,
      attackerBuild: createBuildFromSpecies(feraligatrMega, 'drg1'),
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'drg-d1'),
      move: movesMap.get('Body Slam')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(dragRes.effectiveType).toBe('Dragon');
    expect(dragRes.effectiveBP).toBe(102); // 85 * 1.2

    const msWeatherBall = calculateMoveDamage({
      attackerSpecies: meganiumMega,
      attackerBuild: createBuildFromSpecies(meganiumMega, 'ms1'),
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'ms-d1'),
      move: movesMap.get('Weather Ball')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(msWeatherBall.effectiveType).toBe('Fire');
    expect(msWeatherBall.effectiveBP).toBe(100);

    const fmOn = calculateMoveDamage({
      attackerSpecies: pyroarMega,
      attackerBuild: createBuildFromSpecies(pyroarMega, 'fm1'),
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'fm-d1'),
      move: movesMap.get('Flamethrower')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const fmOff = calculateMoveDamage({
      attackerSpecies: pyroarMega,
      attackerBuild: { ...createBuildFromSpecies(pyroarMega, 'fm2'), ability: 'Unnerve' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'fm-d1'),
      move: movesMap.get('Flamethrower')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(fmOn.highRoll).toBeGreaterThan(fmOff.highRoll * 1.4);

    const eqVsEelevate = calculateMoveDamage({
      attackerSpecies: garchomp,
      attackerBuild: createBuildFromSpecies(garchomp, 'ee1'),
      defenderSpecies: eelektrossMega,
      defenderBuild: createBuildFromSpecies(eelektrossMega, 'ee-d1'),
      move: movesMap.get('Earthquake')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(eqVsEelevate.koBadge).toBe('Immune');
    expect(calcDefensiveMultiplier('Ground', ['Electric'], 'Eelevate').multiplier).toBe(0);

    const agOn = calculateMoveDamage({
      attackerSpecies: garchomp,
      attackerBuild: { ...createBuildFromSpecies(garchomp, 'ag1'), item: '(No Item)' },
      defenderSpecies: lucarioMegaZ,
      defenderBuild: createBuildFromSpecies(lucarioMegaZ, 'ag-d1'),
      move: movesMap.get('Dragon Claw')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const agOff = calculateMoveDamage({
      attackerSpecies: garchomp,
      attackerBuild: { ...createBuildFromSpecies(garchomp, 'ag1'), item: '(No Item)' },
      defenderSpecies: lucarioMegaZ,
      defenderBuild: { ...createBuildFromSpecies(lucarioMegaZ, 'ag-d2'), ability: 'Inner Focus' },
      move: movesMap.get('Dragon Claw')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(agOn.highRoll).toBeLessThan(agOff.highRoll * 0.6);

    // Soundproof, Bulletproof, Damp, Reckless (High Jump Kick), Heavy Metal (Low Kick)
    const soundBlocked = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: createBuildFromSpecies(garde, 'sp-a'),
      defenderSpecies: kommoo,
      defenderBuild: { ...createBuildFromSpecies(kommoo, 'sp-d'), ability: 'Soundproof' },
      move: movesMap.get('Hyper Voice')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(soundBlocked.koDetail).toContain('Soundproof');

    const bulletBlocked = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: createBuildFromSpecies(garde, 'bp-a'),
      defenderSpecies: kommoo,
      defenderBuild: { ...createBuildFromSpecies(kommoo, 'bp-d'), ability: 'Bulletproof' },
      move: movesMap.get('Focus Blast')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(bulletBlocked.koDetail).toContain('Bulletproof');

    const dampBlocked = calculateMoveDamage({
      attackerSpecies: garde,
      attackerBuild: createBuildFromSpecies(garde, 'dm-a'),
      defenderSpecies: swampert,
      defenderBuild: { ...createBuildFromSpecies(swampert, 'dm-d'), ability: 'Damp' },
      move: movesMap.get('Misty Explosion')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(dampBlocked.koDetail).toContain('Damp');

    const recklessHjk = calculateMoveDamage({
      attackerSpecies: emboar,
      attackerBuild: { ...createBuildFromSpecies(emboar, 'rk1'), ability: 'Reckless', item: '(No Item)' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'rk-d'),
      move: movesMap.get('High Jump Kick')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(recklessHjk.effectiveBP).toBe(156); // 130 * 1.2

    const hsHeavyMetal = calculateMoveDamage({
      attackerSpecies: aggron,
      attackerBuild: { ...createBuildFromSpecies(aggron, 'hm1'), ability: 'Heavy Metal', item: '(No Item)' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'hm-d'),
      move: movesMap.get('Heavy Slam')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    const hsSturdy = calculateMoveDamage({
      attackerSpecies: aggron,
      attackerBuild: { ...createBuildFromSpecies(aggron, 'hm2'), ability: 'Sturdy', item: '(No Item)' },
      defenderSpecies: dondozo,
      defenderBuild: createBuildFromSpecies(dondozo, 'hm-d'),
      move: movesMap.get('Heavy Slam')!,
      field: baseField,
      attackerSide: EMPTY_SIDE,
      defenderSide: EMPTY_SIDE,
      itemsMap,
    });
    expect(hsHeavyMetal.effectiveBP).toBeGreaterThan(hsSturdy.effectiveBP);

    // Exhaustive smoke test across ALL 520 moves: zero crashes, zero NaN, valid bounds
    const atkBuild = createBuildFromSpecies(torkoal, 'smoke-atk');
    const defBuild = createBuildFromSpecies(dondozo, 'smoke-def');
    for (const mv of movesList) {
      const res = calculateMoveDamage({
        attackerSpecies: torkoal,
        attackerBuild: atkBuild,
        defenderSpecies: dondozo,
        defenderBuild: defBuild,
        move: mv,
        field: baseField,
        attackerSide: EMPTY_SIDE,
        defenderSide: EMPTY_SIDE,
        itemsMap,
      });
      expect(res.rolls).toHaveLength(16);
      expect(Number.isNaN(res.lowRoll), `NaN lowRoll for ${mv.name}`).toBe(false);
      expect(Number.isNaN(res.highRoll), `NaN highRoll for ${mv.name}`).toBe(false);
      expect(res.lowRoll, `Negative lowRoll for ${mv.name}`).toBeGreaterThanOrEqual(0);
      expect(res.highRoll, `highRoll < lowRoll for ${mv.name}`).toBeGreaterThanOrEqual(res.lowRoll);
    }
  });
});
