import { fetchPlayers, fetchConfig } from '../lib/sheets';
import PairTournament from './PairTournament';

export const revalidate = 15;
export const metadata = { title: 'Parejas · Billar 3 Bandas' };

export default async function PairPage() {
  const [players, config] = await Promise.all([fetchPlayers(), fetchConfig()]);
  const roster = players.filter(p => p.active).map(p => p.name).sort((a,b) => a.localeCompare(b,'es'));
  return <PairTournament roster={roster} defaultTarget={config.carambolasFinal || 20} />;
}
