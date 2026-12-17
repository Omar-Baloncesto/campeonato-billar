import type { CSSProperties } from 'react';
import { shortRoundName } from './rounds';

// El color depende de la fase, incluso si se filtra o cambia el orden de las partidas.
const groups = [
  '#009978', '#3075e3', '#ec8030', '#9856d6', '#de507f', '#099cb8',
  '#80a128', '#bf56af', '#ad7146', '#6478ac', '#d44940', '#20aa9e',
];
const rounds: Record<string, string> = {
  '64avos': '#497389',
  '32avos': '#087eb3',
  '16avos': '#5d54de',
  octavos: '#b83ccb',
  cuartos: '#e34858',
  semifinal: '#e35e14',
  final: '#d59a06',
};

export function phaseOf(label: string) {
  return label.split(' · ')[0];
}

export function stageColor(stage: string | number): string {
  if (typeof stage === 'number') {
    if (stage < 1) return '#748594';
    return groups[stage - 1] ?? `hsl(${(stage * 137.508) % 360} 62% 46%)`;
  }
  const name = phaseOf(stage);
  const group = /^Grupo (\d+)$/i.exec(name);
  if (group) return stageColor(Number(group[1]));
  const round = shortRoundName(name).toLowerCase();
  return rounds[round] ?? `hsl(${(Number(name.match(/\d+/)?.[0] || 0) * 137.508 + 210) % 360} 70% 47%)`;
}

export function stageStyle(stage: string | number): CSSProperties {
  return { '--phase': stageColor(stage) } as CSSProperties;
}
