import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import abilitiesRaw from '../data/abilities.json';
import {
  BoostableStatKey,
  ItemData,
  MoveData,
  PokemonBuild,
  SpeciesData,
  StatKey,
} from '../types/pokemon';
import { getCurrentHPFromPercent } from '../utils/damageEngine';
import {
  applyStatStage,
  calcAllActualStats,
  calcBuildEffectiveSpeed,
  clampStatSP,
  createBuildFromSpecies,
  findNatureByModifiers,
  getInitialChampionsStat,
  getNatureInfo,
  getTotalSP,
  MAX_SP_PER_STAT,
  MAX_TOTAL_SP,
  NATURES,
} from '../utils/statEngine';
import { MoveSelector } from './MoveSelector';
import { PokemonSprite } from './PokemonSprite';
import { TYPE_BADGE_CLASSES, TYPE_GLOW_RGB } from '../utils/typeColors';

interface PokemonEditorProps {
  title: string;
  build: PokemonBuild;
  onChangeBuild: (next: PokemonBuild) => void;
  onImportClick: () => void;
  onExportClick: () => void;
  speciesList: SpeciesData[];
  speciesMap: Map<string, SpeciesData>;
  itemsList: ItemData[];
  movesMap: Map<string, MoveData>;
}

const STAT_ROWS: { key: StatKey; label: string; boostable: boolean }[] = [
  { key: 'hp', label: 'HP', boostable: false },
  { key: 'atk', label: 'Atk', boostable: true },
  { key: 'def', label: 'Def', boostable: true },
  { key: 'spa', label: 'SpA', boostable: true },
  { key: 'spd', label: 'SpD', boostable: true },
  { key: 'spe', label: 'Spe', boostable: true },
];

const STAGES = [6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5, -6];
const ABILITY_DESCRIPTIONS = abilitiesRaw as Record<string, string>;
const INFO_POPOVER_WIDTH = 272;

interface InfoPopoverState {
  kind: 'item' | 'ability';
  title: string;
  tag?: string;
  description: string;
  left: number;
  top: number;
  placeAbove: boolean;
  pinned: boolean;
}

