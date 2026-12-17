import { stageStyle } from './lib/stageColors';
import Link from 'next/link';
import {connected,current as currentTournament} from './lib/torneo-db';
import { fetchConfig, fetchPlayers, fetchResults, fetchEliminationMatches, fetchGroups } from './lib/sheets';
import { CITIES } from './lib/constants';
import { ArrowRight, CalendarDays, ChartNoAxesColumn, ChevronRight, CircleDot, Layers, MapPin, Network, Trophy, UserRound, UsersRound } from 'lucide-react';
import StatCard from './components/StatCard';
import { fmtAvg, fmtPct, fmtInt, fmtDate } from './lib/format';
import { shortRoundName } from './lib/rounds';

// ISR: la página se regenera cada 15 s como mucho, y al instante
// cuando el Apps Script llama a /api/revalidate al editar una celda.
export const revalidate = 15;

export default async function Dashboard() {
  const [config, players, results, elimination, { groups }, current] = await Promise.all([
    fetchConfig(),
    fetchPlayers(),
    fetchResults(),
    fetchEliminationMatches().catch(() => []),
    fetchGroups().catch(() => ({ groups: [], ranking: [] })),
    connected?currentTournament().catch(()=>null):null,
  ]);

  /* ---------------- Eliminación: campeón y podio ---------------- */
  const elimRounds = [...new Set(elimination.map(m => m.round))].sort((a, b) => a - b);
  const maxRound = elimRounds.length ? elimRounds[elimRounds.length - 1] : 0;
  const firstRound = elimRounds.length ? elimRounds[0] : 0;

  const finalMatch = elimination.find(m => m.round === maxRound) || null;
  const champion = finalMatch?.winner || '';
  const runnerUp = finalMatch && !finalMatch.isBye && champion
    ? (champion === finalMatch.playerA ? finalMatch.playerB : finalMatch.playerA)
    : '';

  const semis = elimination.filter(m => m.round === maxRound - 1 && !m.isBye && m.winner);
  const semiLosers = semis.map(m => (m.winner === m.playerA ? m.playerB : m.playerA)).filter(Boolean);

  const podium = champion
    ? [
        { pos: 1 as const, player: champion, round: maxRound, label: finalMatch?.roundName || 'Final' },
        ...(runnerUp?[{ pos: 2 as const, player: runnerUp, round: maxRound, label: finalMatch?.roundName || 'Final' }]:[]),
        ...semiLosers.slice(0, 2).map((p, i) => ({
          pos: (3 + i) as 3 | 4,
          player: p,
          round: maxRound - 1,
          label: semis[0]?.roundName || 'Semifinal',
        })),
      ]
    : [];

  /* ---------------- Números del torneo ---------------- */
  const playedGroup = results.filter(r => r.status === 'played' || r.status === 'draw' || r.status === 'walkover').length;
  const elimReal = elimination.filter(m => !m.isBye);
  const elimPlayed = elimReal.filter(m => m.status === 'played' || m.status === 'walkover').length;
  const byeCount = elimination.filter(m => m.round === firstRound && m.isBye).length;

  let carambolas = 0;
  let entries = 0;
  let best = { avg: -1, player: '' };
  let bestPct = { pct: -1, player: '' };
  for (const r of results) {
    if (r.status !== 'played' && r.status !== 'draw') continue;
    for (const s of [
      { c: r.carambolasA, e: r.entriesA, a: r.averageA, p: r.pctA, n: r.playerA },
      { c: r.carambolasB, e: r.entriesB, a: r.averageB, p: r.pctB, n: r.playerB },
    ]) {
      if (s.c !== null) carambolas += s.c;
      if (s.e !== null) entries += s.e;
      if (s.a !== null && s.a > best.avg) best = { avg: s.a, player: s.n };
      if (s.p !== null && s.p > bestPct.pct) bestPct = { pct: s.p, player: s.n };
    }
  }
  const generalAvg = entries > 0 ? carambolas / entries : null;

  const cityCounts: Record<string, number> = {};
  const categoryCounts: Record<string, number> = {};
  for (const p of players) {
    if (p.city) cityCounts[p.city] = (cityCounts[p.city] || 0) + 1;
    if (p.category) categoryCounts[p.category] = (categoryCounts[p.category] || 0) + 1;
  }

  const stage = champion
    ? 'Torneo finalizado'
    : finalMatch?.status==='walkover'&&elimPlayed===elimReal.length&&playedGroup===results.length?'Final sin campeón': elimination.length > 0 && playedGroup===results.length
      ? `En ${shortRoundName(currentRoundName(elimination, elimRounds))}`
      : playedGroup > 0
        ? 'Fase de grupos'
        : 'Por comenzar';


  const stats = [
    { label: current?.mode==='Parejas'?'Parejas':'Jugadores', value: players.length || config.totalPlayers, icon: UserRound, href: '/jugadores' },
    { label: 'Grupos', value: groups.length || config.totalGroups, icon: Layers, href: '/grupos' },
    { label: 'Partidos de grupo', value: playedGroup, total: results.length, icon: CircleDot, href: '/resultados' },
    { label: 'Eliminación', value: elimPlayed, total: elimReal.length, icon: Network, href: '/eliminacion' },
  ];

  return (
    <div className="club-wrap dashboard">
      <section className="club-hero">
        <div className="kicker"><span className="status-dot" />{stage}</div>
        <h1 style={{overflowWrap:'anywhere'}}>{current?.title||'Campeonato de billar'}<br/><span>3 bandas</span></h1>
        <div className="hero-sub">
          <MapPin size={15} /> Club Tennis Cúcuta
          <span>·</span> {current?.mode||'Individual'} {config.category && config.category!==current?.mode && '· ' + config.category}
        </div>
        <div className="actions">
          <Link href="/gestion" className="club-btn primary"><UsersRound size={18} />Organizar campeonato</Link>
          <Link href="/parejas" className="club-btn ghost">Parejas local</Link>
          <Link href="/calendario" className="club-btn ghost"><CalendarDays size={17} />Calendario</Link>
        </div>
      </section>

      <div className="summary">
        {stats.map(({ label, value, total, icon: Icon, href }) => (
          <Link key={href} href={href}>
            <Icon size={23} />
            <div><strong>{value}{total !== undefined && <small> / {total}</small>}</strong>{label}</div>
            <ChevronRight size={15} />
          </Link>
        ))}
      </div>

      {champion && finalMatch && (
        <div className="two-col">
          <section className="panel final phase phase-card" style={stageStyle("Final")}>
            <div className="section-title">
              <h2><Trophy size={20} />Gran final</h2>
              <Link href="/eliminacion">Ver cuadro <ArrowRight size={15} /></Link>
            </div>
            {finalMatch.isoDate && <p className="final-date">{fmtDate(finalMatch.isoDate)}</p>}
            <div className="final-score">
              {[
                [finalMatch.playerA, finalMatch.carambolasA, finalMatch.averageA, finalMatch.pctA] as const,
                [finalMatch.playerB, finalMatch.carambolasB, finalMatch.averageB, finalMatch.pctB] as const,
              ].map(([name, score, avg, pct], index) => (
                <div className={name === champion ? 'winner' : ''} key={index}>
                  <div>
                    <span className="kicker">{name === champion ? 'Campeón' : 'Subcampeón'}</span>
                    <h3>{name}</h3>
                    <small>Prom. {fmtAvg(avg)} · {fmtPct(pct, 0)}</small>
                  </div>
                  <strong>{fmtInt(score)}</strong>
                </div>
              ))}
            </div>
          </section>
          <section className="panel">
            <div className="section-title">
              <h2><ChartNoAxesColumn size={20}/>Podio final</h2>
              <Link href="/ranking">Ver ranking <ArrowRight size={15} /></Link>
            </div>
            {podium.map(p => (
              <div className="podium-row" key={p.pos}>
                <b>{p.pos}</b>
                <strong>{p.player}</strong>
                <small>{['Campeón','Subcampeón','Semifinal','Semifinal'][p.pos - 1]}</small>
              </div>
            ))}
          </section>
        </div>
      )}

      {(best.avg >= 0 || bestPct.pct >= 0) && (
        <section>
          <div className="section-title">
            <h2>Fase de grupos</h2>
            <Link href="/resultados">Ver resultados <ArrowRight size={15}/></Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard label="Carambolas" value={carambolas} />
            <StatCard label="Promedio general" value={fmtAvg(generalAvg)} hint="Carambolas por entrada" />
            <StatCard label="Mejor promedio" value={fmtAvg(best.avg >= 0 ? best.avg : null)} hint={best.player} accent />
            {config.mixedCategories
              ? <StatCard label="Mejor % del objetivo" value={fmtPct(bestPct.pct >= 0 ? bestPct.pct : null)} hint={bestPct.player} accent />
              : <StatCard label="Límite de entradas" value={config.entriesLimit} hint={config.timePerEntry + ' s por entrada'} />}
          </div>
        </section>
      )}

      <div className="two-col">
        {[cityCounts, categoryCounts].map((counts, i) => (
          <section className="panel" key={i}>
            <div className="section-title">
              <h2>{i ? 'Categorías' : 'Jugadores por club'}</h2>
              <Link href={i ? '/configuracion' : '/jugadores'}>{i ? 'Reglamento' : 'Inscritos'} <ArrowRight size={15}/></Link>
            </div>
            {Object.entries(counts).sort((a,b) => b[1] - a[1]).map(([name, count]) => (
              <div className="club-row" key={name}>
                <strong>{name}</strong>
                <div><div style={{ width: (100 * count / players.length) + '%', background: CITIES[name]?.safeColor }} /></div>
                <b>{count}</b>
              </div>
            ))}
            {!Object.keys(counts).length && <p>Sin inscripciones disponibles.</p>}
            {i === 1 && byeCount > 0 && <p className="note mt-4">{byeCount} pases directos en la primera ronda.</p>}
          </section>
        ))}
      </div>
    </div>
  );
}

function currentRoundName(
  matches: { round: number; isBye: boolean; status: string; roundName: string }[],
  rounds: number[],
): string {
  for (const r of rounds) {
    const real = matches.filter(m => m.round === r && !m.isBye);
    if (real.some(m => m.status === 'pending')) return real[0]?.roundName || 'Ronda ' + r;
  }
  const last = rounds[rounds.length - 1];
  return matches.find(m => m.round === last)?.roundName || '';
}
