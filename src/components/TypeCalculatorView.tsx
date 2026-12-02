import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PokemonType, SpeciesData } from '../types/pokemon';
import {
  ALL_POKEMON_TYPES,
  calcSoloDefense,
  DEFENSIVE_ABILITIES,
  DefensiveAbilityId,
  DefenseMultiplierBucket,
  findDefensiveAbility,
  TypeDefenseEntry,
} from '../utils/typeDefense';
import { TYPE_BADGE_CLASSES, TYPE_GLOW_RGB } from '../utils/typeColors';

interface TypeCalculatorViewProps {
  speciesList: SpeciesData[];
}

const BUCKET_TIER_STYLE: Record<
  DefenseMultiplierBucket['tier'],
  {
    headerText: string;
    badge: string;
    rowAccent: string;
  }
> = {
  'quad-weak': {
    headerText: 'text-[#34D399]',
    badge: 'bg-[#059669]/28 text-[#6EE7B7] border border-[#34D399]/65',
    rowAccent: 'border-l-2 border-l-[#34D399]',
  },
  weak: {
    headerText: 'text-[#86EFAC]',
    badge: 'bg-[#052E16]/85 text-[#86EFAC] border border-[#16A34A]/45',
    rowAccent: 'border-l-2 border-l-[#22C55E]/50',
  },
  neutral: {
    headerText: 'text-[#D8DCE6]',
    badge: 'bg-[#1B1E24] text-[#D8DCE6] border border-white/[0.12]',
    rowAccent: 'border-l-2 border-l-white/[0.14]',
  },
  'resist-half': {
    headerText: 'text-[#FDE047]',
    badge: 'bg-[#422006]/85 text-[#FDE047] border border-[#CA8A04]/50',
    rowAccent: 'border-l-2 border-l-[#EAB308]/65',
  },
  'resist-quarter': {
    headerText: 'text-[#FDBA74]',
    badge: 'bg-[#431407]/85 text-[#FDBA74] border border-[#EA580C]/55',
    rowAccent: 'border-l-2 border-l-[#F97316]/75',
  },
  immune: {
    headerText: 'text-[#FDA4AF]',
    badge: 'bg-[#4C0519]/85 text-[#FDA4AF] border border-[#E11D48]/55',
    rowAccent: 'border-l-2 border-l-[#FB7185]/75',
  },
};

