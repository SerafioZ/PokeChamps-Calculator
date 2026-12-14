import React, { useEffect, useMemo, useState } from 'react';
import pokemonRaw from './data/pokemon.json';
import movesRaw from './data/moves.json';
import itemsRaw from './data/items.json';
import {
  FieldState,
  ItemData,
  MoveData,
  PokemonBuild,
  SpeciesData,
  StatKey,
  StatSpread,
} from './types/pokemon';
import { AppTab, HeaderNav } from './components/HeaderNav';
import { EMPTY_SIDE } from './components/FieldWidget';
import { DamageCalculatorView } from './components/DamageCalculatorView';
import { PokemonDatabaseView } from './components/PokemonDatabaseView';
import { TypeCalculatorView } from './components/TypeCalculatorView';
import { ShowdownModal } from './components/ShowdownModal';
import { clampStatSP, createBuildFromSpecies } from './utils/statEngine';
import { exportPokemonShowdown, parseShowdownPaste } from './utils/showdownParser';

const speciesList = pokemonRaw as SpeciesData[];
const movesList = movesRaw as MoveData[];
const itemsList = itemsRaw as ItemData[];

const STORAGE_LEFT_KEY = 'pokechamps-left-v4';
const STORAGE_RIGHT_KEY = 'pokechamps-right-v4';

const DEFAULT_FIELD: FieldState = {
  weather: 'None',
  terrain: 'None',
  leftSide: { ...EMPTY_SIDE },
  rightSide: { ...EMPTY_SIDE },
};

function sanitizeStoredBuild(
  raw: unknown,
  speciesMap: Map<string, SpeciesData>,
  uid: string
): PokemonBuild | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<PokemonBuild>;
  if (typeof obj.speciesId !== 'string') return null;
  const spData = speciesMap.get(obj.speciesId);
  if (!spData) return null;

  const fallback = createBuildFromSpecies(spData, uid);
  const spObj = obj.sp && typeof obj.sp === 'object' ? obj.sp : fallback.sp;
  const stObj =
    obj.stages && typeof obj.stages === 'object' ? obj.stages : fallback.stages;
  const numOr = (val: unknown, def: number) =>
    typeof val === 'number' && Number.isFinite(val) ? val : def;
  const stage = (val: unknown) => Math.max(-6, Math.min(6, Math.round(numOr(val, 0))));

  let sp: StatSpread = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
  for (const k of ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as StatKey[]) {
    sp = clampStatSP(sp, k, numOr(spObj[k], fallback.sp[k]));
  }

  const rawMoves = Array.isArray(obj.moves) ? obj.moves : fallback.moves;
  const moves: [string, string, string, string] = [
    typeof rawMoves[0] === 'string' ? rawMoves[0] : fallback.moves[0],
    typeof rawMoves[1] === 'string' ? rawMoves[1] : fallback.moves[1],
    typeof rawMoves[2] === 'string' ? rawMoves[2] : fallback.moves[2],
    typeof rawMoves[3] === 'string' ? rawMoves[3] : fallback.moves[3],
  ];

  const validStatus =
    obj.status === 'Burn' || obj.status === 'Poison' || obj.status === 'Paralysis'
      ? obj.status
      : 'None';

  const activeMoveIndex =
    typeof obj.activeMoveIndex === 'number' &&
    obj.activeMoveIndex >= 0 &&
    obj.activeMoveIndex < 4 &&
    Boolean(moves[obj.activeMoveIndex])
      ? obj.activeMoveIndex
      : null;

  return {
    uid,
    speciesId: spData.id,
    item: typeof obj.item === 'string' ? obj.item : fallback.item,
    ability: typeof obj.ability === 'string' ? obj.ability : fallback.ability,
    nature: typeof obj.nature === 'string' ? obj.nature : fallback.nature,
    sp,
    stages: {
      atk: stage(stObj.atk),
      def: stage(stObj.def),
      spa: stage(stObj.spa),
      spd: stage(stObj.spd),
      spe: stage(stObj.spe),
    },
    hpPercent: Math.max(1, Math.min(100, Math.round(numOr(obj.hpPercent, 100)))),
    status: validStatus,
    moves,
    activeMoveIndex,
  };
}

