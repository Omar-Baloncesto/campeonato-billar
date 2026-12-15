'use client';

import { useEffect, useState } from 'react';
import { Link2, Pencil, Plus, UsersRound } from 'lucide-react';
import { encodeLeague, decodeLeague, parseLeague, type League } from './league';
import Setup from './Setup';
import Scoreboard from './Scoreboard';
import './pairs.css';

const KEY = 'club-tennis.parejas.v1';
const HASH = '#tabla=';

export default function PairTournament({roster, defaultTarget}: {roster: string[], defaultTarget: number}) {
  const [league, setLeague] = useState<League | null>(null);
  const [mode, setMode] = useState<'loading'|'setup'|'play'|'share'|'edit'|'invalid'>('loading');
  const [warning, setWarning] = useState('');
  const [link, setLink] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    function load() {
      setLink('');
      const hash = window.location.hash;
      if (hash.startsWith(HASH)) {
        const view = decodeLeague(hash.slice(HASH.length));
        setLeague(view);
        setMode(view ? 'share' : 'invalid');
        return;
      }
      let saved = null;
      try {
        const value = localStorage.getItem(KEY);
        if (value) saved = parseLeague(value);
      } catch {
        setWarning('El almacenamiento está bloqueado. Los cambios solo durarán en esta pestaña.');
      }
      setLeague(saved);
      setMode(saved ? 'play' : 'setup');
    }
    load();
    window.addEventListener('hashchange',load);
    return () => window.removeEventListener('hashchange',load);
  }, []);

  function save(next: League) {
    setLink('');
    setLeague(next);
    setMode('play');
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      setWarning('No se pudo guardar en el navegador. Mantén esta pestaña abierta.');
    }
  }

  async function share() {
    if (!league) return;
    const url = location.origin + '/parejas' + HASH + encodeLeague(league);
    setLink(url);
    setCopied(false);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Si el navegador no permite copiar, se muestra el enlace seleccionable.
    }
  }

  const playing = mode === 'play' || mode === 'share';
  return (
    <div className="club-wrap pairs">
      <section className="club-hero">
        <div className="kicker"><UsersRound size={16}/> Billar a tres bandas</div>
        <h1>Juego en <span>parejas</span></h1>
        <div className="hero-sub">{mode === 'share' ? 'Copia compartida · Solo lectura' :
          'Dos contra dos · Partido único o todos contra todos'}</div>
      </section>
      {mode === 'loading' && <p role="status">Cargando parejas…</p>}
      {warning && <p role="alert">{warning}</p>}
      {mode === 'invalid' && <p role="alert">El enlace está incompleto o no es válido.</p>}
      {(mode === 'invalid' || mode === 'share') &&
        <button className="club-btn justify-self-start" onClick={() => {location.hash = '';}}>Volver a mis parejas</button>}
      {mode === 'play' && league && <div className="actions">
        <button className="club-btn" onClick={share}><Link2 size={16}/>Compartir tabla</button>
        {!Object.keys(league.scores).length && <button className="club-btn" onClick={() => setMode('edit')}><Pencil size={16}/>Editar parejas</button>}
        <button className="club-btn" onClick={() => {setMode('setup');setLink('');}}><Plus size={16}/>Nuevo torneo</button>
      </div>}
      {link && mode === 'play' && <div className="panel shared-link">
        <p role="status">{copied ? 'Enlace copiado.' : 'Copia el enlace.'} Incluye los nombres y resultados de este momento. Para enviar cambios, vuelve a compartir.</p>
        <input readOnly aria-label="Enlace a la tabla" value={link} onFocus={e => e.target.select()}/>
      </div>}
      {(mode === 'setup' || mode === 'edit') &&
        <Setup roster={roster} defaultTarget={mode === 'edit' && league ? league.target : defaultTarget}
          initial={mode === 'edit' ? league?.teams : undefined}
          cancel={league ? () => setMode('play') : undefined}
          start={next => {
            if (league && mode !== 'edit' && !window.confirm('El nuevo torneo reemplazará el que está guardado en este navegador. ¿Continuar?')) return;
            save(next);
            window.scrollTo(0,0);
          }}/>}
      {playing && league && <Scoreboard league={league} save={mode === 'play' ? save : undefined}/>}
      {!['loading','share','invalid'].includes(mode) &&
        <p className="note">El torneo de parejas se guarda en este navegador. Los resultados del campeonato individual se mantienen separados.</p>}
    </div>
  );
}
