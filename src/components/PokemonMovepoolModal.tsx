import React, { useEffect, useId, useMemo, useState } from 'react';
import { MoveCategory, MoveData, PokemonType, SpeciesData } from '../types/pokemon';
import { getInitialChampionsStat } from '../utils/statEngine';
import { TYPE_BADGE_CLASSES, TYPE_GLOW_RGB } from '../utils/typeColors';
import { PokemonSprite } from './PokemonSprite';

type MoveSortCol = 'name' | 'type' | 'category' | 'basePower' | 'accuracy';

interface PokemonMovepoolModalProps {
  species: SpeciesData;
  movesMap: Map<string, MoveData>;
  onClose: () => void;
}

const CATEGORY_BADGE_CLASSES: Record<MoveCategory, string> = {
  Physical: 'bg-[#F97316]/15 text-[#FDBA74] border border-[#F97316]/30',
  Special: 'bg-[#3B82F6]/15 text-[#93C5FD] border border-[#3B82F6]/30',
  Status: 'bg-[#94A3B8]/15 text-[#E2E8F0] border border-[#94A3B8]/28',
};

function formatAccuracy(acc?: number | true): string {
  if (acc === true || acc === undefined) return '-';
  return `${acc}%`;
}

function getAccuracySortVal(acc?: number | true): number {
  if (acc === true || acc === undefined) return 101;
  return acc;
}

