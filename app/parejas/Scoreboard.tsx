import { stageStyle } from '../lib/stageColors';
import { useState } from 'react';
import { Check, Minus, Pencil, Plus, RotateCcw, Trophy } from 'lucide-react';
import { blankScore, fixtures, standings, type League, type Score } from './league';
import { fmtAvg } from '../lib/format';

export default function Scoreboard({league, save}: {
  league: League;
  save?: (next: League) => void;
}) {
  const {scores, teams, target} = league;
  const matches = fixtures(teams.length);
  const [selected, setSelected] = useState(matches.find(m => !scores[m.key]?.finished)?.key || matches[0].key);
  const match = matches.find(m => m.key === selected) || matches[0];
  const score = scores[match.key] || blankScore();
  const rows = standings(league);
  const done = matches.filter(m => scores[m.key]?.finished).length;
  const complete = done === matches.length;
  const first = rows.filter(row => row.rank === 1);
  const editable = !!save && !score.finished;

  function update(next: Score) {
    save?.({...league, scores: {...scores, [match.key]: next}});
  }

  function change(side: number, field: 'entries' | 'points', value: string) {
    const next = {...score, points: [...score.points], entries: [...score.entries]} as Score;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0) return;
    if (field === 'entries') {
      if (n > 999) return;
      next.entries[side] = n || null;
    } else {
      if (n > target) return;
      next.points[side] = n;
    }
    update(next);
  }

  return (
    <>
      {complete && <div className="pair-winner" role="status">
        <Trophy size={24}/><div><div className="kicker">{first.length > 1 ? 'Empate en el primer puesto' : 'Pareja campeona'}</div>
        {first.map(r => <strong key={r.index}>{r.team.join(' y ')}</strong>)}</div>
      </div>}
      <div className="pair-layout">
        <div>
          <section className="panel" id="marcador">
            <div className="section-title">
              <h2>Marcador</h2><p className="note">Meta de {target} carambolas</p>
            </div>
            <div className="scoreboard">
              {match.sides.map((team,i) => (
                <div key={team}>
                  <div className="kicker">Pareja {team+1}</div>
                  <h3>{teams[team][0]}<br/>{teams[team][1]}</h3>
                  <div className="counter">
                    {editable && <button aria-label={'Restar a pareja ' + (team+1)} disabled={!score.points[i]}
                      onClick={() => change(i,'points',String(score.points[i]-1))}><Minus size={16}/></button>}
                    <input aria-label={'Carambolas de pareja ' + (team+1)}
                      inputMode="numeric" type="number" min={0} max={target} readOnly={!editable}
                      value={score.points[i]} onFocus={e => e.target.select()}
                      onChange={e => change(i,'points',e.target.value)}/>
                    {editable && <button aria-label={'Sumar a pareja ' + (team+1)} disabled={score.points[i] >= target}
                      onClick={() => change(i,'points',String(score.points[i]+1))}><Plus size={16}/></button>}
                  </div>
                  <label>Entradas
                    <input type="number" min={1} max={999} inputMode="numeric" placeholder="—"
                      aria-label={'Entradas de pareja ' + (team+1)} readOnly={!editable}
                      value={score.entries[i] ?? ''} onChange={e => change(i,'entries',e.target.value)}/>
                  </label>
                  <p className="note">Prom. {score.entries[i] ? fmtAvg(score.points[i] / score.entries[i]!) : '—'}</p>
                </div>
              ))}
            </div>
            {score.finished && <p className="result-text">{score.points[0] === score.points[1] ? 'Empate' :
              'Ganó la pareja ' + (match.sides[score.points[0] > score.points[1] ? 0 : 1]+1)}</p>}
            {save && <div className="actions mt-4">
              {editable ? <>
                <button className="club-btn primary" onClick={() => {
                  if (Math.max(...score.points) < target && !window.confirm('Ninguna pareja alcanzó la meta. ¿Finalizar con este marcador?')) return;
                  update({...score, finished:true});
                }}><Check size={17}/>Finalizar partido</button>
                <button className="club-btn" onClick={() => {
                  if (window.confirm('¿Poner a cero solo este partido?')) update(blankScore());
                }}><RotateCcw size={15}/>Reiniciar</button>
              </> : <>
                <button className="club-btn" onClick={() => update({...score, finished:false})}><Pencil size={15}/>Corregir resultado</button>
                {!complete && <button className="club-btn primary" onClick={() =>
                  setSelected(matches.find(m => !scores[m.key]?.finished)!.key)}>Siguiente partido</button>}
              </>}
            </div>}
            {editable && <p className="note mt-4">Usa los botones o escribe el marcador. Las entradas son opcionales.</p>}
          </section>
          {matches.length > 1 && <section className="panel mt-5">
            <div className="section-title"><h2>Partidos</h2><span className="note">{done} de {matches.length} finalizados</span></div>
            <div className="fixtures">
              {matches.map(m => (
                <button key={m.key} style={stageStyle(m.round)} className="phase phase-card" aria-pressed={m.key === match.key} onClick={() => {
                  setSelected(m.key);
                  document.getElementById('marcador')?.scrollIntoView({block:'nearest'});
                }}>
                  <span>J{m.round}</span>
                  <span>{teams[m.sides[0]].join(' / ')}</span>
                  <b>{scores[m.key] ? scores[m.key].points.join(' – ') : 'vs.'}</b>
                  <span>{teams[m.sides[1]].join(' / ')}</span>
                  {scores[m.key]?.finished ? <Check size={15} aria-label="Finalizado"/> : <span/>}
                </button>
              ))}
            </div>
          </section>}
        </div>
        <section className="panel pair-rank">
          <div className="section-title"><h2><Trophy size={19}/>Clasificación</h2></div>
          <table>
            <thead><tr><th>#</th><th>Pareja</th><th>PJ</th><th>CF</th><th>Dif.</th><th>Pts.</th></tr></thead>
            <tbody>{rows.map(row => (
              <tr key={row.index}>
                <td>{row.played ? row.rank : '–'}</td>
                <th scope="row">{row.team[0]}<br/>{row.team[1]}</th>
                <td>{row.played}</td><td>{row.made}</td><td>{row.difference}</td><td>{row.points}</td>
              </tr>
            ))}</tbody>
          </table>
          <p className="note mt-4">Solo cuentan los partidos finalizados (PJ). Victoria, 2 puntos. Empate, 1 punto por pareja.</p>
          <p className="note mt-2">En caso de empate se compara la diferencia de carambolas y luego las carambolas a favor (CF).</p>
        </section>
      </div>
    </>
  );
}
