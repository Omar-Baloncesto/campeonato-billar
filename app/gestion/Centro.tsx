'use client';
import {useState,useRef} from 'react';
import {matches,champion,podium} from '../lib/formato';
import {tournamentAverage} from '../lib/wo';
import {fmtAvg} from '../lib/format';
import {titleOf,modeOf,norm,toISO,time24,type Match,type Result,type Archive} from '../lib/competencia';
import {sport,type Book} from '../lib/gestion-model';
import Nuevo,{type Send} from './Nuevo';
import './centro.css';

const pool=String(sport)==='billar';
const id=(m:Match)=>m.stage+m.index;
type Props={book:Book;archives:Archive[];send:Send;planilla?:(id:string)=>void};
export default function Centro({book,archives,send,planilla}:Props){
  const [create,toggle]=useState(false);
  const [ranking,view]=useState(false);
  const [q,search]=useState(''),[stage,select]=useState(''),[status,filter]=useState('');
  const [error,warn]=useState(''),[notice,info]=useState('');
  const [busy,wait]=useState(false);
  const [edit,set]=useState<Result|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const all=matches(book),win=champion(book),done=all.filter(m=>m.done).length;
  const selected=all.find(m=>m.index===edit?.index&&m.stage===edit?.stage);
  const woWinner=selected?.stage==='Eliminación'&&edit?.absent?(edit.absent==='A'?selected.away:selected.home):'';
  const average=woWinner&&selected?tournamentAverage(book,woWinner,selected.index):null;
  const visible=all.filter(m=>(!stage||stage===m.stage)&&(!status||(status==='played'?m.done:!m.done&&!m.blocked))&&
    norm([m.home,m.away,m.label,m.date,m.stage].join(' ')).includes(norm(q)));
  const order=(m:Match)=>m.done?2:m.blocked?1:0;
  visible.sort((a,b)=>order(a)-order(b)||(a.done?0:(toISO(a.date)+time24(a.time)).localeCompare(toISO(b.date)+time24(b.time))));
  function reset(){search('');select('');filter('');warn('');info('');}
  function open(m:Match){
    warn('');info('');
    set({stage:m.stage,index:m.index,date:toISO(m.date),time:time24(m.time),points:m.points,absent:m.absent||''});
    dialog.current?.showModal();
  }
  function close(){set(null);dialog.current?.close();warn('');}
  async function save(clear=false){
    if(!edit||!selected||busy)return;
    if(!clear&&woWinner&&selected.done&&selected.absent!==edit.absent&&
      !confirm('¿Reemplazar el resultado guardado por un W.O. a favor de '+woWinner+'? Se retirarán las estadísticas de este partido.'))return;
    if(clear&&!confirm('¿Anular el marcador y retirar las estadísticas de este partido? Se conserva la programación.'))return;
    wait(true);warn('');
    try{
      await send({action:'score',result:{...edit,clear}});
      info(selected.label+' · '+(clear?'Resultado anulado.':'Guardado.')+' Clasificación actualizada.');close();
    }catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  async function restore(a:Archive){
    if(!confirm('¿Volver a publicar «'+a.title+'»? Se archivará el campeonato actual con sus resultados.'))return;
    wait(true);warn('');
    try{await send({action:'restore',id:a.id});reset();info('Campeonato recuperado.');}
    catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  if(create)return <Nuevo book={book} send={send} close={()=>{reset();toggle(false);}}/>;
  return <div className="org">
    <div className="org-card org-cover">
      <div className="mg-top"><div><small>{modeOf(book)} · {win?'Finalizado':all.find(m=>!m.done&&!m.blocked)?.stage||'En curso'}</small><h2>{titleOf(book)}</h2></div>
        <button disabled={busy} className="mg-main" onClick={()=>toggle(true)}>+ Nuevo campeonato</button></div>
      <div className="mg-top"><b>{win?'Campeón · '+win:'Progreso del torneo'}</b><span>{done} de {all.length} partidos</span></div>
      <progress value={done} max={all.length||1}/>
      {book.__torneo?.[0]?.[4]&&<b>Suplente · {book.__torneo[0][4]}</b>}
    </div>
    <details className="org-card"><summary>Campeonatos anteriores · {archives.length}</summary>
      {!archives.length&&<p>Al publicar el siguiente campeonato, el actual quedará aquí con todos sus resultados.</p>}
      {archives.map(a=><div className="mg-top org-line" key={a.id}><div><b>{a.title}</b> · {a.mode}<div>{new Date(a.date).toLocaleString('es-CO')}</div></div>
        <button disabled={busy} onClick={()=>restore(a)}>Recuperar</button></div>)}
    </details>
    {error&&!edit&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    <div className="org-board">
      <div className="org-card">
        <div className="mg-top"><h2>Partidos</h2><span>{visible.length} visibles</span></div>
        <div className="org-grid">
          <input type="search" aria-label="Buscar partido" placeholder="Nombre, fecha o partido" value={q} onChange={e=>search(e.target.value)}/>
          <select aria-label="Fase" value={stage} onChange={e=>select(e.target.value)}><option value="">Todas las fases</option>{[...new Set(all.map(m=>m.stage))].map(v=><option key={v}>{v}</option>)}</select>
          <select aria-label="Estado del partido" value={status} onChange={e=>filter(e.target.value)}><option value="">Todos los partidos</option><option value="pending">Por jugar</option><option value="played">Jugados</option></select>
        </div>
        {!visible.length&&<button onClick={reset}>Sin coincidencias · Ver todos</button>}
        {visible.map(m=><div key={id(m)} className="org-game">
          <div><span>{m.label} · {m.date||'Sin fecha'} {m.time} {m.absent&&' · '+(m.absent.startsWith('R')?'Retiro':'W.O.')}</span>
            {[m.home,m.away].map((v,i)=><div key={i} className="org-side"><strong>{v||'Por definir'}</strong><b>{m.stage==='Eliminación'&&m.absent?(m.absent===(i?'B':'A')?'Ausente':'Ganó por W.O.'):m.done?m.scores[i]:'–'}</b></div>)}
          </div>
          <button onClick={()=>open(m)}>{m.done?'Editar':m.blocked?'Programar':'Registrar'}</button>
        </div>)}
      </div>
      <div className="org-card org-rank"><small>{!ranking&&book.RankingFinal[2]?.[1]?'Eliminación':'Ranking de grupos'}</small><h2>Clasificación</h2>
        {book.RankingFinal[2]?.[1]&&<button onClick={()=>view(!ranking)}>{ranking?'Ver eliminación':'Ver grupos'}</button>}
        {(ranking?book.RankingGrupos.slice(2).filter(r=>r[1]).map(r=>[r[1],r[5]+' pts']):podium(book)).map(([name,value],i)=><div className="org-side org-line" key={i}><div>{i+1}. {name}</div><span>{value}</span></div>)}
      </div>
    </div>
    <dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
      {selected&&edit&&<form onSubmit={e=>{e.preventDefault();save();}}>
        <div className="mg-top"><h2>{selected.label}</h2><button type="button" disabled={busy} onClick={close}>Cerrar</button></div>
        <fieldset disabled={busy}>
          <div className="org-grid"><label>{!pool&&!selected.key?'Fecha de la fase':'Fecha'}<input type="date" value={edit.date} onChange={e=>set({...edit,date:e.target.value})}/></label>
            <label>Hora<input type="time" value={edit.time} onChange={e=>set({...edit,time:e.target.value})}/></label></div>
          {selected.blocked?<p>Podrás registrar el resultado cuando se conozcan los dos clasificados.</p>:<>
            <label>Tipo de resultado<select disabled={busy} value={edit.absent} onChange={e=>{warn('');set({...edit,absent:e.target.value});}}>
              <option value="">Partido normal</option><option value="A">W.O. · Faltó {selected.home}</option><option value="B">W.O. · Faltó {selected.away}</option>
              {edit.stage==='Grupos'&&<option value="AB">W.O. · Faltaron ambos</option>}
            </select></label>
            {woWinner&&<div className="org-box" aria-live="polite">
              <strong>Gana por W.O. · {woWinner}</strong>
              <p>2 puntos de partido para quien se presentó. Sin carambolas, entradas ni promedio en este encuentro.</p>
              <b>Promedio general de {woWinner} · {average===null?'Sin partidas jugadas':fmtAvg(average)}</b>
              <p>Se calcula con las partidas jugadas en grupos y eliminación. Este W.O. no cuenta para el promedio.</p>
            </div>}
            {(!edit.absent||edit.absent.startsWith('R'))&&[selected.home,selected.away].map((team,i)=><div className="org-box" key={i}>
              <div className="mg-top"><b>{team}</b><b>{pool?'Meta '+(selected.goals?.[i]||'—'):'Total '+edit.points[i].reduce((a,v)=>a+Number(v),0)}</b></div>
              <div className="org-scores">{edit.points[i].map((v,j)=><label key={j}>{pool?j?'Entradas':'Carambolas':j===4?'Extra':'C'+(j+1)}
                <input aria-label={team+' '+(pool?j?'entradas':'carambolas':'período '+(j+1))} inputMode="numeric" value={v} onChange={e=>{
                  if(!/^\d{0,3}$/.test(e.target.value))return;
                  const points=edit.points.map(a=>[...a]);points[i][j]=e.target.value;set({...edit,points});
                }}/></label>)}</div>
            </div>)}
            {planilla&&selected.key&&<div className="mg-top"><p>Los parciales actualizan la tabla. Para registrar canastas y asistencia, usa la planilla.</p>
              <button type="button" onClick={()=>{if(JSON.stringify(edit.points)!==JSON.stringify(selected.points)&&!confirm('¿Abrir la planilla sin guardar estos parciales?'))return;close();planilla(selected.key!);}}>Abrir planilla</button></div>}
          </>}
        </fieldset>
        {error&&<p role="alert">{error}</p>}
        <div className="mg-actions">{selected.done&&<button type="button" className="mg-delete" disabled={busy} onClick={()=>save(true)}>Anular marcador</button>}
          <button className="mg-main" disabled={busy}>{busy?'Guardando…':'Guardar cambios'}</button></div>
      </form>}
    </dialog>
  </div>;
}
