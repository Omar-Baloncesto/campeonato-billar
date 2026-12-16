import { fetchPlayers, fetchConfig } from '../lib/sheets';
import PairTournament from './PairTournament';

export const revalidate = 15;
export const metadata = { title: 'Parejas · Billar 3 Bandas' };

export default async function PairPage() {
  const [players, config] = await Promise.all([fetchPlayers(), fetchConfig()]);
  const roster = players.filter(p => p.active).flatMap(p => p.name.split(' / ')).sort((a,b) => a.localeCompare(b,'es'));
  return <><div className="club-wrap"><p>Este modo se guarda en el dispositivo. Para publicar un torneo de parejas, entra en Gestión y elige Nuevo campeonato.</p><a href="/gestion" className="club-btn primary">Abrir gestión</a></div><PairTournament roster={roster} defaultTarget={config.carambolasFinal || 20} /></>;
}
