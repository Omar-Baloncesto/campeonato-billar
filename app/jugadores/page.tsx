import { fetchPlayers } from '../lib/sheets';
import { connected, rowsFor } from '../lib/torneo-db';
import JugadoresClient from './JugadoresClient';

// ISR: la página se regenera cada 15 s como mucho, y al instante
// cuando el Apps Script llama a /api/revalidate al editar una celda.
export const revalidate = 15;

export default async function JugadoresPage() {
  const [players,meta] = await Promise.all([fetchPlayers(),connected?rowsFor('__torneo'):Promise.resolve([])]);
  return <JugadoresClient players={players} pairs={meta[0]?.[2]==='Parejas'} reserve={meta[0]?.[4]} />;
}
