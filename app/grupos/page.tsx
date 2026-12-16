import { fetchGroups, fetchConfig, fetchEliminationMatches } from '../lib/sheets';
import GruposClient from './GruposClient';

// ISR: la página se regenera cada 15 s como mucho, y al instante
// cuando el Apps Script llama a /api/revalidate al editar una celda.
export const revalidate = 15;

export default async function GruposPage() {
  const [{ groups, ranking }, config, bracket] = await Promise.all([
    fetchGroups(),
    fetchConfig(),fetchEliminationMatches(),
  ]);
  return <GruposClient first={bracket.filter(m=>m.round===1)} groups={groups} ranking={ranking} config={config} />;
}
