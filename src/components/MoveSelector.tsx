import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MoveCategory, MoveData, PokemonType, SpeciesData } from '../types/pokemon';
import { TYPE_BADGE_CLASSES } from '../utils/typeColors';

interface MoveSelectorProps {
  slotIndex: number;
  selectedMoveName: string;
  isActiveMove: boolean;
  onSelectActive: () => void;
  onChangeMove: (moveName: string) => void;
  species: SpeciesData;
  ability: string;
  movesMap: Map<string, MoveData>;
}

interface MoveHoverTip {
  left: number;
  top: number;
  placeAbove: boolean;
}

const TOOLTIP_WIDTH = 296;

const CATEGORY_BADGE_CLASSES: Record<MoveCategory, string> = {
  Physical: 'bg-[#F97316]/15 text-[#FDBA74] border border-[#F97316]/30',
  Special: 'bg-[#3B82F6]/15 text-[#93C5FD] border border-[#3B82F6]/30',
  Status: 'bg-[#94A3B8]/15 text-[#E2E8F0] border border-[#94A3B8]/28',
};

export const MoveSelector: React.FC<MoveSelectorProps> = ({
  slotIndex,
  selectedMoveName,
  isActiveMove,
  onSelectActive,
  onChangeMove,
  species,
  ability,
  movesMap,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [hoverTip, setHoverTip] = useState<MoveHoverTip | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setHoverTip(null);
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const getEffectiveMoveType = (mv: MoveData): PokemonType => {
    let t: PokemonType = mv.type;
    if (mv.id === 'ragingbull') {
      if (species.id === 'taurospaldeacombat') t = 'Fighting';
      else if (species.id === 'taurospaldeablaze') t = 'Fire';
      else if (species.id === 'taurospaldeaaqua') t = 'Water';
    } else if (mv.id === 'aurawheel' && species.id === 'morpekohangry') {
      t = 'Dark';
    }
    if (mv.category === 'Status') return t;
    if (ability === 'Pixilate' && t === 'Normal') return 'Fairy';
    if (ability === 'Aerilate' && t === 'Normal') return 'Flying';
    if (ability === 'Refrigerate' && t === 'Normal') return 'Ice';
    if (ability === 'Galvanize' && t === 'Normal') return 'Electric';
    if (ability === 'Dragonize' && t === 'Normal') return 'Dragon';
    if (ability === 'Liquid Voice' && mv.isSound) return 'Water';
    return t;
  };

  const groupedMoves = useMemo(() => {
    const stab: MoveData[] = [];
    const coverage: MoveData[] = [];
    const support: MoveData[] = [];
    const q = query.trim().toLowerCase();

    for (const moveName of species.legalMoves) {
      const mv = movesMap.get(moveName);
      if (!mv) continue;
      const effType = getEffectiveMoveType(mv);
      if (
        q &&
        !mv.name.toLowerCase().includes(q) &&
        !effType.toLowerCase().includes(q)
      ) {
        continue;
      }

      if (mv.category === 'Status') support.push(mv);
      else if (species.types.includes(effType)) stab.push(mv);
      else coverage.push(mv);
    }

    return { stab, coverage, support };
  }, [species, ability, movesMap, query]);

  const currentMove = movesMap.get(selectedMoveName);
  const hasMove = Boolean(selectedMoveName && currentMove);
  const currentEffType = currentMove ? getEffectiveMoveType(currentMove) : 'Normal';
  const totalMatches =
    groupedMoves.stab.length + groupedMoves.coverage.length + groupedMoves.support.length;

  const showMoveTooltip = (el: HTMLElement) => {
    if (open || !currentMove) return;
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(12, window.innerWidth - TOOLTIP_WIDTH - 12);
    const left = Math.min(Math.max(12, rect.left), maxLeft);
    const placeAbove = window.innerHeight - rect.bottom < 130;
    const top = placeAbove ? rect.top - 8 : rect.bottom + 8;
    setHoverTip({ left, top, placeAbove });
  };

  const accLabel =
    currentMove?.accuracy === true || currentMove?.accuracy === undefined
      ? '-'
      : `${currentMove.accuracy}%`;

  return (
    <div ref={containerRef} className="relative flex items-center gap-2">
      <button
        type="button"
        disabled={!hasMove}
        onClick={onSelectActive}
        title={
          !hasMove
            ? 'Empty move slot'
            : isActiveMove
            ? 'Click to unselect active move'
            : 'Click to select as active move'
        }
        aria-label={
          !hasMove
            ? `Empty move slot ${slotIndex + 1}`
            : isActiveMove
            ? `Unselect move ${slotIndex + 1} (${selectedMoveName})`
            : `Select move ${slotIndex + 1} (${selectedMoveName}) as active attack`
        }
        aria-pressed={isActiveMove}
        className={`w-[18px] h-[18px] rounded-[5px] border flex items-center justify-center shrink-0 transition-colors disabled:opacity-40 ${
          isActiveMove
            ? 'border-[#F4F4F5] bg-[#F4F4F5]'
            : 'border-[#6E7485] bg-[#1B1E24] hover:border-[#A6AAB4]'
        }`}
      >
        {isActiveMove && <span className="w-2 h-2 rounded-[2px] bg-[#0B0C0E]" />}
      </button>

      <button
        type="button"
        aria-expanded={open}
        aria-label={`Choose move ${slotIndex + 1}, currently ${selectedMoveName || 'empty'}`}
        onMouseEnter={(e) => showMoveTooltip(e.currentTarget)}
        onMouseLeave={() => setHoverTip(null)}
        onFocus={(e) => showMoveTooltip(e.currentTarget)}
        onBlur={() => setHoverTip(null)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setHoverTip(null);
        }}
        onClick={() => {
          setHoverTip(null);
          setOpen((prev) => !prev);
          setQuery('');
        }}
        className={`flex-1 flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border text-[13px] transition-colors min-w-0 ${
          isActiveMove
            ? 'bg-[#22262E] border-white/25 text-[#F4F4F5] font-semibold'
            : 'bg-[#1B1E24] border-white/[0.07] hover:bg-[#22262E] text-[#E4E4E7]'
        }`}
      >
        <span className={`truncate ${!hasMove ? 'text-[#8F94A0]' : ''}`}>
          {selectedMoveName || '(Empty)'}
        </span>
        <div className="flex items-center gap-2 shrink-0 tabular-nums">
          {hasMove && (
            <span
              className={`text-[11px] font-medium px-2 py-0.5 rounded-md ${TYPE_BADGE_CLASSES[currentEffType]}`}
            >
              {currentEffType}
            </span>
          )}
          <span className="w-8 text-right text-[12px] text-[#A6AAB4]">
            {currentMove
              ? currentMove.basePower > 0
                ? currentMove.basePower
                : currentMove.category === 'Status'
                ? '-'
                : 'Var.'
              : '-'}
          </span>
          <svg
            aria-hidden="true"
            viewBox="0 0 12 12"
            className="w-3.5 h-3.5 text-[#A6AAB4]"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
          >
            <path d="M3 4.5L6 7.5L9 4.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      </button>

      {!open && hoverTip && currentMove && (
        <div
          role="tooltip"
          style={{
            left: `${hoverTip.left}px`,
            top: `${hoverTip.top}px`,
            width: `${TOOLTIP_WIDTH}px`,
          }}
          className={`pointer-events-none fixed z-50 rounded-lg bg-[#1B1E24] border border-white/[0.14] px-3 py-2.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_12px_28px_rgba(0,0,0,0.6)] ${
            hoverTip.placeAbove ? '-translate-y-full' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[13px] font-semibold text-[#F4F4F5] truncate">
              {currentMove.name}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <span
                className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${TYPE_BADGE_CLASSES[currentEffType]}`}
              >
                {currentEffType}
              </span>
              <span
                className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                  CATEGORY_BADGE_CLASSES[currentMove.category]
                }`}
              >
                {currentMove.category}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#A6AAB4] tabular-nums mb-1.5">
            <span>
              Power:{' '}
              <strong className="text-[#F4F4F5]">
                {currentMove.basePower > 0 ? currentMove.basePower : '-'}
              </strong>
            </span>
            <span>
              Acc: <strong className="text-[#F4F4F5]">{accLabel}</strong>
            </span>
            {currentMove.isSpread && <span>Spread</span>}
            {currentMove.isContact && <span>Contact</span>}
            {currentMove.priority && currentMove.priority !== 0 ? (
              <span>
                Priority:{' '}
                <strong className="text-[#F4F4F5]">
                  {currentMove.priority > 0
                    ? `+${currentMove.priority}`
                    : currentMove.priority}
                </strong>
              </span>
            ) : null}
          </div>

          <p className="text-[12px] leading-relaxed text-[#D8DCE6]">
            {currentMove.description || 'No additional effect.'}
          </p>
        </div>
      )}

      {open && (
        <div className="absolute left-6 right-0 top-full mt-1 z-40 rounded-lg border border-white/[0.12] bg-[#14161A] shadow-xl overflow-hidden">
          <div className="p-2 border-b border-white/[0.07]">
            <input
              type="text"
              autoFocus
              aria-label="Filter legal moves"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search move or type..."
              className="w-full px-3 py-1.5 text-[13px] rounded-md bg-[#1B1E24] border border-white/[0.07] text-[#F4F4F5] placeholder:text-[#8F94A0]"
            />
          </div>

          <div className="max-h-56 overflow-y-auto p-1.5 space-y-1.5">
            {(
              [
                ['STAB', groupedMoves.stab],
                ['Coverage', groupedMoves.coverage],
                ['Support', groupedMoves.support],
              ] as [string, MoveData[]][]
            ).map(([label, list]) =>
              list.length > 0 ? (
                <div key={label}>
                  <div className="px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#A6AAB4]">
                    {label}
                  </div>
                  {list.map((mv) => {
                    const effType = getEffectiveMoveType(mv);
                    const selected = mv.name === selectedMoveName;
                    return (
                      <button
                        key={mv.id}
                        type="button"
                        onClick={() => {
                          onChangeMove(mv.name);
                          setOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[13px] ${
                          selected
                            ? 'bg-[#252A34] text-[#F4F4F5] font-semibold ring-1 ring-inset ring-white/20'
                            : 'hover:bg-[#1B1E24] text-[#E4E4E7]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`text-[11px] font-medium px-1.5 py-0.5 rounded-md w-16 text-center shrink-0 ${TYPE_BADGE_CLASSES[effType]}`}
                          >
                            {effType}
                          </span>
                          <span className="truncate">{mv.name}</span>
                        </div>
                        <span
                          className={`text-[12px] tabular-nums shrink-0 ${
                            selected ? 'text-[#E4E4E7]' : 'text-[#A6AAB4]'
                          }`}
                        >
                          {mv.basePower > 0
                            ? `${mv.basePower} BP`
                            : mv.category === 'Status'
                            ? 'Status'
                            : 'Var.'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null
            )}

            {totalMatches === 0 && (
              <div className="p-3 text-center text-[13px] text-[#A6AAB4] space-y-2">
                <p>No legal move matches "{query}".</p>
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="px-2.5 py-1 rounded-md bg-[#1B1E24] text-[#F4F4F5] hover:bg-[#232730]"
                >
                  Clear search
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
