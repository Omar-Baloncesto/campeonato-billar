import { fetchEliminationMatches, fetchConfig, fetchRankingGroups } from '../lib/sheets';
import { bracketEntry } from '../lib/pases';
import EliminacionClient from './EliminacionClient';

// ISR: la página se regenera cada 15 s como mucho, y al instante
// cuando el Apps Script llama a /api/revalidate al editar una celda.
export const revalidate = 15;

export default async function EliminacionPage() {
  const [matches, config, ranking] = await Promise.all([fetchEliminationMatches(), fetchConfig(), fetchRankingGroups()]);
  return <EliminacionClient matches={matches} config={config} entry={bracketEntry(matches, ranking)} />;
}
