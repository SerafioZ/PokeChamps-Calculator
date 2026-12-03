import React from 'react';
import { FieldState, SideConditions, Terrain, Weather } from '../types/pokemon';

interface FieldWidgetProps {
  field: FieldState;
  onChangeField: (next: FieldState) => void;
  onResetField?: () => void;
}

const WEATHERS: Exclude<Weather, 'None'>[] = ['Sun', 'Rain', 'Sand', 'Snow'];
const TERRAINS: Exclude<Terrain, 'None'>[] = ['Electric', 'Grassy', 'Psychic', 'Misty'];

export const EMPTY_SIDE: SideConditions = {
  isDoubles: true,
  autoSingleFromMove: false,
  helpingHand: false,
  criticalHit: false,
  reflect: false,
  lightScreen: false,
  auroraVeil: false,
};

const WEATHER_ACTIVE_CLASSES: Record<Exclude<Weather, 'None'>, string> = {
  Sun: 'bg-[#F97316]/20 text-[#FFEDD5] border-[#FB923C]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(255,237,213,0.22),inset_0_0_12px_0_rgba(249,115,22,0.22)]',
  Rain: 'bg-[#3B82F6]/22 text-[#DBEAFE] border-[#60A5FA]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(219,234,254,0.22),inset_0_0_12px_0_rgba(59,130,246,0.24)]',
  Sand: 'bg-[#B45309]/24 text-[#FDE68A] border-[#D97706]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(253,230,138,0.20),inset_0_0_12px_0_rgba(217,119,6,0.22)]',
  Snow: 'bg-[#06B6D4]/20 text-[#CFFAFE] border-[#22D3EE]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(207,250,254,0.22),inset_0_0_12px_0_rgba(6,182,212,0.22)]',
};

const TERRAIN_ACTIVE_CLASSES: Record<Exclude<Terrain, 'None'>, string> = {
  Electric:
    'bg-[#EAB308]/20 text-[#FEF08A] border-[#FACC15]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(254,240,138,0.22),inset_0_0_12px_0_rgba(234,179,8,0.22)]',
  Grassy:
    'bg-[#22C55E]/20 text-[#DCFCE7] border-[#4ADE80]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(220,252,231,0.22),inset_0_0_12px_0_rgba(34,197,94,0.22)]',
  Psychic:
    'bg-[#EC4899]/20 text-[#FCE7F3] border-[#F472B6]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(252,231,243,0.22),inset_0_0_12px_0_rgba(236,72,153,0.22)]',
  Misty:
    'bg-[#F472B6]/18 text-[#FCE7F3] border-[#F9A8D4]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(252,231,243,0.22),inset_0_0_12px_0_rgba(244,114,182,0.20)]',
};

const SIDE_ACTIVE_CLASSES: Record<
  Exclude<keyof SideConditions, 'autoSingleFromMove'>,
  string
> = {
  isDoubles:
    'bg-[#38BDF8]/20 text-[#E0F2FE] border-[#38BDF8]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(224,242,254,0.22),inset_0_0_12px_0_rgba(56,189,248,0.22)]',
  helpingHand:
    'bg-[#F59E0B]/20 text-[#FEF3C7] border-[#FBBF24]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(254,243,199,0.22),inset_0_0_12px_0_rgba(245,158,11,0.22)]',
  criticalHit:
    'bg-[#F43F5E]/20 text-[#FFE4E6] border-[#FB7185]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(255,228,230,0.22),inset_0_0_12px_0_rgba(244,63,94,0.22)]',
  reflect:
    'bg-[#F59E0B]/18 text-[#FEF3C7] border-[#FBBF24]/45 font-semibold shadow-[inset_0_1px_0_0_rgba(254,243,199,0.20),inset_0_0_12px_0_rgba(251,191,36,0.20)]',
  lightScreen:
    'bg-[#EC4899]/18 text-[#FCE7F3] border-[#F472B6]/45 font-semibold shadow-[inset_0_1px_0_0_rgba(252,231,243,0.20),inset_0_0_12px_0_rgba(236,72,153,0.20)]',
  auroraVeil:
    'bg-[#06B6D4]/20 text-[#CFFAFE] border-[#22D3EE]/50 font-semibold shadow-[inset_0_1px_0_0_rgba(207,250,254,0.22),inset_0_0_12px_0_rgba(6,182,212,0.22)]',
};

const INACTIVE_BTN_CLASS =
  'bg-[#1B1E24] text-[#D8DCE6] border-white/[0.07] hover:bg-[#232730] hover:text-[#F4F4F5]';

function isSideModifiedFromDefault(s: SideConditions): boolean {
  return (
    (!s.isDoubles && !s.autoSingleFromMove) ||
    s.helpingHand ||
    s.criticalHit ||
    s.reflect ||
    s.lightScreen ||
    s.auroraVeil
  );
}

