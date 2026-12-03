import React, { useMemo } from 'react';
import {
  FieldState,
  ItemData,
  MoveCalcResult,
  MoveData,
  PokemonBuild,
  SpeciesData,
} from '../types/pokemon';
import {
  calculateMoveDamage,
  getCurrentHPFromPercent,
  isMoveSpreadInContext,
} from '../utils/damageEngine';
import { calcActualStat, calcEffectiveSpeed } from '../utils/statEngine';
import { getOffensiveKOBadgeClass, TYPE_BADGE_CLASSES } from '../utils/typeColors';
import { EMPTY_SIDE, FieldWidget } from './FieldWidget';
import { PokemonEditor } from './PokemonEditor';
import { PokemonSprite } from './PokemonSprite';

interface DamageCalculatorViewProps {
  leftBuild: PokemonBuild;
  onChangeLeftBuild: (next: PokemonBuild) => void;
  rightBuild: PokemonBuild;
  onChangeRightBuild: (next: PokemonBuild) => void;
  onOpenShowdown: (side: 'left' | 'right', action: 'import' | 'export') => void;
  speciesList: SpeciesData[];
  speciesMap: Map<string, SpeciesData>;
  movesMap: Map<string, MoveData>;
  itemsList: ItemData[];
  itemsMap: Map<string, ItemData>;
  field: FieldState;
  onChangeField: (next: FieldState) => void;
}

function getHpBarColor(remainingPct: number): string {
  if (remainingPct > 50) return 'bg-emerald-500';
  if (remainingPct > 20) return 'bg-amber-500';
  return 'bg-rose-500';
}

function getRollRangeBarColor(maxRemainingPct: number): string {
  if (maxRemainingPct > 50) return 'bg-emerald-400/40';
  if (maxRemainingPct > 20) return 'bg-amber-400/45';
  return 'bg-rose-400/50';
}

