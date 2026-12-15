export type Team = [string, string];
export type Score = {
  points: [number, number];
  entries: [number | null, number | null];
  finished: boolean;
};
export type League = {
  teams: Team[];
  target: number;
  scores: Record<string, Score>;
};

export const blankScore = (): Score => ({points: [0, 0], entries: [null, null], finished: false});
export const normalize = (s: string) => s.trim().replace(/\s+/g,' ').toLocaleUpperCase('es')
  .normalize('NFD').replace(/[\u0300\u0301\u0308]/g,'');

export function validateTeams(teams: Team[]) {
  const names = teams.flat().map(normalize);
  if (names.some(n => !n || n.length > 60)) return 'Completa los dos nombres de cada pareja (máximo 60 caracteres).';
  if (new Set(names).size !== names.length) return 'Cada jugador solo puede aparecer una vez. Revisa los nombres repetidos.';
  return '';
}

// Método del círculo. El puesto vacío representa un descanso cuando hay un número impar de parejas.
export function fixtures(count: number) {
  const order = Array.from({length: count}, (_, i) => i);
  if (count % 2) order.push(-1);
  const matches: {round: number; sides: [number, number]; key: string}[] = [];
  for (let round = 1; round < order.length; round++) {
    for (let i = 0; i < order.length / 2; i++) {
      const a = order[i], b = order[order.length - i - 1];
      if (a >= 0 && b >= 0) matches.push({round, sides: [a,b], key: a + '-' + b});
    }
    order.splice(1, 0, order.pop()!);
  }
  return matches;
}

export function standings({teams, scores}: League) {
  const rows = teams.map((team, index) => ({
    team, index, played: 0, points: 0, difference: 0, made: 0, rank: 1,
  }));
  for (const {sides, key} of fixtures(teams.length)) {
    const score = scores[key];
    if (!score?.finished) continue;
    sides.forEach((index, s) => {
      const diff = score.points[s] - score.points[1-s];
      const row = rows[index];
      row.played++;
      row.points += diff > 0 ? 2 : diff === 0 ? 1 : 0;
      row.difference += diff;
      row.made += score.points[s];
    });
  }
  const compare = (a: typeof rows[number], b: typeof rows[number]) =>
    b.points - a.points || b.difference - a.difference || b.made - a.made;
  rows.sort(compare);
  rows.forEach((r,i) => { r.rank = i && !compare(rows[i-1],r) ? rows[i-1].rank : i+1; });
  return rows;
}

const inRange = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max;

// Tanto la copia del navegador como el enlace compartido son datos externos.
export function parseLeague(json: string): League | null {
  try {
    const data: League = JSON.parse(json);
    const {teams, target, scores} = data;
    if (!Array.isArray(teams) || teams.length < 2 || teams.length > 32 ||
        !teams.every(t => Array.isArray(t) && t.length === 2 && t.every(n => typeof n === 'string')) ||
        validateTeams(teams) || !inRange(target,999) || !target ||
        !scores || typeof scores !== 'object' || Array.isArray(scores)) return null;
    const keys = new Set(fixtures(teams.length).map(m => m.key));
    for (const [key, score] of Object.entries(scores)) {
      if (!keys.has(key) || typeof score.finished !== 'boolean' ||
          !Array.isArray(score.points) || score.points.length !== 2 || !score.points.every(n => inRange(n,target)) ||
          !Array.isArray(score.entries) || score.entries.length !== 2 ||
          !score.entries.every(n => n === null || (n > 0 && inRange(n,999)))) return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function encodeLeague(league: League) {
  const bytes = new TextEncoder().encode(JSON.stringify(league));
  return btoa(Array.from(bytes, b => String.fromCharCode(b)).join(''));
}

export function decodeLeague(hash: string) {
  try {
    const bytes = Uint8Array.from(atob(hash), c => c.charCodeAt(0));
    return parseLeague(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}