export const PokemonEditor: React.FC<PokemonEditorProps> = ({
  title,
  build,
  onChangeBuild,
  onImportClick,
  onExportClick,
  speciesList,
  speciesMap,
  itemsList,
  movesMap,
}) => {
  const uidPrefix = useId();
  const [speciesOpen, setSpeciesOpen] = useState(false);
  const [speciesQuery, setSpeciesQuery] = useState('');
  const [infoPopover, setInfoPopover] = useState<InfoPopoverState | null>(null);
  const [hpInput, setHpInput] = useState<string>(
    String(Math.max(1, Math.min(100, build.hpPercent ?? 100)))
  );
  const pickerRef = useRef<HTMLDivElement>(null);
  const infoPopoverRef = useRef<HTMLDivElement>(null);

  const hpPctSynced = Math.max(1, Math.min(100, build.hpPercent ?? 100));
  useEffect(() => {
    setHpInput(String(hpPctSynced));
  }, [hpPctSynced]);

  useEffect(() => {
    if (!infoPopover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoPopover(null);
    };
    const onOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        infoPopoverRef.current?.contains(target) ||
        target?.closest(`[data-info-trigger="${uidPrefix}"]`)
      ) {
        return;
      }
      setInfoPopover(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onOutside);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onOutside);
    };
  }, [infoPopover, uidPrefix]);

  const openInfoPopover = (
    kind: 'item' | 'ability',
    el: HTMLElement,
    pinned: boolean
  ) => {
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(12, window.innerWidth - INFO_POPOVER_WIDTH - 12);
    const left = Math.min(Math.max(12, rect.left - INFO_POPOVER_WIDTH + rect.width), maxLeft);
    const placeAbove = window.innerHeight - rect.bottom < 120;
    const top = placeAbove ? rect.top - 8 : rect.bottom + 8;

    if (kind === 'item') {
      const itemObj = itemsList.find((it) => it.name === build.item);
      setInfoPopover({
        kind,
        title: build.item,
        tag: itemObj?.category,
        description: itemObj?.description || 'No description available.',
        left,
        top,
        placeAbove,
        pinned,
      });
    } else {
      setInfoPopover({
        kind,
        title: build.ability,
        tag: 'Ability',
        description:
          ABILITY_DESCRIPTIONS[build.ability] || 'No description available.',
        left,
        top,
        placeAbove,
        pinned,
      });
    }
  };

  useEffect(() => {
    if (!speciesOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setSpeciesOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSpeciesOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [speciesOpen]);

  const species = speciesMap.get(build.speciesId) ?? speciesList[0];
  const actualStats = useMemo(() => calcAllActualStats(species, build), [species, build]);
  const natureInfo = useMemo(() => getNatureInfo(build.nature), [build.nature]);
  const totalSP = getTotalSP(build.sp);
  const remainingSP = MAX_TOTAL_SP - totalSP;
  const isOverQuota = totalSP > MAX_TOTAL_SP;

  const relatedForms = useMemo(() => {
    const root = species.baseSpecies ?? species.name;
    return speciesList.filter((s) => s.name === root || s.baseSpecies === root);
  }, [species, speciesList]);

  const filteredSpecies = useMemo(() => {
    const q = speciesQuery.trim().toLowerCase();
    if (!q) return speciesList;
    return speciesList.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.types.some((t) => t.toLowerCase().includes(q)) ||
        s.abilities.some((a) => a.toLowerCase().includes(q))
    );
  }, [speciesList, speciesQuery]);

  const handleSelectSpecies = (nextSpecies: SpeciesData) => {
    const isSameFamily =
      (nextSpecies.baseSpecies ?? nextSpecies.name) ===
      (species.baseSpecies ?? species.name);

    if (isSameFamily) {
      const nextItem = nextSpecies.requiredItem
        ? nextSpecies.requiredItem
        : species.requiredItem
        ? nextSpecies.defaultSet?.item ?? 'Sitrus Berry'
        : build.item;
      const nextAbility = nextSpecies.abilities.includes(build.ability)
        ? build.ability
        : nextSpecies.abilities[0];
      const usedMoves = new Set<string>();
      const nextMoves = build.moves.map((mv) => {
        if (mv && nextSpecies.legalMoves.includes(mv) && !usedMoves.has(mv)) {
          usedMoves.add(mv);
          return mv;
        }
        const replacement = nextSpecies.legalMoves.find((lm) => !usedMoves.has(lm));
        if (replacement) {
          usedMoves.add(replacement);
          return replacement;
        }
        return '';
      }) as [string, string, string, string];

      let nextStatus = build.status;
      if (nextItem === 'Flame Orb') {
        nextStatus = 'Burn';
      } else if (nextItem === 'Toxic Orb') {
        nextStatus = 'Poison';
      } else if (build.item === 'Flame Orb' || build.item === 'Toxic Orb') {
        nextStatus = 'None';
      }

      onChangeBuild({
        ...build,
        speciesId: nextSpecies.id,
        item: nextItem,
        ability: nextAbility,
        status: nextStatus,
        moves: nextMoves,
      });
    } else {
      onChangeBuild(createBuildFromSpecies(nextSpecies, build.uid));
    }
    setSpeciesOpen(false);
  };

  const handleSPChange = (stat: StatKey, requestedVal: number) => {
    onChangeBuild({ ...build, sp: clampStatSP(build.sp, stat, requestedVal) });
  };

  const handleNatureSignClick = (stat: BoostableStatKey, dir: 'plus' | 'minus') => {
    let nextPlus = natureInfo.plus;
    let nextMinus = natureInfo.minus;
    if (dir === 'plus') {
      if (nextPlus === stat) {
        nextPlus = null;
        nextMinus = null;
      } else {
        nextPlus = stat;
        if (!nextMinus || nextMinus === stat) nextMinus = stat === 'atk' ? 'spa' : 'atk';
      }
    } else {
      if (nextMinus === stat) {
        nextPlus = null;
        nextMinus = null;
      } else {
        nextMinus = stat;
        if (!nextPlus || nextPlus === stat) nextPlus = stat === 'spa' ? 'atk' : 'spa';
      }
    }
    onChangeBuild({ ...build, nature: findNatureByModifiers(nextPlus, nextMinus) });
  };

  const selectableItems = useMemo(() => {
    if (species.isMega && species.requiredItem) {
      return itemsList.filter((i) => i.name === species.requiredItem);
    }
    return itemsList.filter((i) => i.category !== 'Mega Stone');
  }, [species, itemsList]);

  const hpPct = Math.max(1, Math.min(100, build.hpPercent ?? 100));
  const maxHp = actualStats.hp;
  const curHp = getCurrentHPFromPercent(maxHp, hpPct);
  const hpTrackColor =
    hpPct > 50 ? '#34D399' : hpPct > 20 ? '#FBBF24' : '#FB7185';
  const isBurned =
    build.status === 'Burn' ||
    (build.status === 'None' && build.item === 'Flame Orb');
  const isPoisoned =
    build.status === 'Poison' ||
    (build.status === 'None' && build.item === 'Toxic Orb');
  const isParalyzed = build.status === 'Paralysis';
  const primaryGlowRgb = TYPE_GLOW_RGB[species.types[0]] ?? '148, 163, 184';

  const isDondozo = species.id === 'dondozo';
  const hasCommanderAll =
    build.stages.atk >= 2 &&
    build.stages.def >= 2 &&
    build.stages.spa >= 2 &&
    build.stages.spd >= 2 &&
    build.stages.spe >= 2;
  const isOrderUpCurly = hasCommanderAll && build.stages.atk >= 3;
  const isOrderUpDroopy = hasCommanderAll && build.stages.def >= 3;
  const isOrderUpStretchy = hasCommanderAll && build.stages.spe >= 3;

  const isWPActive = build.stages.atk >= 2 && build.stages.spa >= 2;
  const isAdrenalineActive = build.stages.spe >= 1;
  const isSpecialOrderActive = build.stages.spa >= 1;
  const isBattleBondActive =
    build.stages.atk >= 1 && build.stages.spa >= 1 && build.stages.spe >= 1;
  const isWaterCompactionActive = build.stages.def >= 2;

  const handleToggleCommander = () => {
    onChangeBuild({
      ...build,
      stages: hasCommanderAll
        ? { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
        : { atk: 2, def: 2, spa: 2, spd: 2, spe: 2 },
    });
  };

  const handleToggleOrderUp = (stat: 'atk' | 'def' | 'spe') => {
    const isAlreadyActive = hasCommanderAll && build.stages[stat] >= 3;
    if (isAlreadyActive) {
      onChangeBuild({
        ...build,
        stages: { atk: 2, def: 2, spa: 2, spd: 2, spe: 2 },
      });
    } else {
      onChangeBuild({
        ...build,
        stages: {
          atk: stat === 'atk' ? 3 : 2,
          def: stat === 'def' ? 3 : 2,
          spa: 2,
          spd: 2,
          spe: stat === 'spe' ? 3 : 2,
        },
      });
    }
  };

  const handleItemChange = (nextItem: string) => {
    let nextStatus = build.status;
    if (nextItem === 'Flame Orb') {
      nextStatus = 'Burn';
    } else if (nextItem === 'Toxic Orb') {
      nextStatus = 'Poison';
    } else if (build.item === 'Flame Orb' || build.item === 'Toxic Orb') {
      nextStatus = 'None';
    }
    onChangeBuild({ ...build, item: nextItem, status: nextStatus });
  };

  return (
    <section
      aria-label={title}
      className="panel-elevated bg-[#14161A] border border-white/[0.07] rounded-lg p-4 h-full flex flex-col justify-between gap-3.5"
    >
      {/* Top Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.07]">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[14px] font-semibold text-[#F4F4F5]">{title}</h2>

          {relatedForms.length > 1 && (
            <div className="flex items-center gap-1">
              {relatedForms.map((f) => {
                const active = f.id === species.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectSpecies(f)}
                    className={`px-2.5 py-0.5 rounded-md text-[12px] font-medium border transition-colors ${
                      active
                        ? 'bg-[#F4F4F5] text-[#0B0C0E] border-white font-semibold'
                        : 'bg-[#1B1E24] text-[#A6AAB4] border-white/[0.07] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {f.name.replace(`${species.baseSpecies ?? species.name}-`, '')}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={`text-[12px] font-medium tabular-nums px-2.5 py-1 rounded-md bg-[#1B1E24] border ${
              isOverQuota
                ? 'text-rose-300 border-rose-600/60'
                : 'text-[#E4E4E7] border-white/[0.07]'
            }`}
          >
            Allocated: {totalSP} / {MAX_TOTAL_SP} SP
          </span>

          <button
            type="button"
            onClick={() =>
              onChangeBuild({
                ...build,
                sp: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
                stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
                activeMoveIndex: null,
              })
            }
            className="px-2.5 py-1 rounded-md text-[12px] font-medium bg-[#1B1E24] border border-white/[0.07] hover:bg-[#232730] text-[#D8DCE6]"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={onImportClick}
            className="px-2.5 py-1 rounded-md text-[12px] font-medium bg-[#1B1E24] border border-white/[0.07] hover:bg-[#232730] text-[#D8DCE6]"
          >
            Import
          </button>
          <button
            type="button"
            onClick={onExportClick}
            className="px-2.5 py-1 rounded-md text-[12px] font-medium bg-[#1B1E24] border border-white/[0.07] hover:bg-[#232730] text-[#D8DCE6]"
          >
            Export
          </button>
        </div>
      </div>

      {/* Middle Setup Grid: Left (Pokemon, Item, Ability, HP%) | Right (4 Moves) */}
      <div className="grid grid-cols-1 md:grid-cols-12 lg:grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
        <div className="md:col-span-6 lg:col-span-1 xl:col-span-6 space-y-2.5">
          <div className="flex items-center gap-3">
            <div className="relative flex items-center justify-center shrink-0">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-3 rounded-full blur-md"
                style={{
                  background: `radial-gradient(circle, rgba(${primaryGlowRgb}, 0.14) 0%, rgba(${primaryGlowRgb}, 0.05) 55%, transparent 75%)`,
                }}
              />
              <div
                className="relative p-1.5 rounded-lg bg-[#1B1E24] border border-white/[0.09] overflow-hidden"
                style={{
                  backgroundImage: `radial-gradient(circle at 50% 50%, rgba(${primaryGlowRgb}, 0.12) 0%, transparent 75%)`,
                }}
              >
                <PokemonSprite species={species} size="lg" priority />
              </div>
            </div>

            <div ref={pickerRef} className="relative flex-1 min-w-0">
              <button
                type="button"
                aria-expanded={speciesOpen}
                aria-label={`Select Pokémon, currently ${species.name}`}
                onClick={() => {
                  setSpeciesOpen((o) => !o);
                  setSpeciesQuery('');
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#1B1E24] border border-white/[0.07] hover:bg-[#232730] text-left"
              >
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[#F4F4F5] truncate">
                    {species.name}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    {species.types.map((t) => (
                      <span
                        key={t}
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md leading-tight ${TYPE_BADGE_CLASSES[t]}`}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 12 12"
                  className="w-4 h-4 text-[#A6AAB4] shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                >
                  <path d="M3 4.5L6 7.5L9 4.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>

              {speciesOpen && (
                <div className="absolute left-0 right-0 mt-1 z-40 rounded-lg border border-white/[0.12] bg-[#14161A] shadow-xl overflow-hidden">
                  <div className="p-2 border-b border-white/[0.07]">
                    <input
                      type="text"
                      autoFocus
                      aria-label="Search Pokémon"
                      value={speciesQuery}
                      onChange={(e) => setSpeciesQuery(e.target.value)}
                      placeholder="Search Pokémon, type, or ability..."
                      className="w-full px-3 py-1.5 text-[13px] rounded-md bg-[#1B1E24] border border-white/[0.07] text-[#F4F4F5] placeholder:text-[#8F94A0]"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
                    {filteredSpecies.map((sp) => {
                      const selected = sp.id === species.id;
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => handleSelectSpecies(sp)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-[13px] ${
                            selected
                              ? 'bg-[#252A34] text-[#F4F4F5] font-semibold ring-1 ring-inset ring-white/20'
                              : 'hover:bg-[#1B1E24] text-[#E4E4E7]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <PokemonSprite species={sp} size="sm" />
                            <span className="truncate">{sp.name}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {sp.types.map((t) => (
                              <span
                                key={t}
                                className={`text-[11px] font-medium px-1.5 py-0.5 rounded-md leading-tight ${TYPE_BADGE_CLASSES[t]}`}
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        </button>
                      );
                    })}

                    {filteredSpecies.length === 0 && (
                      <div className="p-3 text-center text-[13px] text-[#A6AAB4] space-y-2">
                        <p>No Pokémon matches "{speciesQuery}".</p>
                        <button
                          type="button"
                          onClick={() => setSpeciesQuery('')}
                          className="px-2.5 py-1 rounded-md bg-[#1B1E24] text-[#F4F4F5]"
                        >
                          Reset search
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <label
                  htmlFor={`${uidPrefix}-item`}
                  className="block text-[12px] font-medium text-[#A6AAB4]"
                >
                  Item
                </label>
                <button
                  type="button"
                  data-info-trigger={uidPrefix}
                  aria-expanded={infoPopover?.kind === 'item'}
                  aria-label={`View description for item ${build.item}`}
                  onMouseEnter={(e) => {
                    if (!infoPopover?.pinned) openInfoPopover('item', e.currentTarget, false);
                  }}
                  onMouseLeave={() => {
                    setInfoPopover((prev) =>
                      prev && prev.kind === 'item' && !prev.pinned ? null : prev
                    );
                  }}
                  onFocus={(e) => {
                    if (!infoPopover?.pinned) openInfoPopover('item', e.currentTarget, false);
                  }}
                  onBlur={() => {
                    setInfoPopover((prev) =>
                      prev && prev.kind === 'item' && !prev.pinned ? null : prev
                    );
                  }}
                  onClick={(e) => {
                    if (infoPopover?.kind === 'item' && infoPopover.pinned) {
                      setInfoPopover(null);
                    } else {
                      openInfoPopover('item', e.currentTarget, true);
                    }
                  }}
                  className={`w-4 h-4 rounded-full text-[10px] font-semibold leading-none inline-flex items-center justify-center border transition-colors ${
                    infoPopover?.kind === 'item'
                      ? 'bg-[#252A34] text-[#F4F4F5] border-white/30'
                      : 'bg-[#1B1E24] text-[#A6AAB4] border-white/[0.12] hover:bg-[#252A34] hover:text-[#F4F4F5]'
                  }`}
                >
                  ?
                </button>
              </div>
              <select
                id={`${uidPrefix}-item`}
                value={build.item}
                disabled={Boolean(species.isMega && species.requiredItem)}
                onChange={(e) => {
                  handleItemChange(e.target.value);
                  if (infoPopover?.kind === 'item') setInfoPopover(null);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-[13px] bg-[#1B1E24] border border-white/[0.07] text-[#F4F4F5] disabled:opacity-70"
              >
                {selectableItems.map((it) => (
                  <option key={it.id} value={it.name}>
                    {it.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <label
                  htmlFor={`${uidPrefix}-ability`}
                  className="block text-[12px] font-medium text-[#A6AAB4]"
                >
                  Ability
                </label>
                <button
                  type="button"
                  data-info-trigger={uidPrefix}
                  aria-expanded={infoPopover?.kind === 'ability'}
                  aria-label={`View description for ability ${build.ability}`}
                  onMouseEnter={(e) => {
                    if (!infoPopover?.pinned) openInfoPopover('ability', e.currentTarget, false);
                  }}
                  onMouseLeave={() => {
                    setInfoPopover((prev) =>
                      prev && prev.kind === 'ability' && !prev.pinned ? null : prev
                    );
                  }}
                  onFocus={(e) => {
                    if (!infoPopover?.pinned) openInfoPopover('ability', e.currentTarget, false);
                  }}
                  onBlur={() => {
                    setInfoPopover((prev) =>
                      prev && prev.kind === 'ability' && !prev.pinned ? null : prev
                    );
                  }}
                  onClick={(e) => {
                    if (infoPopover?.kind === 'ability' && infoPopover.pinned) {
                      setInfoPopover(null);
                    } else {
                      openInfoPopover('ability', e.currentTarget, true);
                    }
                  }}
                  className={`w-4 h-4 rounded-full text-[10px] font-semibold leading-none inline-flex items-center justify-center border transition-colors ${
                    infoPopover?.kind === 'ability'
                      ? 'bg-[#252A34] text-[#F4F4F5] border-white/30'
                      : 'bg-[#1B1E24] text-[#A6AAB4] border-white/[0.12] hover:bg-[#252A34] hover:text-[#F4F4F5]'
                  }`}
                >
                  ?
                </button>
              </div>
              <select
                id={`${uidPrefix}-ability`}
                value={build.ability}
                onChange={(e) => {
                  onChangeBuild({ ...build, ability: e.target.value });
                  if (infoPopover?.kind === 'ability') setInfoPopover(null);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg text-[13px] bg-[#1B1E24] border border-white/[0.07] text-[#F4F4F5]"
              >
                {species.abilities.map((ab) => (
                  <option key={ab} value={ab}>
                    {ab}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Current HP % & Status */}
          <div className="space-y-1.5 pt-0.5">
            <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
              <label
                htmlFor={`${uidPrefix}-hp-pct`}
                className="font-medium text-[#A6AAB4] tabular-nums"
              >
                HP: <strong className="text-[#F4F4F5]">{curHp}/{maxHp}</strong> ({hpPct}%)
              </label>

              <div className="flex flex-wrap items-center gap-1">
                {[100, 50, 10].map((preset) => {
                  const active = hpPct === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onChangeBuild({ ...build, hpPercent: preset })}
                      className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium tabular-nums border ${
                        active
                          ? 'bg-[#F4F4F5] text-[#0B0C0E] border-white font-semibold'
                          : 'bg-[#1B1E24] text-[#A6AAB4] border-white/[0.07] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {preset}%
                    </button>
                  );
                })}

                <button
                  type="button"
                  disabled={build.item === 'Flame Orb'}
                  aria-pressed={isBurned}
                  aria-label="Toggle Burned status"
                  title={
                    build.item === 'Flame Orb'
                      ? 'Automatically activated by Flame Orb'
                      : 'Toggle Burned status (0.5x Physical, Guts, Facade, Hex)'
                  }
                  onClick={() =>
                    onChangeBuild({
                      ...build,
                      status: isBurned ? 'None' : 'Burn',
                    })
                  }
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium border transition-colors disabled:opacity-80 ${
                    isBurned
                      ? 'bg-[#F97316]/22 text-[#FFEDD5] border-[#FB923C]/50 font-semibold'
                      : 'bg-[#1B1E24] text-[#A6AAB4] border-white/[0.07] hover:text-[#F4F4F5]'
                  }`}
                >
                  Burn
                </button>

                <button
                  type="button"
                  disabled={build.item === 'Toxic Orb'}
                  aria-pressed={isPoisoned}
                  aria-label="Toggle Poisoned status"
                  title={
                    build.item === 'Toxic Orb'
                      ? 'Automatically activated by Toxic Orb'
                      : 'Toggle Poisoned status (Toxic Boost, Guts, Facade, Venoshock, Hex)'
                  }
                  onClick={() =>
                    onChangeBuild({
                      ...build,
                      status: isPoisoned ? 'None' : 'Poison',
                    })
                  }
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium border transition-colors disabled:opacity-80 ${
                    isPoisoned
                      ? 'bg-[#A855F7]/22 text-[#E9D5FF] border-[#C084FC]/50 font-semibold'
                      : 'bg-[#1B1E24] text-[#A6AAB4] border-white/[0.07] hover:text-[#F4F4F5]'
                  }`}
                >
                  Poison
                </button>

                <button
                  type="button"
                  aria-pressed={isParalyzed}
                  aria-label="Toggle Paralyzed status"
                  title="Toggle Paralyzed status (Speed 0.5x, Facade, Guts, Quick Feet, Hex, Infernal Parade)"
                  onClick={() =>
                    onChangeBuild({
                      ...build,
                      status: isParalyzed ? 'None' : 'Paralysis',
                    })
                  }
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-medium border transition-colors ${
                    isParalyzed
                      ? 'bg-[#EAB308]/22 text-[#FEF08A] border-[#FACC15]/50 font-semibold'
                      : 'bg-[#1B1E24] text-[#A6AAB4] border-white/[0.07] hover:text-[#F4F4F5]'
                  }`}
                >
                  Para
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                id={`${uidPrefix}-hp-pct`}
                type="range"
                min={1}
                max={100}
                value={hpPct}
                onChange={(e) =>
                  onChangeBuild({
                    ...build,
                    hpPercent: parseInt(e.target.value, 10),
                  })
                }
                className="sp-slider flex-1"
                style={{
                  background: `linear-gradient(to right, ${hpTrackColor} ${hpPct}%, #1B1E24 ${hpPct}%)`,
                }}
              />
              <input
                type="number"
                aria-label="HP percentage"
                min={1}
                max={100}
                value={hpInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  setHpInput(raw);
                  if (raw.trim() === '') return;
                  const parsed = parseInt(raw, 10);
                  if (!Number.isNaN(parsed)) {
                    onChangeBuild({
                      ...build,
                      hpPercent: Math.max(1, Math.min(100, parsed)),
                    });
                  }
                }}
                onBlur={() => {
                  const parsed = parseInt(hpInput, 10);
                  const clamped = Number.isNaN(parsed)
                    ? hpPct
                    : Math.max(1, Math.min(100, parsed));
                  setHpInput(String(clamped));
                  if (clamped !== hpPct) {
                    onChangeBuild({ ...build, hpPercent: clamped });
                  }
                }}
                className="w-12 py-1 text-center text-[12px] tabular-nums rounded-md bg-[#1B1E24] border border-white/[0.07] text-[#F4F4F5]"
              />
            </div>
          </div>
        </div>

        {/* Right 6 cols: 4 Legal Moves */}
        <div className="md:col-span-6 lg:col-span-1 xl:col-span-6 space-y-1.5">
          <div className="flex items-center justify-between text-[12px] font-medium text-[#A6AAB4] px-1">
            <span className="pl-6">Moves</span>
            <span className="pr-5">Type / BP</span>
          </div>
          <div className="space-y-2">
            {build.moves.map((mvName, idx) => (
              <MoveSelector
                key={idx}
                slotIndex={idx}
                selectedMoveName={mvName}
                isActiveMove={build.activeMoveIndex === idx}
                onSelectActive={() =>
                  onChangeBuild({
                    ...build,
                    activeMoveIndex: build.activeMoveIndex === idx ? null : idx,
                  })
                }
                onChangeMove={(nextMv) => {
                  const nextMoves = [...build.moves] as [
                    string,
                    string,
                    string,
                    string,
                  ];
                  nextMoves[idx] = nextMv;
                  onChangeBuild({
                    ...build,
                    moves: nextMoves,
                    activeMoveIndex: idx,
                  });
                }}
                species={species}
                ability={build.ability}
                movesMap={movesMap}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Stat Table: 13-14px labels, 15px bold tabular-nums Final Stat, expands evenly */}
      <div className="pt-3 border-t border-white/[0.07] flex-1 flex flex-col justify-between gap-2">
        <div className="grid grid-cols-[34px_48px_42px_1fr_44px_40px] sm:grid-cols-[40px_42px_54px_48px_1fr_52px_42px] items-center gap-1.5 sm:gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#A6AAB4]">
          <span>Stat</span>
          <span className="hidden sm:block text-right">Start</span>
          <span className="text-center">Stage</span>
          <span className="text-center">+SP</span>
          <span>SP (0-32)</span>
          <span className="text-right">Final</span>
          <span className="text-center">+/-</span>
        </div>

        <div className="flex-1 flex flex-col justify-evenly gap-1.5">
          {STAT_ROWS.map((row) => {
            const initialVal = getInitialChampionsStat(species, row.key);
            const spVal = build.sp[row.key];
            const rawStat = actualStats[row.key];
            const stage = row.boostable
              ? build.stages[row.key as BoostableStatKey]
              : 0;
            const finalStat =
              row.key === 'spe'
                ? calcBuildEffectiveSpeed(species, build)
                : row.boostable && stage !== 0
                ? applyStatStage(rawStat, stage)
                : rawStat;
            const hasSpeedMod = row.key === 'spe' && finalStat !== rawStat;

            const isPlus = natureInfo.plus === row.key;
            const isMinus = natureInfo.minus === row.key;
            const maxAllowed = Math.min(MAX_SP_PER_STAT, spVal + remainingSP);
            const sliderPct = (spVal / MAX_SP_PER_STAT) * 100;

            return (
              <div
                key={row.key}
                className="grid grid-cols-[34px_48px_42px_1fr_44px_40px] sm:grid-cols-[40px_42px_54px_48px_1fr_52px_42px] items-center gap-1.5 sm:gap-2 py-0.5"
              >
                <span
                  className={`text-[13px] font-semibold ${
                    isPlus
                      ? 'text-emerald-300'
                      : isMinus
                      ? 'text-rose-300'
                      : 'text-[#E4E4E7]'
                  }`}
                >
                  {row.label}
                </span>

                <span className="hidden sm:block text-[13px] tabular-nums text-[#A6AAB4] text-right">
                  {initialVal}
                </span>

                {row.boostable ? (
                  <select
                    aria-label={`${row.label} stage`}
                    value={stage}
                    onChange={(e) =>
                      onChangeBuild({
                        ...build,
                        stages: {
                          ...build.stages,
                          [row.key]: parseInt(e.target.value, 10),
                        },
                      })
                    }
                    className={`py-1 rounded-md text-[12px] tabular-nums text-center bg-[#1B1E24] border border-white/[0.07] ${
                      stage !== 0 ? 'text-amber-300 font-semibold' : 'text-[#D8DCE6]'
                    }`}
                  >
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {s > 0 ? `+${s}` : `${s}`}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-[12px] text-[#8F94A0] text-center">-</span>
                )}

                <input
                  type="number"
                  aria-label={`${row.label} SP`}
                  min={0}
                  max={maxAllowed}
                  value={spVal}
                  onChange={(e) =>
                    handleSPChange(row.key, parseInt(e.target.value || '0', 10))
                  }
                  className="w-full py-1 text-center text-[13px] font-medium tabular-nums rounded-md bg-[#1B1E24] border border-white/[0.07] text-[#F4F4F5]"
                />

                <input
                  type="range"
                  aria-label={`${row.label} SP slider`}
                  min={0}
                  max={MAX_SP_PER_STAT}
                  value={spVal}
                  onChange={(e) =>
                    handleSPChange(row.key, parseInt(e.target.value, 10))
                  }
                  className="sp-slider w-full"
                  style={{
                    background: `linear-gradient(to right, #38BDF8 ${sliderPct}%, #1B1E24 ${sliderPct}%)`,
                  }}
                />

                <span
                  className={`text-[15px] font-bold tabular-nums text-right ${
                    stage !== 0 || hasSpeedMod
                      ? 'text-amber-300'
                      : isPlus
                      ? 'text-emerald-300'
                      : isMinus
                      ? 'text-rose-300'
                      : 'text-[#F4F4F5]'
                  }`}
                >
                  {finalStat}
                </span>

                {row.boostable ? (
                  <div className="flex items-center justify-center gap-1">
                    <button
                      type="button"
                      aria-label={`Set positive nature on ${row.label}`}
                      aria-pressed={isPlus}
                      onClick={() =>
                        handleNatureSignClick(row.key as BoostableStatKey, 'plus')
                      }
                      className={`w-[18px] h-[18px] rounded-[4px] text-[11px] font-bold leading-none border ${
                        isPlus
                          ? 'bg-[#F4F4F5] text-[#0B0C0E] border-white'
                          : 'bg-[#1B1E24] text-[#A6AAB4] border-white/[0.07] hover:text-[#F4F4F5]'
                      }`}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      aria-label={`Set negative nature on ${row.label}`}
                      aria-pressed={isMinus}
                      onClick={() =>
                        handleNatureSignClick(row.key as BoostableStatKey, 'minus')
                      }
                      className={`w-[18px] h-[18px] rounded-[4px] text-[11px] font-bold leading-none border ${
                        isMinus
                          ? 'bg-[#F4F4F5] text-[#0B0C0E] border-white'
                          : 'bg-[#1B1E24] text-[#A6AAB4] border-white/[0.07] hover:text-[#F4F4F5]'
                      }`}
                    >
                      -
                    </button>
                  </div>
                ) : (
                  <span />
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/[0.05] text-[13px]">
          <div className="flex flex-wrap items-center gap-1.5">
            {isDondozo && (
              <>
                <button
                  type="button"
                  aria-pressed={hasCommanderAll}
                  title="Tatsugiri Commander: +2 all stats (Atk, Def, SpA, SpD, Spe)"
                  onClick={handleToggleCommander}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                    hasCommanderAll
                      ? 'bg-[#38BDF8]/20 text-[#E0F2FE] border-[#38BDF8]/50'
                      : 'bg-[#1B1E24] text-[#D8DCE6] border-white/[0.07] hover:bg-[#232730]'
                  }`}
                >
                  Commander +2
                </button>
                <button
                  type="button"
                  aria-pressed={isOrderUpCurly}
                  title="Order Up (Tatsugiri Curly): +2 all stats & +1 Atk (+3 Atk)"
                  onClick={() => handleToggleOrderUp('atk')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                    isOrderUpCurly
                      ? 'bg-[#F97316]/20 text-[#FFEDD5] border-[#FB923C]/50'
                      : 'bg-[#1B1E24] text-[#D8DCE6] border-white/[0.07] hover:bg-[#232730]'
                  }`}
                >
                  Curly +1 Atk
                </button>
                <button
                  type="button"
                  aria-pressed={isOrderUpDroopy}
                  title="Order Up (Tatsugiri Droopy): +2 all stats & +1 Def (+3 Def)"
                  onClick={() => handleToggleOrderUp('def')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                    isOrderUpDroopy
                      ? 'bg-[#EC4899]/20 text-[#FCE7F3] border-[#F472B6]/50'
                      : 'bg-[#1B1E24] text-[#D8DCE6] border-white/[0.07] hover:bg-[#232730]'
                  }`}
                >
                  Droopy +1 Def
                </button>
                <button
                  type="button"
                  aria-pressed={isOrderUpStretchy}
                  title="Order Up (Tatsugiri Stretchy): +2 all stats & +1 Spe (+3 Spe)"
                  onClick={() => handleToggleOrderUp('spe')}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                    isOrderUpStretchy
                      ? 'bg-[#EAB308]/20 text-[#FEF08A] border-[#FACC15]/50'
                      : 'bg-[#1B1E24] text-[#D8DCE6] border-white/[0.07] hover:bg-[#232730]'
                  }`}
                >
                  Stretchy +1 Spe
                </button>
              </>
            )}

            {build.item === 'Weakness Policy' && (
              <button
                type="button"
                aria-pressed={isWPActive}
                title="Trigger Weakness Policy (+2 Atk & +2 SpA)"
                onClick={() =>
                  onChangeBuild({
                    ...build,
                    stages: {
                      ...build.stages,
                      atk: isWPActive ? 0 : 2,
                      spa: isWPActive ? 0 : 2,
                    },
                  })
                }
                className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                  isWPActive
                    ? 'bg-[#F59E0B]/20 text-[#FEF3C7] border-[#FBBF24]/50'
                    : 'bg-[#1B1E24] text-[#D8DCE6] border-white/[0.07] hover:bg-[#232730]'
                }`}
              >
                WP +2 Atk/SpA
              </button>
            )}

            {build.item === 'Adrenaline Orb' && (
              <button
                type="button"
                aria-pressed={isAdrenalineActive}
                title="Trigger Adrenaline Orb (+1 Speed)"
                onClick={() =>
                  onChangeBuild({
                    ...build,
                    stages: {
                      ...build.stages,
                      spe: isAdrenalineActive ? 0 : 1,
                    },
                  })
                }
                className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                  isAdrenalineActive
                    ? 'bg-[#38BDF8]/20 text-[#E0F2FE] border-[#38BDF8]/50'
                    : 'bg-[#1B1E24] text-[#D8DCE6] border-white/[0.07] hover:bg-[#232730]'
                }`}
              >
                Adrenaline +1 Spe
              </button>
            )}

            {build.ability === 'Special Order' && (
              <button
                type="button"
                aria-pressed={isSpecialOrderActive}
                title="Trigger Special Order (+1 SpA on switch-in / Mega Evolution)"
                onClick={() =>
                  onChangeBuild({
                    ...build,
                    stages: {
                      ...build.stages,
                      spa: isSpecialOrderActive ? 0 : 1,
                    },
                  })
                }
                className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                  isSpecialOrderActive
                    ? 'bg-[#3B82F6]/22 text-[#DBEAFE] border-[#60A5FA]/50'
                    : 'bg-[#1B1E24] text-[#D8DCE6] border-white/[0.07] hover:bg-[#232730]'
                }`}
              >
                Special Order +1 SpA
              </button>
            )}

            {build.ability === 'Battle Bond' && (
              <button
                type="button"
                aria-pressed={isBattleBondActive}
                title="Trigger Battle Bond (+1 Atk, +1 SpA, +1 Spe after a KO)"
                onClick={() =>
                  onChangeBuild({
                    ...build,
                    stages: {
                      ...build.stages,
                      atk: isBattleBondActive ? 0 : 1,
                      spa: isBattleBondActive ? 0 : 1,
                      spe: isBattleBondActive ? 0 : 1,
                    },
                  })
                }
                className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                  isBattleBondActive
                    ? 'bg-[#3B82F6]/22 text-[#DBEAFE] border-[#60A5FA]/50'
                    : 'bg-[#1B1E24] text-[#D8DCE6] border-white/[0.07] hover:bg-[#232730]'
                }`}
              >
                Battle Bond +1
              </button>
            )}

            {build.ability === 'Water Compaction' && (
              <button
                type="button"
                aria-pressed={isWaterCompactionActive}
                title="Trigger Water Compaction (+2 Def when hit by a Water-type move)"
                onClick={() =>
                  onChangeBuild({
                    ...build,
                    stages: {
                      ...build.stages,
                      def: isWaterCompactionActive ? 0 : 2,
                    },
                  })
                }
                className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                  isWaterCompactionActive
                    ? 'bg-[#F97316]/20 text-[#FFEDD5] border-[#FB923C]/50'
                    : 'bg-[#1B1E24] text-[#D8DCE6] border-white/[0.07] hover:bg-[#232730]'
                }`}
              >
                Water Compaction +2 Def
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <label htmlFor={`${uidPrefix}-nature`} className="font-medium text-[#A6AAB4]">
              Nature:
            </label>
            <select
              id={`${uidPrefix}-nature`}
              value={build.nature}
              onChange={(e) => onChangeBuild({ ...build, nature: e.target.value })}
              className="px-3 py-1 rounded-lg text-[13px] font-medium bg-[#1B1E24] border border-white/[0.07] text-[#F4F4F5]"
            >
              {NATURES.map((n) => (
                <option key={n.name} value={n.name}>
                  {n.name}
                  {n.plus && n.minus
                    ? ` (+${n.plus.toUpperCase()}, -${n.minus.toUpperCase()})`
                    : ' (Neutral)'}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {infoPopover && (
        <div
          ref={infoPopoverRef}
          role="tooltip"
          style={{
            left: `${infoPopover.left}px`,
            top: `${infoPopover.top}px`,
            width: `${INFO_POPOVER_WIDTH}px`,
          }}
          className={`fixed z-50 rounded-lg bg-[#1B1E24] border border-white/[0.14] px-3 py-2.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_12px_28px_rgba(0,0,0,0.6)] ${
            infoPopover.placeAbove ? '-translate-y-full' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[13px] font-semibold text-[#F4F4F5] truncate">
                {infoPopover.title}
              </span>
              {infoPopover.tag && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#252A34] text-[#A6AAB4] shrink-0">
                  {infoPopover.tag}
                </span>
              )}
            </div>
            {infoPopover.pinned && (
              <button
                type="button"
                aria-label="Close description"
                onClick={() => setInfoPopover(null)}
                className="text-[11px] px-1.5 py-0.5 rounded bg-[#252A34] text-[#D8DCE6] hover:text-[#F4F4F5] shrink-0"
              >
                Esc
              </button>
            )}
          </div>
          <p className="text-[12px] leading-relaxed text-[#D8DCE6]">
            {infoPopover.description}
          </p>
        </div>
      )}
    </section>
  );
};
