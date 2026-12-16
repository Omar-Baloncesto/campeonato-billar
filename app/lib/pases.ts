import type { EliminationMatch, RankingGroupRow } from '../data/types';
import { normalizeName } from './csv';

type FirstMatch = Pick<EliminationMatch, 'round' | 'match' | 'playerA' | 'playerB'>;
type GroupEntry = Pick<RankingGroupRow, 'player' | 'group' | 'reason'>;

// El cuadro ya sorteado prevalece si después se corrigió una partida de grupos.
export function bracketEntry(matches: FirstMatch[], ranking: GroupEntry[]) {
  const firstRound = matches.reduce((first, m) => Math.min(first, m.round), Infinity);
  const first = matches.filter(m => m.round === firstRound).sort((a, b) => a.match - b.match);
  const seeded = new Set<string>();
  const byes: { name: string; match: number }[] = [];
  let openingMatches = 0;
  for (const m of first) {
    const sides = [m.playerA, m.playerB];
    const names = sides.filter(name => name && name.toUpperCase() !== 'BYE');
    for (const name of names) seeded.add(normalizeName(name));
    if (names.length === 2) openingMatches++;
    // Una plaza sin nombre o un cruce BYE contra BYE no otorgan un pase.
    if (names.length === 1 && sides.some(name => name.toUpperCase() === 'BYE')) {
      byes.push({ name: names[0], match: m.match });
    }
  }
  const ready = first.length > 0 && first.every(m => m.playerA && m.playerB);
  const eliminated = ranking
    .filter(p => !seeded.has(normalizeName(p.player)) && (ready || p.reason))
    .map(({player, group, reason}) => ({player, group, reason: reason || 'Sin clasificación al cuadro'}));
  return { ready, eliminated, byes, qualified: seeded.size, openingMatches, size: first.length * 2 };
}

export type BracketEntry = ReturnType<typeof bracketEntry>;