export const PokemonMovepoolModal: React.FC<PokemonMovepoolModalProps> = ({
  species,
  movesMap,
  onClose,
}) => {
  const headingId = useId();
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | MoveCategory>('All');
  const [sortCol, setSortCol] = useState<MoveSortCol>('basePower');
  const [sortAsc, setSortAsc] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const legalMoveObjects = useMemo(() => {
    const list: MoveData[] = [];
    for (const mvName of species.legalMoves) {
      const mv = movesMap.get(mvName);
      if (mv) list.push(mv);
    }
    return list;
  }, [species, movesMap]);

  const filteredMoves = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = legalMoveObjects.filter((mv) => {
      if (categoryFilter !== 'All' && mv.category !== categoryFilter) return false;
      if (
        q &&
        !mv.name.toLowerCase().includes(q) &&
        !mv.type.toLowerCase().includes(q) &&
        !(mv.description || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortCol === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortCol === 'type') cmp = a.type.localeCompare(b.type);
      else if (sortCol === 'category') cmp = a.category.localeCompare(b.category);
      else if (sortCol === 'basePower') cmp = a.basePower - b.basePower;
      else if (sortCol === 'accuracy') {
        cmp = getAccuracySortVal(a.accuracy) - getAccuracySortVal(b.accuracy);
      }
      if (cmp === 0) cmp = a.name.localeCompare(b.name);
      return sortAsc ? cmp : -cmp;
    });

    return list;
  }, [legalMoveObjects, query, categoryFilter, sortCol, sortAsc]);

  const handleSortClick = (col: MoveSortCol) => {
    if (sortCol === col) {
      setSortAsc((prev) => !prev);
    } else {
      setSortCol(col);
      setSortAsc(col === 'name' || col === 'type' || col === 'category');
    }
  };

  const renderSortMarker = (col: MoveSortCol) => {
    if (sortCol !== col) return <span className="text-[#8F94A0] ml-1">↕</span>;
    return <span className="text-[#F4F4F5] ml-1">{sortAsc ? '↑' : '↓'}</span>;
  };

  const primaryGlowRgb = TYPE_GLOW_RGB[species.types[0]] ?? '148, 163, 184';
  const statStrip = [
    ['HP', getInitialChampionsStat(species, 'hp')],
    ['Atk', getInitialChampionsStat(species, 'atk')],
    ['Def', getInitialChampionsStat(species, 'def')],
    ['SpA', getInitialChampionsStat(species, 'spa')],
    ['SpD', getInitialChampionsStat(species, 'spd')],
    ['Spe', getInitialChampionsStat(species, 'spe')],
  ] as const;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl max-h-[86vh] rounded-lg bg-[#14161A] border border-white/[0.12] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_25px_50px_-12px_rgba(0,0,0,0.7)] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="p-1.5 rounded-lg bg-[#1B1E24] border border-white/[0.09] shrink-0"
              style={{
                backgroundImage: `radial-gradient(circle at 50% 50%, rgba(${primaryGlowRgb}, 0.14) 0%, transparent 75%)`,
              }}
            >
              <PokemonSprite species={species} size="md" priority />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id={headingId}
                  className="text-[15px] font-bold text-[#F4F4F5] truncate"
                >
                  {species.name} Movepool
                </h2>
                <div className="flex items-center gap-1">
                  {species.types.map((t: PokemonType) => (
                    <span
                      key={t}
                      className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${TYPE_BADGE_CLASSES[t]}`}
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[12px] text-[#A6AAB4] tabular-nums">
                <span>Abilities: {species.abilities.join(' / ')}</span>
                <span>
                  Lv. 50 (0 SP):{' '}
                  {statStrip.map(([label, val], idx) => (
                    <span key={label}>
                      {idx > 0 ? ' · ' : ''}
                      {label} <strong className="text-[#E4E4E7]">{val}</strong>
                    </span>
                  ))}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close movepool dialog"
            className="px-2.5 py-1 rounded-md text-[12px] font-medium bg-[#1B1E24] border border-white/[0.08] text-[#D8DCE6] hover:text-[#F4F4F5] hover:bg-[#252A34]"
          >
            Esc
          </button>
        </div>

        {/* Search & Category Filter */}
        <div className="px-4 py-2.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2.5 shrink-0 bg-[#14161A]">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              autoFocus
              aria-label="Search legal moves"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search move, type, or effect..."
              className="w-full sm:w-60 px-3 py-1.5 text-[13px] rounded-lg bg-[#1B1E24] border border-white/[0.07] text-[#F4F4F5] placeholder:text-[#8F94A0]"
            />

            <div className="flex items-center bg-[#0B0C0E] border border-white/[0.07] p-0.5 rounded-lg text-[12px]">
              {(['All', 'Physical', 'Special', 'Status'] as const).map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                      active
                        ? 'bg-[#F4F4F5] text-[#0B0C0E] font-semibold'
                        : 'text-[#A6AAB4] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="text-[12px] text-[#A6AAB4] tabular-nums">
            Showing <strong className="text-[#F4F4F5]">{filteredMoves.length}</strong> of{' '}
            {legalMoveObjects.length} Champions legal moves
          </div>
        </div>

        {/* Movepool Table */}
        <div className="overflow-auto flex-1 min-h-0">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#14161A] border-b border-white/[0.07] text-[11px] font-semibold uppercase tracking-wider text-[#A6AAB4]">
              <tr>
                <th className="py-2.5 pl-4 pr-3">
                  <button
                    type="button"
                    onClick={() => handleSortClick('name')}
                    className="inline-flex items-center hover:text-[#F4F4F5]"
                  >
                    <span>Move</span>
                    {renderSortMarker('name')}
                  </button>
                </th>
                <th className="py-2.5 px-2.5">
                  <button
                    type="button"
                    onClick={() => handleSortClick('type')}
                    className="inline-flex items-center hover:text-[#F4F4F5]"
                  >
                    <span>Type</span>
                    {renderSortMarker('type')}
                  </button>
                </th>
                <th className="py-2.5 px-2.5">
                  <button
                    type="button"
                    onClick={() => handleSortClick('category')}
                    className="inline-flex items-center hover:text-[#F4F4F5]"
                  >
                    <span>Cat</span>
                    {renderSortMarker('category')}
                  </button>
                </th>
                <th className="py-2.5 px-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSortClick('basePower')}
                    className="inline-flex items-center justify-end ml-auto hover:text-[#F4F4F5]"
                  >
                    <span>Power</span>
                    {renderSortMarker('basePower')}
                  </button>
                </th>
                <th className="py-2.5 px-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => handleSortClick('accuracy')}
                    className="inline-flex items-center justify-end ml-auto hover:text-[#F4F4F5]"
                  >
                    <span>Acc</span>
                    {renderSortMarker('accuracy')}
                  </button>
                </th>
                <th className="py-2.5 pl-3 pr-4">Effect</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-white/[0.05] text-[13px]">
              {filteredMoves.map((mv) => {
                const isStab =
                  mv.category !== 'Status' && species.types.includes(mv.type);
                return (
                  <tr
                    key={mv.id}
                    className="hover:bg-[#1B1E24]/75 transition-colors"
                  >
                    <td className="py-2 pl-4 pr-3 font-semibold text-[#F4F4F5] whitespace-nowrap">
                      <span>{mv.name}</span>
                      {isStab && (
                        <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-950/85 text-emerald-300 border border-emerald-600/40">
                          STAB
                        </span>
                      )}
                      {mv.isSpread && (
                        <span className="ml-1.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#1B1E24] text-[#A6AAB4] border border-white/[0.08]">
                          Spread
                        </span>
                      )}
                      {mv.priority && mv.priority !== 0 ? (
                        <span className="ml-1.5 text-[10px] font-medium tabular-nums px-1.5 py-0.5 rounded bg-[#1B1E24] text-[#D8DCE6] border border-white/[0.08]">
                          {mv.priority > 0 ? `+${mv.priority}` : mv.priority}
                        </span>
                      ) : null}
                    </td>

                    <td className="py-2 px-2.5 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${TYPE_BADGE_CLASSES[mv.type]}`}
                      >
                        {mv.type}
                      </span>
                    </td>

                    <td className="py-2 px-2.5 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${CATEGORY_BADGE_CLASSES[mv.category]}`}
                      >
                        {mv.category}
                      </span>
                    </td>

                    <td className="py-2 px-2.5 text-right tabular-nums font-semibold text-[#F4F4F5]">
                      {mv.basePower > 0 ? mv.basePower : '-'}
                    </td>

                    <td className="py-2 px-2.5 text-right tabular-nums text-[#D8DCE6]">
                      {formatAccuracy(mv.accuracy)}
                    </td>

                    <td className="py-2 pl-3 pr-4 text-[12px] text-[#D8DCE6] leading-snug">
                      {mv.description || 'No additional effect.'}
                    </td>
                  </tr>
                );
              })}

              {filteredMoves.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center space-y-2">
                    <p className="text-[13px] text-[#A6AAB4]">
                      No legal moves match your active search or category filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setCategoryFilter('All');
                      }}
                      className="px-3 py-1 rounded-lg text-[12px] font-semibold bg-[#F4F4F5] text-[#0B0C0E]"
                    >
                      Reset filters
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