export const TypeCalculatorView: React.FC<TypeCalculatorViewProps> = ({
  speciesList,
}) => {
  const [primaryType, setPrimaryType] = useState<PokemonType>('Fire');
  const [secondaryType, setSecondaryType] = useState<PokemonType | null>('Steel');
  const [ability, setAbility] = useState<DefensiveAbilityId>('Flash Fire');
  const [linkedSpecies, setLinkedSpecies] = useState<SpeciesData | null>(() => {
    return speciesList.find((s) => s.id === 'heatran') ?? null;
  });
  const [selectedAttackType, setSelectedAttackType] = useState<PokemonType | null>(null);

  const [speciesQuery, setSpeciesQuery] = useState('');
  const [speciesMenuOpen, setSpeciesMenuOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!speciesMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setSpeciesMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSpeciesMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [speciesMenuOpen]);

  const filteredSpecies = useMemo(() => {
    const q = speciesQuery.trim().toLowerCase();
    if (!q) return speciesList.slice(0, 40);
    return speciesList
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.types.some((t) => t.toLowerCase().includes(q))
      )
      .slice(0, 40);
  }, [speciesList, speciesQuery]);

  const defenseResult = useMemo(
    () => calcSoloDefense(primaryType, secondaryType, ability),
    [primaryType, secondaryType, ability]
  );

  const selectedBreakdown = useMemo<TypeDefenseEntry | null>(() => {
    if (!selectedAttackType) return null;
    for (const bucket of defenseResult.buckets) {
      const found = bucket.entries.find((e) => e.attackType === selectedAttackType);
      if (found) return found;
    }
    return null;
  }, [defenseResult, selectedAttackType]);

  const activeAbilityInfo = useMemo(
    () => DEFENSIVE_ABILITIES.find((a) => a.id === ability) ?? DEFENSIVE_ABILITIES[0],
    [ability]
  );

  const groupedAbilities = useMemo(() => {
    return {
      Immunities: DEFENSIVE_ABILITIES.filter((a) => a.group === 'Immunities'),
      'Resistances & Reductions': DEFENSIVE_ABILITIES.filter(
        (a) => a.group === 'Resistances & Reductions'
      ),
      Weakness: DEFENSIVE_ABILITIES.filter((a) => a.group === 'Weakness'),
    };
  }, []);

  const handleSelectSpecies = (sp: SpeciesData) => {
    setPrimaryType(sp.types[0]);
    setSecondaryType(sp.types[1] ?? null);
    setAbility(findDefensiveAbility(sp.abilities));
    setLinkedSpecies(sp);
    setSpeciesQuery('');
    setSpeciesMenuOpen(false);
    setSelectedAttackType(null);
  };

  const handleSelectPrimary = (t: PokemonType) => {
    setPrimaryType(t);
    if (secondaryType === t) {
      setSecondaryType(null);
    }
    setLinkedSpecies(null);
  };

  const handleSelectSecondary = (t: PokemonType | null) => {
    if (t === primaryType) {
      setSecondaryType(null);
    } else {
      setSecondaryType(t);
    }
    setLinkedSpecies(null);
  };

  const handleSwapTypes = () => {
    if (!secondaryType) return;
    const prevPrimary = primaryType;
    setPrimaryType(secondaryType);
    setSecondaryType(prevPrimary);
  };

  const handleReset = () => {
    setPrimaryType('Normal');
    setSecondaryType(null);
    setAbility('None');
    setLinkedSpecies(null);
    setSelectedAttackType(null);
  };

  const glowRgb = TYPE_GLOW_RGB[primaryType] ?? '148, 163, 184';

  return (
    <section
      aria-label="Solo Defense Type Calculator"
      className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 overflow-y-auto lg:overflow-hidden"
    >
      {/* Left Control Column */}
      <div className="w-full lg:w-[430px] xl:w-[470px] shrink-0 panel-elevated bg-[#14161A] border border-white/[0.08] rounded-xl p-4 flex flex-col gap-4 lg:overflow-y-auto">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[#F4F4F5] tracking-tight">
              Solo Defense Calculator
            </h2>
            <p className="text-[12px] text-[#A6AAB4] mt-0.5">
              Check incoming damage multipliers by defending types and ability.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSwapTypes}
              disabled={!secondaryType}
              className="px-2.5 py-1 rounded-md text-[12px] font-medium bg-[#1B1E24] text-[#D8DCE6] border border-white/[0.08] hover:border-white/[0.18] hover:text-[#F4F4F5] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Swap
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-2.5 py-1 rounded-md text-[12px] font-medium bg-[#1B1E24] text-[#D8DCE6] border border-white/[0.08] hover:border-white/[0.18] hover:text-[#F4F4F5] transition-colors"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Quick Load from Pokémon Champions Roster */}
        <div ref={pickerRef} className="relative">
          <label
            htmlFor="type-calc-species-search"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#A6AAB4] mb-1.5"
          >
            Quick Load Pokémon (Optional)
          </label>
          <div className="relative">
            <input
              id="type-calc-species-search"
              type="text"
              value={speciesQuery}
              onFocus={() => setSpeciesMenuOpen(true)}
              onChange={(e) => {
                setSpeciesQuery(e.target.value);
                setSpeciesMenuOpen(true);
              }}
              placeholder={
                linkedSpecies
                  ? `Loaded: ${linkedSpecies.name} (type to switch)`
                  : 'Search Pokémon (e.g. Heatran, Dondozo, Garchomp)...'
              }
              className="w-full h-9 px-3 rounded-lg bg-[#1B1E24] border border-white/[0.08] text-[13px] text-[#F4F4F5] placeholder:text-[#8F94A0] focus:outline-none focus:border-[#38BDF8]/70"
            />
          </div>

          {speciesMenuOpen && (
            <div
              role="listbox"
              aria-label="Pokémon quick load options"
              className="absolute z-30 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-lg bg-[#14161A] border border-white/[0.12] shadow-xl shadow-black/60 p-1"
            >
              {filteredSpecies.length === 0 ? (
                <div className="px-3 py-2 text-[12px] text-[#A6AAB4]">
                  No Pokémon matched &quot;{speciesQuery}&quot;.
                </div>
              ) : (
                filteredSpecies.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    role="option"
                    aria-selected={linkedSpecies?.id === sp.id}
                    onClick={() => handleSelectSpecies(sp)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-left hover:bg-[#1B1E24] focus:bg-[#1B1E24] focus:outline-none transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={`/sprites/pokemon/${sp.spriteFile}`}
                        alt=""
                        className="w-6 h-6 object-contain shrink-0"
                        loading="lazy"
                      />
                      <span className="text-[13px] font-medium text-[#F4F4F5] truncate">
                        {sp.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {sp.types.map((t) => (
                        <span
                          key={t}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${TYPE_BADGE_CLASSES[t]}`}
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Primary Type Grid */}
        <fieldset>
          <legend className="text-[11px] font-semibold uppercase tracking-wider text-[#A6AAB4] mb-1.5">
            Primary Type
          </legend>
          <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 gap-1.5">
            {ALL_POKEMON_TYPES.map((type) => {
              const isSelected = primaryType === type;
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectPrimary(type)}
                  className={`h-8 px-2 rounded-md text-[12px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#38BDF8] ${
                    isSelected
                      ? `${TYPE_BADGE_CLASSES[type]} ring-1 ring-white/80`
                      : 'bg-[#1B1E24] text-[#D8DCE6] border border-white/[0.07] hover:bg-[#252A34] hover:text-[#F4F4F5]'
                  }`}
                >
                  {type}
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Secondary Type Grid */}
        <fieldset>
          <div className="flex items-center justify-between mb-1.5">
            <legend className="text-[11px] font-semibold uppercase tracking-wider text-[#A6AAB4]">
              Secondary Type
            </legend>
            <button
              type="button"
              aria-pressed={secondaryType === null}
              onClick={() => handleSelectSecondary(null)}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                secondaryType === null
                  ? 'bg-[#F4F4F5] text-[#0B0C0E]'
                  : 'bg-[#1B1E24] text-[#A6AAB4] border border-white/[0.08] hover:text-[#F4F4F5]'
              }`}
            >
              None (Mono)
            </button>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-3 gap-1.5">
            {ALL_POKEMON_TYPES.map((type) => {
              const isSameAsPrimary = type === primaryType;
              const isSelected = secondaryType === type;
              return (
                <button
                  key={type}
                  type="button"
                  disabled={isSameAsPrimary}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectSecondary(isSelected ? null : type)}
                  className={`h-8 px-2 rounded-md text-[12px] font-semibold transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#38BDF8] ${
                    isSameAsPrimary
                      ? 'bg-[#111317] text-[#6B7080] border border-white/[0.04] cursor-not-allowed'
                      : isSelected
                      ? `${TYPE_BADGE_CLASSES[type]} ring-1 ring-white/80`
                      : 'bg-[#1B1E24] text-[#D8DCE6] border border-white/[0.07] hover:bg-[#252A34] hover:text-[#F4F4F5]'
                  }`}
                >
                  {type}
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Defensive Ability Select */}
        <div>
          <label
            htmlFor="type-calc-ability"
            className="block text-[11px] font-semibold uppercase tracking-wider text-[#A6AAB4] mb-1.5"
          >
            Defensive Ability
          </label>
          <select
            id="type-calc-ability"
            value={ability}
            onChange={(e) => setAbility(e.target.value as DefensiveAbilityId)}
            className="w-full h-9 px-3 rounded-lg bg-[#1B1E24] border border-white/[0.08] text-[13px] font-medium text-[#F4F4F5] focus:outline-none focus:border-[#38BDF8]/70"
          >
            <option value="None">None</option>
            {Object.entries(groupedAbilities).map(([groupLabel, options]) => (
              <optgroup key={groupLabel} label={groupLabel}>
                {options.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.id}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <p className="text-[12px] text-[#A6AAB4] mt-1.5 leading-snug">
            {activeAbilityInfo.summary}
          </p>
        </div>
      </div>

      {/* Right Results Column */}
      <div className="flex-1 min-w-0 flex flex-col gap-3 lg:overflow-y-auto pr-0.5">
        {/* Defensive Profile Header */}
        <div
          className="panel-elevated bg-[#14161A] border border-white/[0.08] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
          style={{
            backgroundImage: `radial-gradient(circle at 12% 50%, rgba(${glowRgb}, 0.13) 0%, transparent 52%)`,
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {linkedSpecies && (
              <img
                src={`/sprites/pokemon/${linkedSpecies.spriteFile}`}
                alt={linkedSpecies.name}
                className="w-12 h-12 object-contain shrink-0"
              />
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[16px] font-semibold text-[#F4F4F5] tracking-tight">
                  {linkedSpecies ? linkedSpecies.name : 'Defending Profile'}
                </h3>
                <div className="flex items-center gap-1.5">
                  {defenseResult.defenseTypes.map((t) => (
                    <span
                      key={t}
                      className={`px-2 py-0.5 rounded-md text-[12px] font-semibold ${TYPE_BADGE_CLASSES[t]}`}
                    >
                      {t}
                    </span>
                  ))}
                  {ability !== 'None' && (
                    <span className="px-2 py-0.5 rounded-md text-[12px] font-semibold bg-[#1B1E24] text-[#D8DCE6] border border-white/[0.12]">
                      {ability}
                    </span>
                  )}
                </div>
              </div>
              <p className="text-[12px] text-[#A6AAB4] mt-1">
                Click any attacking type below to inspect the exact multiplier math.
              </p>
            </div>
          </div>

          {/* Compact 4-Stat Defense Summary */}
          <div className="grid grid-cols-4 gap-2 shrink-0">
            <div className="px-3 py-1.5 rounded-lg bg-[#1B1E24] border border-white/[0.07] text-center">
              <div className="text-[11px] font-medium text-[#A6AAB4]">Weak</div>
              <div className="text-[15px] font-bold tabular-nums text-[#6EE7B7]">
                {defenseResult.counts.weak}
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-[#1B1E24] border border-white/[0.07] text-center">
              <div className="text-[11px] font-medium text-[#A6AAB4]">Neutral</div>
              <div className="text-[15px] font-bold tabular-nums text-[#D8DCE6]">
                {defenseResult.counts.neutral}
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-[#1B1E24] border border-white/[0.07] text-center">
              <div className="text-[11px] font-medium text-[#A6AAB4]">Resist</div>
              <div className="text-[15px] font-bold tabular-nums text-[#FDE047]">
                {defenseResult.counts.resist}
              </div>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-[#1B1E24] border border-white/[0.07] text-center">
              <div className="text-[11px] font-medium text-[#A6AAB4]">Immune</div>
              <div className="text-[15px] font-bold tabular-nums text-[#FDA4AF]">
                {defenseResult.counts.immune}
              </div>
            </div>
          </div>
        </div>

        {/* Optional Clicked-Type Formula Readout */}
        {selectedBreakdown && (
          <div
            role="status"
            className="bg-[#1B1E24] border border-white/[0.12] rounded-lg px-3.5 py-2 flex items-center justify-between gap-3 text-[13px]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${TYPE_BADGE_CLASSES[selectedBreakdown.attackType]}`}
              >
                {selectedBreakdown.attackType}
              </span>
              <span className="text-[#F4F4F5] font-medium tabular-nums truncate">
                {selectedBreakdown.breakdown}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedAttackType(null)}
              className="text-[12px] text-[#A6AAB4] hover:text-[#F4F4F5] shrink-0"
            >
              Clear
            </button>
          </div>
        )}

        {/* Multiplier Buckets (PKMN.help Solo Defense structure) */}
        <div className="flex flex-col gap-2.5 pb-2">
          {defenseResult.buckets.map((bucket) => {
            const style = BUCKET_TIER_STYLE[bucket.tier];
            return (
              <div
                key={bucket.multiplier}
                className={`panel-elevated bg-[#14161A] border border-white/[0.08] ${style.rowAccent} rounded-xl px-4 py-3`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex items-center justify-center min-w-[48px] px-2 py-0.5 rounded-md text-[13px] font-bold tabular-nums ${style.badge}`}
                    >
                      {bucket.label}
                    </span>
                    <span className={`text-[13px] font-semibold ${style.headerText}`}>
                      Takes {bucket.label}
                    </span>
                  </div>
                  <span className="text-[12px] text-[#A6AAB4] tabular-nums">
                    {bucket.entries.length}{' '}
                    {bucket.entries.length === 1 ? 'type' : 'types'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {bucket.entries.map((entry) => {
                    const isPicked = selectedAttackType === entry.attackType;
                    return (
                      <button
                        key={entry.attackType}
                        type="button"
                        aria-pressed={isPicked}
                        title={entry.breakdown}
                        onClick={() =>
                          setSelectedAttackType(isPicked ? null : entry.attackType)
                        }
                        className={`min-w-[84px] h-8 px-3 rounded-md text-[12px] font-semibold tracking-wide transition-all focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#38BDF8] ${
                          TYPE_BADGE_CLASSES[entry.attackType]
                        } ${
                          isPicked
                            ? 'ring-2 ring-white/85'
                            : 'hover:brightness-110'
                        }`}
                      >
                        {entry.attackType}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
