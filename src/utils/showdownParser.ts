import { ItemData, PokemonBuild, SpeciesData, StatKey, StatSpread } from '../types/pokemon';
import { clampStatSP, evToSP, MAX_SP_PER_STAT, NATURES } from './statEngine';

const STAT_TOKEN_MAP: Record<string, StatKey> = {
  hp: 'hp',
  atk: 'atk',
  def: 'def',
  spa: 'spa',
  spd: 'spd',
  spe: 'spe',
};

const STAT_EXPORT_LABELS: Record<StatKey, string> = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spa: 'SpA',
  spd: 'SpD',
  spe: 'Spe',
};

/**
 * Exports a single Pokémon build in Pokémon Champions Showdown format using SPs:
 * Example:
 * Torkoal @ Charcoal
 * Ability: Drought
 * Level: 50
 * SPs: 32 HP / 32 SpA / 2 SpD
 * Quiet Nature
 * - Eruption
 * - Heat Wave
 * - Earth Power
 * - Protect
 */
export function exportPokemonShowdown(
  build: PokemonBuild,
  speciesMap: Map<string, SpeciesData>
): string {
  const species = speciesMap.get(build.speciesId);
  const name = species ? species.name : build.speciesId;
  const itemPart = build.item && build.item !== '(No Item)' ? ` @ ${build.item}` : '';

  const lines: string[] = [`${name}${itemPart}`];
  lines.push(`Ability: ${build.ability}`);
  lines.push(`Level: 50`);

  const spParts = (Object.keys(STAT_EXPORT_LABELS) as StatKey[])
    .filter((k) => build.sp[k] > 0)
    .map((k) => `${build.sp[k]} ${STAT_EXPORT_LABELS[k]}`);

  if (spParts.length > 0) {
    lines.push(`SPs: ${spParts.join(' / ')}`);
  }

  lines.push(`${build.nature} Nature`);

  for (const mv of build.moves) {
    if (mv) {
      lines.push(`- ${mv}`);
    }
  }

  return lines.join('\n');
}

export function exportTeamShowdown(
  team: PokemonBuild[],
  speciesMap: Map<string, SpeciesData>
): string {
  return team.map((p) => exportPokemonShowdown(p, speciesMap)).join('\n\n');
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function resolveSpecies(rawName: string, speciesList: SpeciesData[]): SpeciesData | undefined {
  const cleaned = rawName
    .replace(/\((M|F)\)/gi, '')
    .trim();
  if (!cleaned) return undefined;

  // Handle "Nickname (Species)" format
  const parenMatch = cleaned.match(/\(([^)]+)\)$/);
  const candidate = parenMatch ? parenMatch[1].trim() : cleaned;
  const norm = normalizeToken(candidate);
  if (!norm) return undefined;

  const exactMatch =
    speciesList.find((s) => s.name.toLowerCase() === candidate.toLowerCase()) ||
    speciesList.find((s) => s.id.toLowerCase() === norm);
  if (exactMatch) return exactMatch;

  // Fallback substring match preferring the longest species name first
  const candidates = speciesList
    .filter((s) => candidate.toLowerCase().includes(s.name.toLowerCase()))
    .sort((a, b) => b.name.length - a.name.length);
  return candidates[0];
}

/**
 * Parses a Showdown / Pokepaste text (supports native `SPs:` up to 32/stat & 66 total,
 * and gracefully converts legacy `EVs:` if pasted).
 */
