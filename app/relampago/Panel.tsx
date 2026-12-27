'use client';
import {useEffect,useState} from 'react';
import Image from 'next/image';
import {Copy,Expand,ShieldCheck,Trophy,Zap} from 'lucide-react';
import {dateText,type Match} from '../lib/competencia';
import {champion,matches,podium} from '../lib/formato';
import {pairGoal,pairNumbers,type Panel} from '../lib/relampago';
import Cruces from './Cruces';
import Editor from './Editor';
import Jornadas from './Jornadas';
import Marcador from './Marcador';
import '../gestion/centro.css';
import './relampago.css';

const path='/api/relampago';
const championsPhoto={
  edition:'4d5933fb-e22c-419b-bb99-2806dbf251c2',
  names:['César Contreras','Eugenio Sánchez'],
  src:'/campeones-relampago-2026-12-26.jpg'
};
function Champions({edition,winner}:{edition:string;winner:string}){
  const {names,src}=championsPhoto;
  const normalize=(name:string)=>name.normalize('NFD').replace(/\p{M}/gu,'').trim().replace(/\s+/g,' ').toUpperCase();
  const players=winner.split('/').map(normalize);
  if(edition!==championsPhoto.edition||!names.every(name=>players.includes(normalize(name))))
    return <h2>Campeones · {winner}</h2>;
  return <figure className="rl-champions">
    <a href={src} target="_blank" rel="noopener noreferrer" aria-label="Ver foto completa de los campeones en otra pestaña">
      <Image src={src} alt={names.join(' y ')+' con sus tacos de billar'} fill
        sizes="(max-width: 640px) 94vw, (max-width: 1340px) 46vw, 600px"/>
      <Expand size={34} aria-hidden="true"/>
    </a>
    <figcaption>
      <h2><Trophy size={24} aria-hidden="true"/> Campeones</h2>
      {names.map(name=><strong key={name}>{name}</strong>)}
    </figcaption>
  </figure>;
}
async function request<T>(body?:object,previous=''):Promise<T>{
  const response=await fetch(path+(previous?'?id='+encodeURIComponent(previous):''),{
    method:body?'POST':'GET',cache:'no-store',headers:{'X-Gestion':'1','Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined
  });
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'Error al actualizar el torneo.');
  return data;
}
const message=(e:unknown)=>e instanceof Error?e.message:'Revisa la conexión.';
type Action='draw'|'setup'|'new'|'issue'|'join'|'revoke'|'score';
export default function Relampago({management=false}:{management?:boolean}){
  const [data,set]=useState<Panel>();
  const [previous,history]=useState('');
  const [error,warn]=useState('');
  const [offline,status]=useState('');
  const [busy,wait]=useState(false);
  const [edit,change]=useState<'setup'|'new'>();
  const [round,editRound]=useState<number>();
  const [game,select]=useState<{m:Match;label:string;quick?:boolean}>();
  const [invite,show]=useState('');
  const [login,enter]=useState(false);
  const [tab,view]=useState('Partidos');
  const [copied,copy]=useState(false);
  const [notice,notify]=useState('');
  useEffect(()=>{
    if(busy||game||edit||round)return;
    let active=true,pending=false;
    async function refresh(){
      if(pending)return;
      pending=true;
      try{
        const panel=await request<Panel>(undefined,previous);
        if(active){
          set(panel);status('');
          if(panel.codeStatus!=='disponible')show('');
        }
      }catch(e){if(active)status('Sin actualizar. '+message(e));}
      finally{pending=false;}
    }
    refresh();
    const timer=setInterval(refresh,previous?15000:5000);
    window.addEventListener('focus',refresh);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',refresh);};
  },[previous,busy,game,edit,round]);
  useEffect(()=>{
    if(!notice)return;
    const timer=setTimeout(()=>notify(''),3500);
    return ()=>clearTimeout(timer);
  },[notice]);
  async function send(action:Action,body:object={}){
    if(!data||busy)return;
    wait(true);warn('');notify('');
    try{
      const saved=await request<{code?:string}>({id:data.id,revision:data.revision,action,...body});
      if(action==='issue'||action==='revoke'||action==='new'){show(saved.code||'');copy(false);}
      if(action==='join')enter(false);
      if(action==='new')view('Partidos');
      if(action==='score'||action==='setup'||action==='new'){
        notify(action==='score'?'Marcador actualizado · '+game?.label:action==='new'?'Torneo publicado.':'Cambios guardados.');
      }
      if(action==='draw')notify('Cruces guardados · Jornada '+round);
      editRound(undefined);select(undefined);change(undefined);
      try{set(await request<Panel>());status('');}
      catch{status('Se guardó el cambio. Reconectando…');}
    }catch(e){warn(message(e));}
    finally{wait(false);}
  }
  if(!data)return <div className="org-card" role="status">{offline||'Cargando Torneo Relámpago…'}</div>;
  const {book,config:c,role,codeStatus}=data;
  const admin=management&&!previous&&(role==='super'||role==='organizador');
  const scorer=!previous&&role!=='publico';
  const games=matches(book);
  const numbers=pairNumbers(c);
  const completed=games.filter(m=>m.done).length;
  const ready=games.every(m=>m.stage!=='Grupos'||m.done);
  const winner=champion(book);
  const ties=ready&&!games.some(m=>m.stage!=='Grupos'&&m.done)&&book.RankingGrupos.slice(2,6).some(r=>r[14]);
  const changeEdition=(id:string)=>{history(id);notify('');set(undefined);warn('');show('');view('Partidos');enter(false);};
  if(edit)return <div className="org rl"><Editor initial={c} rosterOnly={role==='anotador'} fresh={edit==='new'} started={edit==='setup'&&completed>0}
    busy={busy} error={error} cancel={()=>{change(undefined);warn('');}} publish={config=>send(edit,{config})}/></div>;
  return <div className="org rl">
    <section className="org-card org-cover">
      <div className="mg-top">
        <div><small><Zap size={14}/> Torneo Relámpago · {previous?'Historial':winner?'Finalizado':ready?'Eliminación':'Todos contra todos'}</small>
          <h2>{c.title}</h2></div>
        <div className="mg-actions">
          {previous?<button onClick={()=>changeEdition('')}>Volver al actual</button>:scorer?<>
            {admin?<button onClick={()=>{warn('');change('new');}}>+ Nuevo relámpago</button>:role==='anotador'?<strong>Acceso de anotador</strong>:<a href="/gestion?relampago=1">Administrar torneo</a>}
            <button className="mg-main" onClick={()=>{warn('');change('setup');}}>Editar parejas y metas</button></>:
            <button onClick={()=>{enter(!login);warn('');}}>Ingresar código</button>}
        </div>
      </div>
      <div className="mg-top"><strong>{dateText(c.day)} · {c.time} · {c.pairs.length} parejas · {c.tables} mesas</strong><b>{completed} de {games.length} partidas</b></div>
      <progress max={games.length||1} value={completed} aria-label="Partidas resueltas"/>
      {winner&&<Champions edition={data.id} winner={winner}/>}
      <div className="rl-rule">En cuanto una pareja alcanza su meta, se detienen todas las partidas de esa tanda. Cada mesa conserva el marcador al corte. Las cuatro mejores parejas pasan a semifinales (1.ª contra 4.ª y 2.ª contra 3.ª). Las ganadoras juegan la final.</div>
      {login&&role==='publico'&&<form className="rl-login" onSubmit={e=>{e.preventDefault();send('join',{code:new FormData(e.currentTarget).get('code')});}}>
        <label>Código de anotador<input name="code" autoComplete="off" type="password" required placeholder="REL-…"/></label>
        <button disabled={busy} className="mg-main">Activar en este navegador</button>
      </form>}
      {admin&&role==='super'&&<div className="rl-access">
        <div className="mg-top">
          <strong><ShieldCheck size={18}/> Anotador · {codeStatus==='activo'?'Acceso activo':codeStatus==='disponible'?'Código sin usar':'Sin acceso'}</strong>
          <div className="mg-actions">
            {codeStatus!=='inactivo'&&<button disabled={busy} onClick={()=>{if(confirm('¿Revocar el acceso del anotador y su código?'))send('revoke');}}>Revocar acceso</button>}
            <button disabled={busy} onClick={()=>{if(codeStatus==='inactivo'||confirm('El código nuevo invalida el anterior y cierra el acceso del anotador. ¿Continuar?'))send('issue');}}>Generar código de anotador</button>
          </div>
        </div>
        {codeStatus==='activo'&&<p>El anotador puede editar parejas antes del primer resultado y ajustar números de grupo y metas pendientes. Ambos pueden registrar y corregir marcadores. Si ambos modifican la misma partida, se pedirá revisar el cambio.</p>}
        {invite&&<><p>Envíalo en privado. Caduca en 60 minutos y solo funciona en el primer navegador que lo active. Durante 16 horas permite editar parejas antes del primer resultado, ajustar grupos y metas y registrar o corregir marcadores de esta edición.</p>
          <div className="rl-login"><label>Código de un solo uso<input readOnly value={invite} onFocus={e=>e.target.select()}/></label>
          <button onClick={async()=>{try{await navigator.clipboard.writeText('Torneo Relámpago · '+c.title+'\n'+location.origin+'/relampago\nPulsa «Ingresar código» y pega este código de un solo uso\n'+invite);copy(true);}catch{warn('Selecciona el código y cópialo manualmente. El enlace es '+location.origin+'/relampago');}}}><Copy size={16}/>{copied?'Copiado':'Copiar código y enlace'}</button>
          <button onClick={()=>show('')}>Ocultar</button></div></>}
      </div>}
    </section>
    {notice&&!game&&<div role="status" className="rl-notice">{notice}</div>}
    {offline&&<div role="status">{offline}</div>}
    {error&&!game&&!round&&<div role="alert">{error}</div>}
    <nav className="rl-tabs" aria-label="Secciones del relámpago">
      {['Partidos','Clasificación','Parejas'].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>view(t)}>{t}</button>)}
    </nav>
    {ties&&<p className="rl-stop">Hay un empate que afecta a las semifinales. Revisa el promedio y las series en Clasificación antes de registrar los cruces.</p>}
    {tab==='Partidos'?<Jornadas key={data.id} book={book} config={c} games={games} editRound={scorer?r=>{warn('');editRound(r);}:undefined} open={scorer?(m,label,quick)=>{warn('');select({m,label,quick});}:undefined}/>:
    tab==='Parejas'?<section className="rl-editor-grid">
      {c.pairs.map((p,i)=><div className="org-card" key={i}><div className="mg-top"><small>Grupo {p.group??i+1}</small><b>Meta {pairGoal(p)}</b></div>
        {[p.a,p.b].map(player=><div className="org-side" key={player.name}><strong>{player.name}</strong><span>{player.level} · {player.goal}</span></div>)}
      </div>)}
    </section>:<section className="org-card">
      {ready&&book.RankingFinal[2]?.[1]&&<><h2>Eliminación</h2>{podium(book).map(([n,v],i)=><div className="org-line mg-top" key={n}><strong>{i+1}. {n}</strong><span>{v}</span></div>)}</>}
      <h2>Todos contra todos</h2><p>Victoria 2 puntos · Empate 1 · Derrota 0. En igualdad de puntos se compara el promedio y luego las series mayores.</p>
      {book.RankingGrupos.slice(2).filter(r=>r[1]).map((r,i)=><div key={r[1]} className={'rl-rank '+(i<4&&!r[12]&&completed?'rl-top':'')}>
        <div><strong>{i+1}. {r[1]}</strong><span> · G{numbers.get(r[1])}</span><div>{r[12]||(ready?i<4?'Semifinalista':'Fuera de semifinales':'Provisional')}{r[14]?' · '+r[14]:''}</div></div>
        <div><b>{r[5]} pts</b><div>{r[13]} jugadas · Prom. {r[10]||'—'} · Series {r[11]||'—'}</div></div>
      </div>)}
    </section>}
    {data.history.length>0&&<details className="org-card"><summary>Historial de relámpagos · {data.history.length}</summary>
      {data.history.map(h=><div className="mg-top org-line" key={h.id}><strong>{h.title} · {dateText(h.day)}</strong><button onClick={()=>changeEdition(h.id)}>Consultar</button></div>)}
    </details>}
    {round&&<Cruces data={data} round={round} busy={busy} error={error} close={()=>{warn('');editRound(undefined);}} save={rows=>send('draw',{rows})}/>}
    {game&&<Marcador book={book} quick={game.quick} game={game.m} label={game.label} busy={busy} error={error} close={()=>{warn('');select(undefined);}} save={result=>send('score',{result,before:game.m})}/>}
  </div>;
}