export const App: React.FC = () => {
  const speciesMap = useMemo(
    () => new Map(speciesList.map((s) => [s.id, s])),
    []
  );
  const movesMap = useMemo(
    () => new Map(movesList.map((m) => [m.name, m])),
    []
  );
  const itemsMap = useMemo(
    () => new Map(itemsList.map((i) => [i.name, i])),
    []
  );

  const [activeTab, setActiveTab] = useState<AppTab>('calculator');
  const [field, setField] = useState<FieldState>(DEFAULT_FIELD);

  const [leftBuild, setLeftBuild] = useState<PokemonBuild>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LEFT_KEY);
      if (saved) {
        const sanitized = sanitizeStoredBuild(
          JSON.parse(saved),
          speciesMap,
          'left-pokemon'
        );
        if (sanitized) return sanitized;
      }
    } catch {
      // Fallback to default build when storage is unavailable
    }
    const def = speciesMap.get('gardevoirmega') ?? speciesList[0];
    return createBuildFromSpecies(def, 'left-pokemon');
  });

  const [rightBuild, setRightBuild] = useState<PokemonBuild>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_RIGHT_KEY);
      if (saved) {
        const sanitized = sanitizeStoredBuild(
          JSON.parse(saved),
          speciesMap,
          'right-pokemon'
        );
        if (sanitized) return sanitized;
      }
    } catch {
      // Fallback to default build when storage is unavailable
    }
    const def = speciesMap.get('torkoal') ?? speciesList[1] ?? speciesList[0];
    return createBuildFromSpecies(def, 'right-pokemon');
  });

  const [modalState, setModalState] = useState<{
    side: 'left' | 'right';
    action: 'import' | 'export';
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LEFT_KEY, JSON.stringify(leftBuild));
    } catch {
      // Ignore storage quota errors
    }
  }, [leftBuild]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RIGHT_KEY, JSON.stringify(rightBuild));
    } catch {
      // Ignore storage quota errors
    }
  }, [rightBuild]);

  const handleImportPaste = (paste: string): boolean => {
    if (!modalState) return false;
    const parsed = parseShowdownPaste(paste, speciesList, itemsList);
    if (parsed.length === 0) return false;

    if (modalState.side === 'left') {
      setLeftBuild({ ...parsed[0], uid: 'left-pokemon' });
    } else {
      setRightBuild({ ...parsed[0], uid: 'right-pokemon' });
    }
    return true;
  };

  if (speciesList.length === 0) {
    return (
      <main className="min-h-screen bg-[#0B0C0E] text-[#F4F4F5] flex items-center justify-center p-6">
        <p role="alert" className="text-sm text-[#A6AAB4]">
          Pokémon dataset failed to load. Check src/data/pokemon.json and rebuild.
        </p>
      </main>
    );
  }

  return (
    <div className="min-h-screen xl:h-screen xl:overflow-hidden bg-[#0B0C0E] text-[#F4F4F5] flex flex-col">
      <HeaderNav
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        totalPokemonCount={speciesList.length}
      />

      <main className="flex-1 min-h-0 max-w-[1800px] w-full mx-auto px-4 sm:px-5 py-3 flex flex-col">
        {activeTab === 'calculator' ? (
          <DamageCalculatorView
            leftBuild={leftBuild}
            onChangeLeftBuild={setLeftBuild}
            rightBuild={rightBuild}
            onChangeRightBuild={setRightBuild}
            onOpenShowdown={(side, action) => setModalState({ side, action })}
            speciesList={speciesList}
            speciesMap={speciesMap}
            movesMap={movesMap}
            itemsList={itemsList}
            itemsMap={itemsMap}
            field={field}
            onChangeField={setField}
          />
        ) : activeTab === 'database' ? (
          <PokemonDatabaseView speciesList={speciesList} movesMap={movesMap} />
        ) : (
          <TypeCalculatorView speciesList={speciesList} />
        )}
      </main>

      <footer className="min-h-7 py-1 shrink-0 border-t border-white/[0.07] bg-[#0B0C0E] px-4 sm:px-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 text-[11px] sm:text-[12px] text-[#A6AAB4]">
        <span>Pokémon Champions Reg M-D (Lv. 50 SP: Max 32 per stat, 66 total)</span>
        <span className="tabular-nums">{speciesList.length} Official Roster Entries</span>
      </footer>

      {modalState && (
        <ShowdownModal
          title={`${modalState.action === 'import' ? 'Import' : 'Export'} ${
            modalState.side === 'left' ? 'Left Pokémon' : 'Right Pokémon'
          }`}
          action={modalState.action}
          exportText={exportPokemonShowdown(
            modalState.side === 'left' ? leftBuild : rightBuild,
            speciesMap
          )}
          onImport={handleImportPaste}
          onClose={() => setModalState(null)}
        />
      )}
    </div>
  );
};

export default App;