export function parseShowdownPaste(
  paste: string,
  speciesList: SpeciesData[],
  itemsList?: ItemData[]
): PokemonBuild[] {
  const blocks = paste
    .trim()
    .split(/\r?\n\s*\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  const results: PokemonBuild[] = [];

  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    // Header: Species @ Item
    const headerParts = lines[0].split('@');
    const rawSpeciesPart = headerParts[0].trim();
    const rawItem = headerParts[1]?.trim() || '(No Item)';

    const matchedSpecies = resolveSpecies(rawSpeciesPart, speciesList);
    if (!matchedSpecies) continue;

    let item = matchedSpecies.requiredItem || rawItem;
    if (!matchedSpecies.requiredItem && itemsList && rawItem !== '(No Item)') {
      const itemNorm = normalizeToken(rawItem);
      const canonicalItem = itemsList.find(
        (it) =>
          it.category !== 'Mega Stone' &&
          (it.name.toLowerCase() === rawItem.toLowerCase() ||
            normalizeToken(it.name) === itemNorm)
      );
      item = canonicalItem ? canonicalItem.name : '(No Item)';
    }

    let ability = matchedSpecies.abilities[0] || 'None';
    let nature = 'Serious';
    let sp: StatSpread = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    const parsedMoves: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^Ability:/i.test(line)) {
        const ab = line.replace(/^Ability:\s*/i, '').trim();
        if (ab) {
          const abNorm = normalizeToken(ab);
          const matchedAb = matchedSpecies.abilities.find(
            (a) => a.toLowerCase() === ab.toLowerCase() || normalizeToken(a) === abNorm
          );
          if (matchedAb) ability = matchedAb;
        }
      } else if (/^(SPs|SP):/i.test(line)) {
        const spBody = line.replace(/^(SPs|SP):\s*/i, '');
        for (const chunk of spBody.split('/')) {
          const m = chunk.trim().match(/^(\d+)\s*(HP|Atk|Def|SpA|SpD|Spe)$/i);
          if (m) {
            const val = Math.min(MAX_SP_PER_STAT, parseInt(m[1], 10));
            const key = STAT_TOKEN_MAP[m[2].toLowerCase()];
            if (key) {
              sp = clampStatSP(sp, key, val);
            }
          }
        }
      } else if (/^EVs:/i.test(line)) {
        // Fallback conversion if user pastes an older EVs team into Champions
        const evBody = line.replace(/^EVs:\s*/i, '');
        for (const chunk of evBody.split('/')) {
          const m = chunk.trim().match(/^(\d+)\s*(HP|Atk|Def|SpA|SpD|Spe)$/i);
          if (m) {
            const evVal = parseInt(m[1], 10);
            const spVal = evToSP(evVal);
            const key = STAT_TOKEN_MAP[m[2].toLowerCase()];
            if (key) {
              sp = clampStatSP(sp, key, spVal);
            }
          }
        }
      } else if (/Nature$/i.test(line)) {
        const nat = line.replace(/\s*Nature$/i, '').trim();
        if (nat) {
          const matchedNature = NATURES.find(
            (n) => n.name.toLowerCase() === nat.toLowerCase()
          );
          if (matchedNature) nature = matchedNature.name;
        }
      } else if (line.startsWith('-')) {
        const mv = line.replace(/^-\s*/, '').trim();
        if (mv && parsedMoves.length < 4) {
          const mvNorm = normalizeToken(mv);
          const matchedMove = matchedSpecies.legalMoves.find(
            (lm) => lm.toLowerCase() === mv.toLowerCase() || normalizeToken(lm) === mvNorm
          );
          if (matchedMove && !parsedMoves.includes(matchedMove)) {
            parsedMoves.push(matchedMove);
          }
        }
      }
    }

    // Fill moves up to 4 from legalMoves if fewer than 4 provided
    while (parsedMoves.length < 4) {
      const fallback = matchedSpecies.legalMoves.find((m) => !parsedMoves.includes(m));
      if (!fallback) {
        parsedMoves.push('');
      } else {
        parsedMoves.push(fallback);
      }
    }

    if (matchedSpecies.isMega && matchedSpecies.requiredItem) {
      item = matchedSpecies.requiredItem;
      ability = matchedSpecies.abilities[0];
    }

    results.push({
      uid: `poke-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      speciesId: matchedSpecies.id,
      item,
      ability,
      nature,
      sp,
      stages: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
      hpPercent: 100,
      status:
        item === 'Flame Orb'
          ? 'Burn'
          : item === 'Toxic Orb'
          ? 'Poison'
          : 'None',
      moves: [parsedMoves[0], parsedMoves[1], parsedMoves[2], parsedMoves[3]],
      activeMoveIndex: null,
    });
  }

  return results;
}
