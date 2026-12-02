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
} from './types/pokemon';
import { AppTab, HeaderNav } from './components/HeaderNav';
import { EMPTY_SIDE } from './components/FieldWidget';
import { DamageCalculatorView } from './components/DamageCalculatorView';
import { PokemonDatabaseView } from './components/PokemonDatabaseView';
import { TypeCalculatorView } from './components/TypeCalculatorView';
import { ShowdownModal } from './components/ShowdownModal';
import { createBuildFromSpecies } from './utils/statEngine';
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
        const parsed = JSON.parse(saved) as PokemonBuild;
        if (parsed && speciesMap.has(parsed.speciesId)) return parsed;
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
        const parsed = JSON.parse(saved) as PokemonBuild;
        if (parsed && speciesMap.has(parsed.speciesId)) return parsed;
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
    const parsed = parseShowdownPaste(paste, speciesList);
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

      <footer className="h-7 shrink-0 border-t border-white/[0.07] bg-[#0B0C0E] px-4 sm:px-5 flex items-center justify-between text-[12px] text-[#A6AAB4]">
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