export const FieldWidget: React.FC<FieldWidgetProps> = ({
  field,
  onChangeField,
  onResetField,
}) => {
  const toggleWeather = (w: Exclude<Weather, 'None'>) => {
    onChangeField({ ...field, weather: field.weather === w ? 'None' : w });
  };

  const toggleTerrain = (t: Exclude<Terrain, 'None'>) => {
    onChangeField({ ...field, terrain: field.terrain === t ? 'None' : t });
  };

  const toggleSide = (
    side: 'leftSide' | 'rightSide',
    key: Exclude<keyof SideConditions, 'autoSingleFromMove'>
  ) => {
    onChangeField({
      ...field,
      [side]: {
        ...field[side],
        [key]: !field[side][key],
        ...(key === 'isDoubles' ? { autoSingleFromMove: false } : {}),
      },
    });
  };

  const hasAnyModified =
    field.weather !== 'None' ||
    field.terrain !== 'None' ||
    isSideModifiedFromDefault(field.leftSide) ||
    isSideModifiedFromDefault(field.rightSide);

  const resetField = () => {
    if (onResetField) {
      onResetField();
      return;
    }
    onChangeField({
      weather: 'None',
      terrain: 'None',
      leftSide: { ...EMPTY_SIDE },
      rightSide: { ...EMPTY_SIDE },
    });
  };

  const baseBtnCls =
    'w-full py-2 px-2 rounded-lg text-[12.5px] font-medium border transition-all text-center truncate tabular-nums';

  const renderSideColumn = (sideKey: 'leftSide' | 'rightSide', heading: string) => {
    const s = field[sideKey];
    return (
      <div className="space-y-2">
        <div className="text-[12px] font-semibold uppercase tracking-wider text-[#A6AAB4] text-center">
          {heading}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            aria-pressed={s.isDoubles}
            title={
              s.isDoubles
                ? 'Doubles mode: spread moves deal 0.75x damage. Click to switch to Single (1.0x) when only 1 target remains.'
                : 'Single mode: moves deal full 1.0x damage (auto-enabled for single-target moves). Click to switch back to Doubles (0.75x).'
            }
            onClick={() => toggleSide(sideKey, 'isDoubles')}
            className={`${baseBtnCls} ${
              s.isDoubles ? SIDE_ACTIVE_CLASSES.isDoubles : INACTIVE_BTN_CLASS
            }`}
          >
            {s.isDoubles ? 'Doubles (0.75x)' : 'Single (1.0x)'}
          </button>
          <button
            type="button"
            aria-pressed={s.helpingHand}
            onClick={() => toggleSide(sideKey, 'helpingHand')}
            className={`${baseBtnCls} ${
              s.helpingHand ? SIDE_ACTIVE_CLASSES.helpingHand : INACTIVE_BTN_CLASS
            }`}
          >
            Helping Hand
          </button>
          <button
            type="button"
            aria-pressed={s.criticalHit}
            onClick={() => toggleSide(sideKey, 'criticalHit')}
            className={`${baseBtnCls} ${
              s.criticalHit ? SIDE_ACTIVE_CLASSES.criticalHit : INACTIVE_BTN_CLASS
            }`}
          >
            Critical Hit
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            aria-pressed={s.reflect}
            onClick={() => toggleSide(sideKey, 'reflect')}
            className={`${baseBtnCls} ${
              s.reflect ? SIDE_ACTIVE_CLASSES.reflect : INACTIVE_BTN_CLASS
            }`}
          >
            Reflect
          </button>
          <button
            type="button"
            aria-pressed={s.lightScreen}
            onClick={() => toggleSide(sideKey, 'lightScreen')}
            className={`${baseBtnCls} ${
              s.lightScreen ? SIDE_ACTIVE_CLASSES.lightScreen : INACTIVE_BTN_CLASS
            }`}
          >
            Light Screen
          </button>
          <button
            type="button"
            aria-pressed={s.auroraVeil}
            onClick={() => toggleSide(sideKey, 'auroraVeil')}
            className={`${baseBtnCls} ${
              s.auroraVeil ? SIDE_ACTIVE_CLASSES.auroraVeil : INACTIVE_BTN_CLASS
            }`}
          >
            Aurora Veil
          </button>
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="Field Conditions"
      className="panel-elevated bg-[#14161A] border border-white/[0.07] rounded-lg px-4 py-2.5 space-y-2"
    >
      <div className="h-6 flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-[#F4F4F5]">
          Field Conditions
        </h2>
        <button
          type="button"
          onClick={resetField}
          disabled={!hasAnyModified}
          className="px-2.5 py-0.5 rounded-md text-[12px] font-medium bg-[#1B1E24] hover:bg-[#232730] text-[#F4F4F5] border border-white/[0.08] disabled:opacity-40 disabled:hover:bg-[#1B1E24] disabled:cursor-not-allowed transition-colors"
        >
          Reset Field
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {renderSideColumn('leftSide', 'Left Pokémon Side')}

        <div className="space-y-2">
          <div className="text-[12px] font-semibold uppercase tracking-wider text-[#A6AAB4] text-center">
            Weather & Terrain
          </div>
          <div className="grid grid-cols-4 gap-2">
            {WEATHERS.map((w) => {
              const active = field.weather === w;
              return (
                <button
                  key={w}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleWeather(w)}
                  className={`${baseBtnCls} ${
                    active ? WEATHER_ACTIVE_CLASSES[w] : INACTIVE_BTN_CLASS
                  }`}
                >
                  {w}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {TERRAINS.map((t) => {
              const active = field.terrain === t;
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleTerrain(t)}
                  className={`${baseBtnCls} ${
                    active ? TERRAIN_ACTIVE_CLASSES[t] : INACTIVE_BTN_CLASS
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        {renderSideColumn('rightSide', 'Right Pokémon Side')}
      </div>
    </section>
  );
};