export const DamageCalculatorView: React.FC<DamageCalculatorViewProps> = ({
  leftBuild,
  onChangeLeftBuild,
  rightBuild,
  onChangeRightBuild,
  onOpenShowdown,
  speciesList,
  speciesMap,
  movesMap,
  itemsList,
  itemsMap,
  field,
  onChangeField,
}) => {
  const leftSpecies = speciesMap.get(leftBuild.speciesId) ?? speciesList[0];
  const rightSpecies = speciesMap.get(rightBuild.speciesId) ?? speciesList[0];

  const speedField: FieldState =
    leftBuild.ability === 'Cloud Nine' || rightBuild.ability === 'Cloud Nine'
      ? { ...field, weather: 'None' }
      : field;
  const leftSpeed = calcEffectiveSpeed(leftSpecies, leftBuild, speedField);
  const rightSpeed = calcEffectiveSpeed(rightSpecies, rightBuild, speedField);

  const getActiveMoveName = (build: PokemonBuild): string | null =>
    build.activeMoveIndex !== null &&
    build.activeMoveIndex >= 0 &&
    build.activeMoveIndex < build.moves.length
      ? build.moves[build.activeMoveIndex] || null
      : null;

  const leftSelectedMoveName = getActiveMoveName(leftBuild);
  const rightSelectedMoveName = getActiveMoveName(rightBuild);

  const syncSideForMove = (
    sideKey: 'leftSide' | 'rightSide',
    prevMoveName: string | null,
    nextBuild: PokemonBuild,
    currentField: FieldState
  ) => {
    const nextMoveName = getActiveMoveName(nextBuild);
    const mv = nextMoveName ? movesMap.get(nextMoveName) : undefined;
    const isExpandingForce = mv?.id === 'expandingforce';
    if (prevMoveName === nextMoveName && !isExpandingForce) return;

    if (!nextMoveName) {
      onChangeField({
        ...currentField,
        [sideKey]: {
          ...currentField[sideKey],
          isDoubles: true,
          autoSingleFromMove: false,
        },
      });
      return;
    }

    const nextSpecies = speciesMap.get(nextBuild.speciesId) ?? speciesList[0];
    const isSpread = mv
      ? isMoveSpreadInContext(mv, nextSpecies, nextBuild, currentField.terrain)
      : false;

    if (
      prevMoveName === nextMoveName &&
      currentField[sideKey].isDoubles === isSpread &&
      Boolean(currentField[sideKey].autoSingleFromMove) === !isSpread
    ) {
      return;
    }

    onChangeField({
      ...currentField,
      [sideKey]: {
        ...currentField[sideKey],
        isDoubles: isSpread,
        autoSingleFromMove: !isSpread,
      },
    });
  };

  const handleResetField = () => {
    const makeResetSide = (
      moveName: string | null,
      sp: SpeciesData,
      build: PokemonBuild
    ) => {
      if (!moveName) return { ...EMPTY_SIDE };
      const mv = movesMap.get(moveName);
      const isSpread = mv ? isMoveSpreadInContext(mv, sp, build, 'None') : false;
      return {
        ...EMPTY_SIDE,
        isDoubles: isSpread,
        autoSingleFromMove: !isSpread,
      };
    };

    onChangeField({
      weather: 'None',
      terrain: 'None',
      leftSide: makeResetSide(leftSelectedMoveName, leftSpecies, leftBuild),
      rightSide: makeResetSide(rightSelectedMoveName, rightSpecies, rightBuild),
    });
  };

  const handleLeftBuildChange = (next: PokemonBuild) => {
    onChangeLeftBuild(next);
    syncSideForMove('leftSide', leftSelectedMoveName, next, field);
  };

  const handleRightBuildChange = (next: PokemonBuild) => {
    onChangeRightBuild(next);
    syncSideForMove('rightSide', rightSelectedMoveName, next, field);
  };

  const handleFieldChange = (nextField: FieldState) => {
    if (nextField.terrain === field.terrain) {
      onChangeField(nextField);
      return;
    }

    let updated = nextField;
    const syncExpandingForce = (
      sideKey: 'leftSide' | 'rightSide',
      moveName: string | null,
      sp: SpeciesData,
      build: PokemonBuild
    ) => {
      if (!moveName) return;
      const mv = movesMap.get(moveName);
      if (!mv || mv.id !== 'expandingforce') return;
      const isSpread = isMoveSpreadInContext(mv, sp, build, nextField.terrain);
      updated = {
        ...updated,
        [sideKey]: {
          ...updated[sideKey],
          isDoubles: isSpread,
          autoSingleFromMove: !isSpread,
        },
      };
    };

    syncExpandingForce('leftSide', leftSelectedMoveName, leftSpecies, leftBuild);
    syncExpandingForce('rightSide', rightSelectedMoveName, rightSpecies, rightBuild);
    onChangeField(updated);
  };

  // Left Pokémon attacking Right Pokémon -> reduces Right Pokémon's Health Bar (Right Top Card)
  const leftAttackingRightCalc: MoveCalcResult | null = useMemo(() => {
    if (!leftSelectedMoveName) return null;
    const mv =
      movesMap.get(leftSelectedMoveName) ?? {
        id: 'protect',
        name: leftSelectedMoveName,
        type: 'Normal',
        category: 'Status',
        basePower: 0,
      };
    return calculateMoveDamage({
      attackerSpecies: leftSpecies,
      attackerBuild: leftBuild,
      defenderSpecies: rightSpecies,
      defenderBuild: rightBuild,
      move: mv,
      field,
      attackerSide: field.leftSide,
      defenderSide: field.rightSide,
      itemsMap,
    });
  }, [
    leftSelectedMoveName,
    leftSpecies,
    leftBuild,
    rightSpecies,
    rightBuild,
    field,
    movesMap,
    itemsMap,
  ]);

  // Right Pokémon attacking Left Pokémon -> reduces Left Pokémon's Health Bar (Left Top Card)
  const rightAttackingLeftCalc: MoveCalcResult | null = useMemo(() => {
    if (!rightSelectedMoveName) return null;
    const mv =
      movesMap.get(rightSelectedMoveName) ?? {
        id: 'protect',
        name: rightSelectedMoveName,
        type: 'Normal',
        category: 'Status',
        basePower: 0,
      };
    return calculateMoveDamage({
      attackerSpecies: rightSpecies,
      attackerBuild: rightBuild,
      defenderSpecies: leftSpecies,
      defenderBuild: leftBuild,
      move: mv,
      field,
      attackerSide: field.rightSide,
      defenderSide: field.leftSide,
      itemsMap,
    });
  }, [
    rightSelectedMoveName,
    leftSpecies,
    leftBuild,
    rightSpecies,
    rightBuild,
    field,
    movesMap,
    itemsMap,
  ]);

  const renderDefenderHealthBanner = (params: {
    defenderSpecies: SpeciesData;
    defenderBuild: PokemonBuild;
    incomingCalc: MoveCalcResult | null;
    mySpeed: number;
    oppSpeed: number;
  }) => {
    const { defenderSpecies, defenderBuild, incomingCalc, mySpeed, oppSpeed } = params;

    const defenderMaxHP = incomingCalc
      ? incomingCalc.defenderMaxHP
      : calcActualStat(
          defenderSpecies.baseStats.hp,
          defenderBuild.sp.hp,
          'hp',
          defenderBuild.nature
        );
    const defenderCurrentHP = incomingCalc
      ? incomingCalc.defenderCurrentHP
      : getCurrentHPFromPercent(defenderMaxHP, defenderBuild.hpPercent);

    const hasIncomingAttack = incomingCalc !== null;
    const isZeroDamage =
      !incomingCalc ||
      incomingCalc.koBadge === 'Status' ||
      incomingCalc.koBadge === 'Immune';

    const minRemHP = isZeroDamage
      ? defenderCurrentHP
      : Math.max(0, defenderCurrentHP - incomingCalc.highRoll);
    const maxRemHP = isZeroDamage
      ? defenderCurrentHP
      : Math.max(0, defenderCurrentHP - incomingCalc.lowRoll);

    const remAfterHighPct = Math.max(
      0,
      Math.min(100, (minRemHP / defenderMaxHP) * 100)
    );
    const remAfterLowPct = Math.max(
      0,
      Math.min(100, (maxRemHP / defenderMaxHP) * 100)
    );
    const rollRangePct = Math.max(0, remAfterLowPct - remAfterHighPct);

    const speedDiff = mySpeed - oppSpeed;
    const speedBadge =
      speedDiff > 0
        ? {
            text: `Faster +${speedDiff}`,
            cls: 'bg-emerald-950/85 text-emerald-300 border border-emerald-600/50',
          }
        : speedDiff < 0
        ? {
            text: `Slower ${speedDiff}`,
            cls: 'bg-rose-950/85 text-rose-300 border border-rose-600/50',
          }
        : {
            text: `Tie (${mySpeed})`,
            cls: 'bg-amber-950/85 text-amber-300 border border-amber-600/50',
          };

    return (
      <div
        className={`panel-elevated bg-[#14161A] border border-white/[0.07] rounded-lg px-4 py-3 min-h-[114px] flex flex-col ${
          hasIncomingAttack ? 'justify-between gap-2.5' : 'justify-center gap-3'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <PokemonSprite species={defenderSpecies} size="md" priority />
            {!hasIncomingAttack && (
              <span className="text-[14px] font-bold text-[#F4F4F5] truncate">
                {defenderSpecies.name}
              </span>
            )}
            <span
              title={`${mySpeed} vs ${oppSpeed} Spe`}
              className={`text-[12px] font-semibold tabular-nums px-2 py-0.5 rounded-md shrink-0 ${speedBadge.cls}`}
            >
              {speedBadge.text}
            </span>
            {incomingCalc && (
              <>
                <span className="text-[12px] text-[#A6AAB4] shrink-0">vs</span>
                <span className="text-[14px] font-bold text-[#F4F4F5] truncate">
                  {incomingCalc.moveName}
                </span>
                <span
                  className={`text-[11px] font-medium px-2 py-0.5 rounded-md shrink-0 ${
                    TYPE_BADGE_CLASSES[incomingCalc.effectiveType]
                  }`}
                >
                  {incomingCalc.effectiveType}
                </span>
                {incomingCalc.effectiveBP > 0 && (
                  <span className="text-[12px] font-medium tabular-nums text-[#A6AAB4] shrink-0">
                    {incomingCalc.effectiveBP} BP
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[13px] tabular-nums text-[#A6AAB4]">
              HP:{' '}
              <strong className="text-[#F4F4F5] font-semibold">
                {minRemHP === maxRemHP ? minRemHP : `${minRemHP}-${maxRemHP}`}/{defenderMaxHP}
              </strong>
            </span>
            {incomingCalc && (
              <span
                className={`text-[12px] font-semibold px-2.5 py-0.5 rounded-md ${getOffensiveKOBadgeClass(
                  incomingCalc.koBadge
                )}`}
              >
                {incomingCalc.koDetail}
              </span>
            )}
          </div>
        </div>

        <div
          title={`${defenderSpecies.name} HP: ${
            minRemHP === maxRemHP ? minRemHP : `${minRemHP}-${maxRemHP}`
          }/${defenderMaxHP}`}
          className="h-2 w-full rounded-full overflow-hidden flex bg-[#1B1E24]"
        >
          {remAfterHighPct > 0 && (
            <div
              className={`h-full transition-all duration-150 ${getHpBarColor(remAfterHighPct)}`}
              style={{ width: `${remAfterHighPct}%` }}
            />
          )}
          {rollRangePct > 0 && (
            <div
              className={`h-full transition-all duration-150 ${getRollRangeBarColor(
                remAfterLowPct
              )}`}
              style={{ width: `${rollRangePct}%` }}
            />
          )}
        </div>

        {incomingCalc &&
          (isZeroDamage ? (
            <div className="text-[13px] tabular-nums text-[#A6AAB4]">
              {incomingCalc.koDetail} (0 damage)
            </div>
          ) : incomingCalc.effectiveBP === 0 &&
            incomingCalc.lowRoll === incomingCalc.highRoll ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] tabular-nums text-[#A6AAB4]">
              <span>
                Fixed Damage:{' '}
                <strong className="text-[#F4F4F5] font-semibold">
                  {incomingCalc.lowRoll}
                </strong>{' '}
                ({incomingCalc.lowPercent}%)
              </span>
              <span className="text-[12px] text-[#8F94A0]">No random roll</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] tabular-nums text-[#A6AAB4]">
              <span>
                Low 85%:{' '}
                <strong className="text-[#F4F4F5] font-semibold">
                  {incomingCalc.lowRoll}
                </strong>{' '}
                ({incomingCalc.lowPercent}%)
              </span>
              <span>
                Mid 92%:{' '}
                <strong className="text-[#F4F4F5] font-semibold">
                  {incomingCalc.midRoll}
                </strong>{' '}
                ({incomingCalc.midPercent}%)
              </span>
              <span>
                High 100%:{' '}
                <strong className="text-[#F4F4F5] font-semibold">
                  {incomingCalc.highRoll}
                </strong>{' '}
                ({incomingCalc.highPercent}%)
              </span>
            </div>
          ))}
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col justify-between gap-3 overflow-y-auto">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 shrink-0">
        {renderDefenderHealthBanner({
          defenderSpecies: leftSpecies,
          defenderBuild: leftBuild,
          incomingCalc: rightAttackingLeftCalc,
          mySpeed: leftSpeed,
          oppSpeed: rightSpeed,
        })}

        {renderDefenderHealthBanner({
          defenderSpecies: rightSpecies,
          defenderBuild: rightBuild,
          incomingCalc: leftAttackingRightCalc,
          mySpeed: rightSpeed,
          oppSpeed: leftSpeed,
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 flex-1 shrink-0 items-stretch">
        <PokemonEditor
          title="Left Pokémon"
          build={leftBuild}
          onChangeBuild={handleLeftBuildChange}
          onImportClick={() => onOpenShowdown('left', 'import')}
          onExportClick={() => onOpenShowdown('left', 'export')}
          speciesList={speciesList}
          speciesMap={speciesMap}
          itemsList={itemsList}
          movesMap={movesMap}
        />

        <PokemonEditor
          title="Right Pokémon"
          build={rightBuild}
          onChangeBuild={handleRightBuildChange}
          onImportClick={() => onOpenShowdown('right', 'import')}
          onExportClick={() => onOpenShowdown('right', 'export')}
          speciesList={speciesList}
          speciesMap={speciesMap}
          itemsList={itemsList}
          movesMap={movesMap}
        />
      </div>

      <div className="shrink-0">
        <FieldWidget
          field={field}
          onChangeField={handleFieldChange}
          onResetField={handleResetField}
        />
      </div>
    </div>
  );
};
