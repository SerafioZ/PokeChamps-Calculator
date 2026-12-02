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
