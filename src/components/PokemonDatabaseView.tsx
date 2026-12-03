import React, { useEffect, useMemo, useRef, useState } from 'react';
import abilitiesRaw from '../data/abilities.json';
import { MoveData, PokemonType, SpeciesData, StatKey } from '../types/pokemon';
import { getInitialChampionsStat } from '../utils/statEngine';
import { TYPE_BADGE_CLASSES } from '../utils/typeColors';
import { PokemonMovepoolModal } from './PokemonMovepoolModal';
import { PokemonSprite } from './PokemonSprite';

type SortColumn = 'name' | StatKey | 'total';

interface PokemonDatabaseViewProps {
  speciesList: SpeciesData[];
  movesMap: Map<string, MoveData>;
}

interface ActiveAbilityPopover {
  key: string;
  name: string;
  description: string;
  left: number;
  top: number;
  placeAbove: boolean;
  pinned: boolean;
}

const ABILITY_DESCRIPTIONS = abilitiesRaw as Record<string, string>;

const ALL_TYPES: PokemonType[] = [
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

const POPOVER_WIDTH = 288;

export const PokemonDatabaseView: React.FC<PokemonDatabaseViewProps> = ({
  speciesList,
  movesMap,
}) => {
  const [query, setQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('All');
  const [formFilter, setFormFilter] = useState<'all' | 'standard' | 'mega'>('all');
  const [sortCol, setSortCol] = useState<SortColumn>('name');
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [popover, setPopover] = useState<ActiveAbilityPopover | null>(null);
  const [selectedMovepoolSpecies, setSelectedMovepoolSpecies] =
    useState<SpeciesData | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!popover) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopover(null);
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        popoverRef.current?.contains(target) ||
        target?.closest('[data-ability-chip="true"]')
      ) {
        return;
      }
      setPopover(null);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [popover]);

  const computePopoverPos = (el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(12, window.innerWidth - POPOVER_WIDTH - 12);
    const left = Math.min(Math.max(12, rect.left), maxLeft);
    const placeAbove = window.innerHeight - rect.bottom < 120;
    const top = placeAbove ? rect.top - 8 : rect.bottom + 8;
    return { left, top, placeAbove };
  };

  const openAbilityPopover = (
    key: string,
    abilityName: string,
    el: HTMLElement,
    pinned: boolean
  ) => {
    const pos = computePopoverPos(el);
    setPopover({
      key,
      name: abilityName,
      description:
        ABILITY_DESCRIPTIONS[abilityName] || 'No description available.',
      ...pos,
      pinned,
    });
  };

  const handleSortClick = (col: SortColumn) => {
    if (sortCol === col) {
      setSortAsc((prev) => !prev);
    } else {
      setSortCol(col);
      setSortAsc(col === 'name');
    }
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();

    const mapped = speciesList
      .filter((sp) => {
        if (formFilter === 'mega' && !sp.isMega) return false;
        if (formFilter === 'standard' && sp.isMega) return false;
        if (
          selectedType !== 'All' &&
          !sp.types.includes(selectedType as PokemonType)
        ) {
          return false;
        }
        if (
          q &&
          !sp.name.toLowerCase().includes(q) &&
          !sp.abilities.some((a) => a.toLowerCase().includes(q)) &&
          !sp.types.some((t) => t.toLowerCase().includes(q))
        ) {
          return false;
        }
        return true;
      })
      .map((sp) => {
        const hp = getInitialChampionsStat(sp, 'hp');
        const atk = getInitialChampionsStat(sp, 'atk');
        const def = getInitialChampionsStat(sp, 'def');
        const spa = getInitialChampionsStat(sp, 'spa');
        const spd = getInitialChampionsStat(sp, 'spd');
        const spe = getInitialChampionsStat(sp, 'spe');
        const total = hp + atk + def + spa + spd + spe;
        return { sp, hp, atk, def, spa, spd, spe, total };
      });

    mapped.sort((a, b) => {
      const cmp =
        sortCol === 'name'
          ? a.sp.name.localeCompare(b.sp.name)
          : a[sortCol] - b[sortCol];
      return sortAsc ? cmp : -cmp;
    });

    return mapped;
  }, [speciesList, query, selectedType, formFilter, sortCol, sortAsc]);

  const renderSortMarker = (col: SortColumn) => {
    if (sortCol !== col) return <span className="text-[#8F94A0] ml-1">↕</span>;
    return <span className="text-[#F4F4F5] ml-1">{sortAsc ? '↑' : '↓'}</span>;
  };

  return (
    <section
      aria-label="Pokémon Database"
      className="panel-elevated bg-[#14161A] border border-white/[0.07] rounded-lg flex-1 min-h-0 flex flex-col overflow-hidden"
    >
      <h2 className="sr-only">Pokémon Champions Database</h2>
      <div className="px-4 py-3 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            aria-label="Search Pokémon or Ability"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Pokémon or ability..."
            className="w-full sm:w-64 px-3 py-1.5 text-[13px] rounded-lg bg-[#1B1E24] border border-white/[0.07] text-[#F4F4F5] placeholder:text-[#8F94A0]"
          />

          <select
            aria-label="Filter by Type"
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="px-3 py-1.5 rounded-lg text-[13px] bg-[#1B1E24] border border-white/[0.07] text-[#F4F4F5]"
          >
            <option value="All">All Types</option>
            {ALL_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <div className="flex items-center bg-[#0B0C0E] border border-white/[0.07] p-0.5 rounded-lg text-[13px]">
            {(
              [
                ['all', 'All'],
                ['standard', 'Standard'],
                ['mega', 'Mega'],
              ] as const
            ).map(([key, label]) => {
              const active = formFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFormFilter(key)}
                  className={`px-3 py-1 rounded-md font-medium transition-colors ${
                    active
                      ? 'bg-[#F4F4F5] text-[#0B0C0E] font-semibold'
                      : 'text-[#A6AAB4] hover:text-[#F4F4F5]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="text-[13px] text-[#A6AAB4] tabular-nums">
          Showing <strong className="text-[#F4F4F5]">{rows.length}</strong> of{' '}
          {speciesList.length} (Lv. 50 Starting Stats, 0 SP)
        </div>
      </div>

      <div
        className="overflow-auto flex-1 min-h-0 max-h-[75vh] xl:max-h-none"
        onScroll={() => {
          if (popover) setPopover(null);
        }}
      >
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-[#14161A] border-b border-white/[0.07] text-[12px] font-semibold uppercase tracking-wider text-[#A6AAB4]">
            <tr>
              <th className="py-3 pl-4 pr-2 w-14">Sprite</th>
              <th className="py-3 px-3">
                <button
                  type="button"
                  onClick={() => handleSortClick('name')}
                  className="inline-flex items-center hover:text-[#F4F4F5]"
                >
                  <span>Pokémon (Click for Moves)</span>
                  {renderSortMarker('name')}
                </button>
              </th>
              <th className="py-3 px-3">Type</th>
              <th className="py-3 px-3">Abilities (Hover / Click)</th>
              {(
                [
                  ['hp', 'HP'],
                  ['atk', 'Atk'],
                  ['def', 'Def'],
                  ['spa', 'SpA'],
                  ['spd', 'SpD'],
                  ['spe', 'Spe'],
                  ['total', 'Total'],
                ] as [SortColumn, string][]
              ).map(([colKey, label]) => (
                <th key={colKey} className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSortClick(colKey)}
                    className={`inline-flex items-center justify-end ml-auto hover:text-[#F4F4F5] ${
                      sortCol === colKey ? 'text-[#F4F4F5]' : ''
                    }`}
                  >
                    <span>{label}</span>
                    {renderSortMarker(colKey)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-white/[0.05] text-[13px]">
            {rows.map(({ sp, hp, atk, def, spa, spd, spe, total }) => (
              <tr
                key={sp.id}
                onClick={(e) => {
                  const target = e.target as HTMLElement | null;
                  if (target?.closest('[data-ability-chip="true"]')) return;
                  setPopover(null);
                  setSelectedMovepoolSpecies(sp);
                }}
                className="hover:bg-[#1B1E24]/75 transition-colors cursor-pointer"
              >
                <td className="py-2 pl-4 pr-2">
                  <PokemonSprite species={sp} size="sm" />
                </td>

                <td className="py-2 px-3 font-semibold text-[#F4F4F5]">
                  <button
                    type="button"
                    aria-label={`View Champions movepool for ${sp.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPopover(null);
                      setSelectedMovepoolSpecies(sp);
                    }}
                    className="text-left hover:underline focus-visible:underline"
                  >
                    {sp.name}
                  </button>
                  {sp.isMega && (
                    <span className="ml-2 text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#1B1E24] border border-white/[0.07] text-[#D8DCE6]">
                      Mega
                    </span>
                  )}
                </td>

                <td className="py-2 px-3">
                  <div className="flex items-center gap-1.5">
                    {sp.types.map((t) => (
                      <span
                        key={t}
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${TYPE_BADGE_CLASSES[t]}`}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </td>

                <td className="py-2 px-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sp.abilities.map((ab) => {
                      const chipKey = `${sp.id}:${ab}`;
                      const isActive = popover?.key === chipKey;
                      return (
                        <button
                          key={ab}
                          type="button"
                          data-ability-chip="true"
                          aria-expanded={isActive}
                          aria-label={`View description for ability ${ab}`}
                          onMouseEnter={(e) => {
                            if (!popover?.pinned) {
                              openAbilityPopover(chipKey, ab, e.currentTarget, false);
                            }
                          }}
                          onMouseLeave={() => {
                            setPopover((prev) =>
                              prev && prev.key === chipKey && !prev.pinned ? null : prev
                            );
                          }}
                          onFocus={(e) => {
                            if (!popover?.pinned) {
                              openAbilityPopover(chipKey, ab, e.currentTarget, false);
                            }
                          }}
                          onBlur={() => {
                            setPopover((prev) =>
                              prev && prev.key === chipKey && !prev.pinned ? null : prev
                            );
                          }}
                          onClick={(e) => {
                            if (popover?.key === chipKey && popover.pinned) {
                              setPopover(null);
                            } else {
                              openAbilityPopover(chipKey, ab, e.currentTarget, true);
                            }
                          }}
                          className={`px-2 py-0.5 rounded-md text-[12px] font-medium border transition-colors ${
                            isActive
                              ? 'bg-[#252A34] text-[#F4F4F5] border-white/25'
                              : 'bg-[#1B1E24] text-[#D8DCE6] border-white/[0.07] hover:bg-[#252A34] hover:text-[#F4F4F5] hover:border-white/[0.15]'
                          }`}
                        >
                          {ab}
                        </button>
                      );
                    })}
                  </div>
                </td>

                <td
                  className={`py-2 px-3 text-right tabular-nums ${
                    sortCol === 'hp' ? 'font-bold text-[#F4F4F5]' : 'text-[#D8DCE6]'
                  }`}
                >
                  {hp}
                </td>
                <td
                  className={`py-2 px-3 text-right tabular-nums ${
                    sortCol === 'atk' ? 'font-bold text-[#F4F4F5]' : 'text-[#D8DCE6]'
                  }`}
                >
                  {atk}
                </td>
                <td
                  className={`py-2 px-3 text-right tabular-nums ${
                    sortCol === 'def' ? 'font-bold text-[#F4F4F5]' : 'text-[#D8DCE6]'
                  }`}
                >
                  {def}
                </td>
                <td
                  className={`py-2 px-3 text-right tabular-nums ${
                    sortCol === 'spa' ? 'font-bold text-[#F4F4F5]' : 'text-[#D8DCE6]'
                  }`}
                >
                  {spa}
                </td>
                <td
                  className={`py-2 px-3 text-right tabular-nums ${
                    sortCol === 'spd' ? 'font-bold text-[#F4F4F5]' : 'text-[#D8DCE6]'
                  }`}
                >
                  {spd}
                </td>
                <td
                  className={`py-2 px-3 text-right tabular-nums ${
                    sortCol === 'spe' ? 'font-bold text-[#F4F4F5]' : 'text-[#D8DCE6]'
                  }`}
                >
                  {spe}
                </td>
                <td className="py-2 px-3 text-right text-[14px] font-bold tabular-nums text-[#F4F4F5]">
                  {total}
                </td>
              </tr>
            ))}

            {rows.length === 0 && (
              <tr>
                <td colSpan={11} className="py-12 text-center space-y-2.5">
                  <p className="text-[13px] text-[#A6AAB4]">
                    No Pokémon match your active search or type filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setSelectedType('All');
                      setFormFilter('all');
                    }}
                    className="px-3.5 py-1.5 rounded-lg text-[13px] font-semibold bg-[#F4F4F5] text-[#0B0C0E]"
                  >
                    Reset filters
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {popover && (
        <div
          ref={popoverRef}
          role="tooltip"
          style={{
            left: `${popover.left}px`,
            top: `${popover.top}px`,
            width: `${POPOVER_WIDTH}px`,
          }}
          className={`fixed z-50 rounded-lg bg-[#1B1E24] border border-white/[0.14] px-3 py-2.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_12px_28px_rgba(0,0,0,0.6)] ${
            popover.placeAbove ? '-translate-y-full' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[13px] font-semibold text-[#F4F4F5]">
              {popover.name}
            </span>
            {popover.pinned && (
              <button
                type="button"
                aria-label="Close ability description"
                onClick={() => setPopover(null)}
                className="text-[11px] px-1.5 py-0.5 rounded bg-[#252A34] text-[#D8DCE6] hover:text-[#F4F4F5]"
              >
                Esc
              </button>
            )}
          </div>
          <p className="text-[12px] leading-relaxed text-[#D8DCE6]">
            {popover.description}
          </p>
        </div>
      )}
      {selectedMovepoolSpecies && (
        <PokemonMovepoolModal
          species={selectedMovepoolSpecies}
          movesMap={movesMap}
          onClose={() => setSelectedMovepoolSpecies(null)}
        />
      )}
    </section>
  );
};
