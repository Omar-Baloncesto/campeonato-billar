'use client';
import { stageStyle } from '../lib/stageColors';

import { useState, useMemo, useRef, useEffect, useCallback, Fragment } from 'react';
import { getCityColor } from '../lib/constants';
import FilterPills from '../components/FilterPills';
import EmptyState from '../components/EmptyState';
import { fmtAvg, EMPTY, fmtPct } from '../lib/format';
import { shortRoundName } from '../lib/rounds';
import type { RankingFinalRow, RankingGroupRow, Player } from '../data/types';

function medal(pos: number) {
  if (pos === 1) return <span className="medal-gold text-lg">🥇</span>;
  if (pos === 2) return <span className="medal-silver text-lg">🥈</span>;
  if (pos === 3) return <span className="medal-bronze text-lg">🥉</span>;
  return <span className="text-text-muted text-sm tabular-nums">{pos}</span>;
}

function normalize(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
}

export default function RankingClient({
  rankingFinal,
  rankingGroups,
  roundNames,
  players,
  pairs,
}: {
  pairs: boolean;
  rankingFinal: RankingFinalRow[];
  rankingGroups: RankingGroupRow[];
  roundNames: Record<number, string>;
  players: Player[];
}) {
  const [tab, setTab] = useState(rankingFinal.length > 0 ? 'final' : 'groups');
  // La hoja nueva trae las columnas que explican el orden; la vieja no.
  const detalleOrden = rankingGroups.some(r => r.groupOrder != null);


  const byName = useMemo(() => {
    const m = new Map<string, Player>();
    for (const p of players) m.set(normalize(p.name), p);
    return m;
  }, [players]);

  const tabs = [
    { key: 'final', label: 'Ranking Final' },
    { key: 'groups', label: 'Ranking de Grupos' },
  ];

  return (
    <div className="animate-fade-in px-4 py-6 md:px-8">
      <div className="max-w-5xl mx-auto">
        <h2 className="text-xl md:text-2xl font-black tracking-wider uppercase gradient-text mb-2">
          Ranking
        </h2>
        <p className="text-sm text-text-muted mb-6">
          Las dos tablas se actualizan al guardar los marcadores. El{' '}
          <strong className="text-text-primary font-semibold">Ranking de Grupos</strong> depende de
          los resultados de cada grupo y el{' '}
          <strong className="text-text-primary font-semibold">Ranking Final</strong> del cuadro de
          eliminación. Una vez iniciada la eliminación, corregir grupos conserva los cruces disputados.
        </p>

        <div className="mb-6">
          <FilterPills items={tabs} active={tab} onChange={setTab} />
        </div>

        {tab === 'final' && (
          rankingFinal.length === 0 ? (
            <EmptyState message="El ranking final todavía no está generado. Se crea al terminar la eliminación, desde el menú «Torneo Billar»." />
          ) : (
            <TablaRankingFinal
              filas={rankingFinal}
              grupos={rankingGroups}
              roundNames={roundNames}
              byName={byName}
              pairs={pairs}
            />
          )
        )}

        {tab === 'groups' && (
          rankingGroups.length === 0 ? (
            <EmptyState message="El ranking de grupos todavía no está generado." />
          ) : (
            <TablaRankingGrupos
              filas={rankingGroups}
              detalleOrden={detalleOrden}
              byName={byName}
              pairs={pairs}
            />
          )
        )}

      </div>
    </div>
  );
}

/* ==================================================================
 *  RANKING DE LA FASE DE GRUPOS
 *
 *  Nada se esconde en pantalla estrecha: la tabla se desliza y las
 *  dos primeras columnas se quedan fijas, igual que en Grupos. Si se
 *  escondieran columnas, los rótulos de arriba dejarían de cuadrar
 *  con lo que hay debajo.
 * ================================================================== */

/** Separador entre bloques de columnas. */
const SEP = 'border-l border-border-light';

