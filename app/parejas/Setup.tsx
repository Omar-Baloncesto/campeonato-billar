import { useState } from 'react';
import { ArrowRight, Plus, Shuffle, UsersRound, X } from 'lucide-react';
import { normalize, validateTeams, type League, type Team } from './league';

type Props = {
  roster: string[];
  defaultTarget: number;
  initial?: Team[];
  start: (league: League) => void;
  cancel?: () => void;
};

export default function Setup({roster, defaultTarget, initial, start, cancel}: Props) {
  const [teams, setTeams] = useState<Team[]>(initial ?? [['',''],['','']]);
  const [error, setError] = useState('');
  const used = new Set(teams.flat().map(normalize));
  const free = roster.filter(n => !used.has(normalize(n)));

  function complete() {
    const pool = [...free];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i+1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    setTeams(teams.map(([a,b]) => [a.trim() || pool.pop() || '', b.trim() || pool.pop() || '']));
    setError('');
  }

  return (
    <form className="panel setup" onSubmit={event => {
      event.preventDefault();
      const validation = validateTeams(teams);
      if (validation) return setError(validation);
      const target = Number(new FormData(event.currentTarget).get('target'));
      start({target, teams: teams.map(([a,b]) => [a.trim(),b.trim()]), scores:{}});
    }}>
      <div className="section-title">
        <h2><UsersRound size={20} />Arma las parejas</h2>
        {free.length > 0 && <button type="button" className="text-action" onClick={complete}
          disabled={!teams.flat().some(n => !n.trim())}><Shuffle size={16}/>Completar al azar</button>}
      </div>
      <p className="note">{roster.length ? 'Elige jugadores inscritos o escribe sus nombres.' : 'Escribe el nombre de cada jugador.'} Cada persona juega en una sola pareja.</p>
      <datalist id="roster">{free.map(name => <option key={name} value={name} />)}</datalist>
      <div className="two-col team-grid">
        {teams.map((team,i) => (
          <fieldset key={i}>
            <div className="section-title">
              <h3><b>{i+1}</b>Pareja {i+1}</h3>
              {teams.length > 2 &&
                <button type="button" aria-label={'Quitar pareja ' + (i+1)}
                  onClick={() => {setTeams(teams.filter((_,j) => i !== j));setError('');}}><X size={18}/></button>}
            </div>
            {team.map((name,j) => (
              <label key={j}>Jugador {j+1}
                <input list="roster" autoComplete="off" placeholder="Nombre del jugador" maxLength={60}
                  aria-label={'Pareja ' + (i+1) + ', jugador ' + (j+1)} value={name}
                  onChange={e => {
                    const next: Team = [...team];
                    next[j] = e.target.value;
                    setTeams(teams.map((t,k) => i === k ? next : t));
                    setError('');
                  }}/>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      {teams.length < 32 && <button className="club-btn" type="button" onClick={() => setTeams([...teams,['','']])}>
        <Plus size={17} />Añadir pareja
      </button>}
      <div className="setup-bottom">
        <label>Meta de carambolas
          <input required name="target" type="number" inputMode="numeric" step="1" min="1" max="999" defaultValue={defaultTarget}/>
        </label>
        <div>
          <strong>{teams.length === 2 ? 'Partido único' : 'Todos contra todos'}</strong>
          <p className="note">{teams.length} parejas · {teams.length === 2 ? '1 partido' : teams.length * (teams.length - 1) / 2 + ' partidos'}</p>
        </div>
        <div className="actions">
          {cancel && <button type="button" className="club-btn" onClick={cancel}>Cancelar</button>}
          <button className="club-btn primary">{teams.length === 2 ? 'Iniciar partido' : 'Crear torneo'} <ArrowRight size={17} /></button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