function TablaRankingGrupos({
  filas,
  detalleOrden,
  byName,
  pairs,
}: {
  pairs: boolean;
  filas: RankingGroupRow[];
  detalleOrden: boolean;
  byName: Map<string, Player>;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState(false);
  const [desborda, setDesborda] = useState(false);

  const check = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setDesborda(el.scrollWidth > el.clientWidth + 4);
    setFade(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    check();
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      el.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [check]);

  // Columnas fijas al desplazar: # y Jugador.
  const stickyNo = 'sticky left-0 z-20 bg-bg-card w-12 min-w-12 max-w-12 box-border';
  const stickyName = 'club-name sticky left-12 z-20 bg-bg-card';

  return (
    <div className="glass-card rounded-xl overflow-hidden">
      <div className="bg-bg-header px-4 py-3 border-b border-border-light flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-bold tracking-wider text-emerald-400 uppercase">
          Ranking de la Fase de Grupos
        </h3>
        <p className="text-[11px] text-text-muted">
          {filas.length} participantes
          {detalleOrden && <> · primero los 1.º de cada grupo, luego los 2.º…</>}
          {desborda && <span className="text-text-muted/50"> · desliza →</span>}
        </p>
      </div>

      <div className="relative">
        {fade && (
          <div className="absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-bg-card to-transparent z-30 pointer-events-none" />
        )}

        <div ref={scrollRef} className="overflow-x-auto scrollbar-hide">
          <table className="w-full text-sm border-collapse">
            <thead>

              <tr className="text-text-muted/70 text-xs border-b border-border-subtle">
                <th className={`${stickyNo} px-3 py-3 text-left`}>#</th>
                <th className={`${stickyName} px-3 py-3 text-left min-w-[150px]`}>{pairs?'Pareja':'Jugador'}</th>
                <th className="px-3 py-3 text-left">Categoría</th>

                {detalleOrden ? (
                  <>
                    <th className={`${SEP} px-2 py-3 text-center`} title="Grupo">Gr</th>
                    <th className="px-2 py-3 text-center" title="1er criterio: puesto dentro de su grupo">
                      Pos
                    </th>
                    <th className="px-2 py-3 text-center" title="Puntos del grupo: 2 por partido ganado, 1 por empate">
                      Pts
                    </th>
                    <th className="px-2 py-3 text-center" title="Carambolas entre entradas reales de grupos">Prom</th>
                    <th className="px-2 py-3 text-center" title="Series mayores registradas">Series</th>
                    <th className={`${SEP} px-2 py-3 text-center`} title="Carambolas a favor. No cuenta los W.O.">
                      Car
                    </th>
                    <th className="px-2 py-3 text-center" title="Entradas jugadas. No cuenta los W.O.">
                      Ent
                    </th>
                    <th className="px-2 py-3 text-center" title="Partidas disputadas sin W.O.">PJ</th>
                  </>
                ) : (
                  <>
                    <th className={`${SEP} px-2 py-3 text-center`} title="Grupo">Gr</th>
                    <th className="px-2 py-3 text-center">Car</th>
                    <th className="px-2 py-3 text-center">Ent</th>
                    <th className="px-2 py-3 text-center">Prom</th>
                    <th className="px-2 py-3 text-center">Pts</th>
                  </>
                )}
              </tr>
            </thead>

            <tbody>
              {filas.map((r, i) => {
                const p = byName.get(normalize(r.player));
                // La columna C de RankingGrupos trae la categoría. Se usa
                // la de JUGADORES y esa queda de respaldo.
                const category = p?.category || r.categoryOrCity;
                const clasifica = !r.reason && r.groupOrder != null && r.groupOrder <= 2;
                const abreBloque =
                  detalleOrden && r.groupOrder != null &&
                  (i === 0 || filas[i - 1].groupOrder !== r.groupOrder)
                    ? r.groupOrder
                    : null;
                return (
                  <Fragment key={`${r.ranking}-${r.player}`}>
                  {abreBloque != null && (
                    <tr className="border-t border-border-light">
                      <td colSpan={11} className="p-0">
                        {/* El texto va pegado a la izquierda aunque se
                            deslice la tabla, como las columnas fijas. */}
                        <div className="sticky left-0 w-fit px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-text-muted/70 whitespace-nowrap">
                          Los {abreBloque}.º de cada grupo

                        </div>
                      </td>
                    </tr>
                  )}
                  <tr
                    className={`table-row-hover border-b border-border-subtle ${
                      clasifica ? 'bg-emerald/[0.07]' : ''
                    }`}
                  >
                    <td
                      className={`${stickyNo} px-3 py-3 ${
                        clasifica ? 'shadow-[inset_2px_0_0_0_var(--color-emerald)]' : ''
                      }`}
                    >
                      {medal(r.ranking)}
                    </td>
                    <td className={`${stickyName} px-3 py-3 font-semibold whitespace-nowrap`}>
                      {r.player}
                      {(r.reason||r.tie)&&<div className="text-xs text-text-muted">{r.reason||r.tie}</div>}
                    </td>
                    <td className="px-3 py-3 text-xs text-text-muted whitespace-nowrap">
                      {category || EMPTY}
                    </td>

                    {detalleOrden ? (
                      <>
                        <td className={`${SEP} px-2 py-3 text-center font-mono text-text-muted tabular-nums`}>
                          <span className="phase phase-tag phase-number" style={stageStyle(r.group ?? p?.group ?? 0)}>{r.group ?? p?.group ?? EMPTY}</span>
                        </td>
                        <td className="px-2 py-3 text-center font-mono text-text-primary tabular-nums">
                          {r.groupOrder ? `${r.groupOrder}º` : EMPTY}
                        </td>
                        <td className="px-2 py-3 text-center font-mono font-bold text-text-primary tabular-nums">
                          {r.points}
                        </td>
                        <td className="px-2 py-3 text-center font-mono text-text-primary tabular-nums">
                          {fmtAvg(r.average)}
                        </td>
                        <td className="px-2 py-3 text-center font-mono whitespace-nowrap">
                          {r.runs||EMPTY}
                        </td>

                        <td className={`${SEP} px-2 py-3 text-center font-mono text-text-muted/70 italic tabular-nums`}>
                          {r.carambolas}
                        </td>
                        <td className="px-2 py-3 text-center font-mono text-text-muted/70 italic tabular-nums">
                          {r.entries}
                        </td>
                        <td className="px-2 py-3 text-center font-mono text-text-muted/70 italic tabular-nums">
                          {r.disputed??EMPTY}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className={`${SEP} px-2 py-3 text-center font-mono text-text-muted tabular-nums`}>
                          <span className="phase phase-tag phase-number" style={stageStyle(r.group ?? p?.group ?? 0)}>{r.group ?? p?.group ?? EMPTY}</span>
                        </td>
                        <td className="px-2 py-3 text-center font-mono text-emerald-400 tabular-nums">{r.carambolas}</td>
                        <td className="px-2 py-3 text-center font-mono text-text-muted tabular-nums">{r.entries}</td>
                        <td className="px-2 py-3 text-center font-mono text-text-primary tabular-nums">{fmtAvg(r.average)}</td>
                        <td className="px-2 py-3 text-center font-mono font-bold text-text-primary tabular-nums">{r.points}</td>
                      </>
                    )}
                  </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {detalleOrden && (
        <div className="bg-bg-header px-4 py-2.5 border-t border-border-light text-[11px] text-text-muted leading-relaxed">
          <span className="inline-block w-2 h-2 rounded-sm bg-emerald align-middle mr-1.5" />
          Se compara cada puesto de grupo por puntos totales, promedio de las partidas jugadas y series mayores.
          Los W.O. no cuentan para el promedio ni para PJ. Si faltan series o persiste el empate se usa el orden de inscripción.
          Quien figura sin partida jugada tras una ausencia o con W.O. general queda fuera del sorteo.
        </div>
      )}
    </div>
  );
}

/* ==================================================================
 *  RANKING FINAL
 *
 *  Calcada de la hoja RankingFinal, con los mismos rótulos de color.
 *
 *  Todo sale del cuadro de eliminación: la fase de grupos no pinta
 *  nada aquí, son dos torneos distintos.
 *
 *  Lo que de verdad importa es el RENDIMIENTO: carambolas hechas entre
 *  las que tenía que hacer. Es lo que iguala a las dos categorías,
 *  porque Primera juega a 20 y Segunda a 17, así que 17 de 17 (100 %)
 *  rinde más que 18 de 20 (90 %) aunque sean menos carambolas. Ese es
 *  el criterio que separa a los que cayeron en la misma ronda, y por
 *  eso va en el bloque verde.
 *
 *  Con la hoja vieja de tres columnas no hay nada de esto, así que se
 *  enseña la tabla de siempre.
 * ================================================================== */

function TablaRankingFinal({
  filas,
  grupos,
  roundNames,
  byName,
  pairs,
}: {
  pairs: boolean;
  filas: RankingFinalRow[];
  grupos: RankingGroupRow[];
  roundNames: Record<number, string>;
  byName: Map<string, Player>;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [fade, setFade] = useState(false);
  const [desborda, setDesborda] = useState(false);

  const check = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setDesborda(el.scrollWidth > el.clientWidth + 4);
    setFade(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    check();
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      el.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [check]);

  // La hoja nueva trae la etiqueta de hasta dónde llegó; la vieja no.
  const detalle = filas.some(r => !!r.reachedLabel);
  const groupTotals = new Map(grupos.map(g=>[g.player,g]));

  const roundLabel = (round: number) => {
    const name = roundNames[round];
    if (name) return `Llegó a ${shortRoundName(name).toLowerCase()}`;
    return `Ronda ${round}`;
  };

  const stickyNo = 'sticky left-0 z-20 bg-bg-card w-12 min-w-12 max-w-12 box-border';
  const stickyName = 'club-name sticky left-12 z-20 bg-bg-card';

  return (
    <div className="glass-card rounded-xl overflow-hidden">
      <div className="bg-bg-header px-4 py-3 border-b border-border-light flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-bold tracking-wider text-emerald-400 uppercase">
          Ranking Final del Torneo
        </h3>
        <p className="text-[11px] text-text-muted">
          {filas.length} {pairs?'parejas':'jugadores'}
          {detalle && <> · etapa alcanzada y rendimiento</>}
          {desborda && <span className="text-text-muted/50"> · desliza →</span>}
        </p>
      </div>

      <div className="relative">
        {fade && (
          <div className="absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-bg-card to-transparent z-30 pointer-events-none" />
        )}

        <div ref={scrollRef} className="overflow-x-auto scrollbar-hide">
          <table className="w-full text-sm border-collapse">
            <thead>
              {detalle && (
                <tr className="text-[9px] uppercase tracking-[0.14em] font-bold">
                  <th className={`${stickyNo} py-1.5`} />
                  <th className={`${stickyName} py-1.5 text-center text-text-muted/70`}>
                    Quién es
                  </th>
                  <th className="py-1.5" />
                  <th
                    className={`${SEP} px-2 py-1.5 text-center text-emerald-400 bg-emerald/[0.08] whitespace-nowrap`}
                    colSpan={3}
                    title="Estas tres columnas, en este orden, son las que deciden el puesto."
                  >
                    <span className="sm:hidden">Decide el puesto</span>
                    <span className="hidden sm:inline">Así se decide el puesto</span>
                  </th>
                  <th
                    className={`${SEP} px-2 py-1.5 text-center text-amber-400 bg-amber-400/[0.08] whitespace-nowrap`}
                    colSpan={4}
                    title="Estadísticas informativas del campeonato"
                  >
                    <span className="sm:hidden">No ordena</span>
                    <span className="hidden sm:inline">Cómo jugó · no ordena</span>
                  </th>
                </tr>
              )}

              <tr className="text-text-muted/70 text-xs border-b border-border-subtle">
                <th className={`${stickyNo} px-3 py-3 text-left`}>#</th>
                <th className={`${stickyName} px-3 py-3 text-left min-w-[150px]`}>{pairs?'Pareja':'Jugador'}</th>
                <th className="px-3 py-3 text-left">Categoría</th>

                {detalle ? (
                  <>
                    <th className={`${SEP} px-3 py-3 text-left`}>Hasta dónde llegó</th>
                    <th
                      className="px-2 py-3 text-center"
                      title="Carambolas que hizo ÷ carambolas que debía hacer. 17 de 17 (100 %) rinde más que 18 de 20 (90 %)."
                    >
                      % objetivo
                    </th>
                    <th className="px-2 py-3 text-center" title="Carambolas ÷ entradas de toda la eliminación">
                      Prom
                    </th>
                    <th className={`${SEP} px-2 py-3 text-center`} title="Partidas disputadas en eliminación. Se excluyen los pases libres y los W.O.">
                      Partidas
                    </th>
                    <th className="px-2 py-3 text-center" title="Carambolas hechas en toda la eliminación">Car</th>
                    <th className="px-2 py-3 text-center" title="Entradas jugadas en toda la eliminación">Ent</th>
                    <th className="px-2 py-3 text-center" title="Carambolas entre entradas de grupos y eliminación, sin W.O.">Prom. general</th>
                  </>
                ) : (
                  <>
                    <th className="px-3 py-3 text-left hidden md:table-cell">Club</th>
                    <th className="px-4 py-3 text-left">Etapa alcanzada</th>
                  </>
                )}
              </tr>
            </thead>

            <tbody>
              {filas.map((r, i) => {
                const p = byName.get(normalize(r.player));
                const category = r.category || p?.category || '';
                const group = groupTotals.get(r.player);
                const innings = (group?.entries??0)+(r.entries??0);
                const general = innings?((group?.carambolas??0)+(r.carambolas??0))/innings:null;
                // Los bloques son «hasta dónde llegó»: sin separarlos, el
                // rendimiento parece desordenado cuando en realidad solo
                // desempata DENTRO de cada bloque.
                const abreBloque =
                  detalle && r.reachedLabel &&
                  (i === 0 || filas[i - 1].reachedLabel !== r.reachedLabel)
                    ? r.reachedLabel
                    : null;
                const podio = r.ranking <= 3;
                return (
                  <Fragment key={`${r.ranking}-${r.player}`}>
                  {abreBloque != null && i > 1 && (
                    <tr className="border-t border-border-light">
                      <td colSpan={10} className="p-0">
                        <div className="sticky left-0 w-fit px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] text-text-muted/70 whitespace-nowrap">
                          {abreBloque.toUpperCase() === 'EN JUEGO'
                            ? 'Siguen en carrera'
                            : `Cayeron en ${abreBloque.toLowerCase()}`}
                        </div>
                      </td>
                    </tr>
                  )}
                  <tr
                    className={`table-row-hover border-b border-border-subtle ${
                      podio ? 'bg-emerald/[0.05]' : ''
                    }`}
                  >
                    <td className={`${stickyNo} px-3 py-3`}>{medal(r.ranking)}</td>
                    <td className={`${stickyName} px-3 py-3 font-semibold whitespace-nowrap ${podio ? 'text-text-primary' : ''}`}>
                      {r.player}
                    </td>
                    <td className="px-3 py-3 text-xs text-text-muted whitespace-nowrap">
                      {category || EMPTY}
                    </td>

                    {detalle ? (
                      <>
                        <td className={`${SEP} px-3 py-3 whitespace-nowrap`}>
                          <EtapaBadge etiqueta={r.reachedLabel || ''} />
                        </td>
                        <td
                          className={`px-2 py-3 text-center font-mono font-bold tabular-nums whitespace-nowrap ${
                            r.performance != null && r.performance >= 1
                              ? 'text-positive'
                              : 'text-text-primary'
                          }`}
                        >
                          {fmtPct(r.performance)}
                        </td>
                        <td className="px-2 py-3 text-center font-mono text-text-primary tabular-nums">
                          {fmtAvg(r.entries?r.average:null)}
                        </td>
                        <td className={`${SEP} px-2 py-3 text-center font-mono text-text-muted/70 italic tabular-nums`}>
                          {r.matches ?? EMPTY}
                        </td>
                        <td className="px-2 py-3 text-center font-mono text-text-muted/70 italic tabular-nums">
                          {r.carambolas ?? EMPTY}
                        </td>
                        <td className="px-2 py-3 text-center font-mono text-text-muted/70 italic tabular-nums">
                          {r.entries ?? EMPTY}
                        </td>
                        <td className="px-2 py-3 text-center font-mono tabular-nums">{fmtAvg(general)}</td>
                      </>
                    ) : (
                      <>
                        <td className="px-3 py-3 hidden md:table-cell">
                          <div className="flex items-center gap-1.5">
                            <div
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ background: getCityColor(p?.city || '') }}
                            />
                            <span className="text-xs text-text-muted">{p?.city || EMPTY}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-text-primary">
                          {roundLabel(r.roundReached)}
                        </td>
                      </>
                    )}
                  </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {detalle && (
        <div className="bg-bg-header px-4 py-2.5 border-t border-border-light text-[11px] text-text-muted leading-relaxed">
          El promedio general divide el total de carambolas entre las entradas de grupos y eliminación.
          Los W.O. y los pases libres no aportan carambolas ni entradas. El orden de eliminación se determina por{' '}
          <strong className="text-text-primary font-semibold">hasta dónde llegó</strong> →{' '}
          <strong className="text-text-primary font-semibold">% de su objetivo</strong> → promedio.
          El % son las carambolas que hizo entre las que debía hacer, y es lo que iguala a las dos
          categorías: Primera juega a 20 y Segunda a 17, así que{' '}
          <strong className="text-text-primary font-semibold">17 de 17 (100 %) rinde más que 18 de 20 (90 %)</strong>,
          aunque sean menos carambolas.
        </div>
      )}
    </div>
  );
}

/** La etapa, con el color que le corresponde. */
function EtapaBadge({ etiqueta }: { etiqueta: string }) {
  const e = etiqueta.toUpperCase();
  if (e === 'CAMPEÓN' || e === 'CAMPEON') {
    return <span className="medal-gold font-bold tracking-wide">🏆 CAMPEÓN</span>;
  }
  if (e === 'SUBCAMPEÓN' || e === 'SUBCAMPEON') {
    return <span className="medal-silver font-bold tracking-wide">SUBCAMPEÓN</span>;
  }
  if (e === 'EN JUEGO') {
    return (
      <span className="text-emerald-400 font-semibold">
        <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald align-middle mr-1.5" />
        EN JUEGO
      </span>
    );
  }
  return <span style={stageStyle(etiqueta)} className="phase phase-tag">{etiqueta}</span>;
}
