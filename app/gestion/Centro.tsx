'use client';
import {useState,useRef} from 'react';
import {matches,champion,podium} from '../lib/formato';
import {tournamentAverage,groupAverage,excluded} from '../lib/wo';
import {fmtAvg} from '../lib/format';
import {titleOf,norm,toISO,time24,type Match,type Result,type Category,type DraftState,categories} from '../lib/competencia';
import {sport,type Book} from '../lib/gestion-model';
import Metas,{PairEditor} from './Metas';
import {rosterLevel,type Level} from '../lib/metas';
import Dias from './Dias';
import {settings} from '../lib/reprogramar';
import {draftStore} from './borrador';
import Nuevo,{type Send} from './Nuevo';
import {CalendarDays, Clock3, Layers, ListFilter, Trophy} from 'lucide-react';
import {phaseOf,stageStyle} from '../lib/stageColors';
import {shortRoundName} from '../lib/rounds';
import './centro.css';

const pool=String(sport)==='billar';
const id=(m:Match)=>m.stage+m.index;
type Props={openPublished:boolean;draft:DraftState;book:Book;category:Category;empty:boolean;archive:()=>void;history:()=>void;send:Send;planilla?:(id:string)=>void};
export default function Centro({openPublished,draft,book,category,empty,archive,history,send,planilla}:Props){
  const [store]=useState(()=>draftStore(category,draft));
  const [create,toggle]=useState(!openPublished&&!!store.data);
  const [generation,restart]=useState(0);
  const [goalsOpen,editGoals]=useState(false);
  const [dates,editDates]=useState(false);
  const [ranking,view]=useState(false);
  const [q,search]=useState(''),[stage,select]=useState(''),[status,filter]=useState('');
  const [error,warn]=useState(''),[notice,info]=useState('');
  const [busy,wait]=useState(false);
  const [edit,set]=useState<Result|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const all=matches(book),win=champion(book),done=all.filter(m=>m.done).length;
  const selected=all.find(m=>m.index===edit?.index&&m.stage===edit?.stage);
  const woWinner=selected&&edit?.absent&&edit.absent!=='AB'?(edit.absent==='A'?selected.away:selected.home):'';
  const average=woWinner&&selected?tournamentAverage(book,woWinner,selected.index,selected.stage):null;
  const out=excluded(book);
  const repeated=edit?.stage==='Grupos'&&edit.absent&&!selected?.automatic
    ?[...excluded(book,edit)].filter(name=>!out.has(name)):[];
  const locked=all.some(m=>m.stage==='Eliminación'&&m.done);
  const phases=['Grupos','Eliminación'].map(label=>{
    const names=[...new Set(all.filter(m=>m.stage===label).map(m=>phaseOf(m.label)))];
    if(label==='Grupos')names.sort((a,b)=>a.localeCompare(b,'es',{numeric:true}));
    return {label,names};
  }).filter(p=>p.names.length);
  const visible=all.filter(m=>(!stage||stage===m.stage||stage===phaseOf(m.label))&&(!status||(status==='played'?m.done:!m.done&&!m.blocked))&&
    norm([m.home,m.away,m.label,m.date,m.stage].join(' ')).includes(norm(q)));
  const order=(m:Match)=>m.done?2:m.blocked?1:0;
  visible.sort((a,b)=>order(a)-order(b)||(a.done?0:(toISO(a.date)+time24(a.time)).localeCompare(toISO(b.date)+time24(b.time))));
  function reset(){search('');select('');filter('');warn('');info('');}
  function open(m:Match){
    warn('');info('');
    set({stage:m.stage,index:m.index,date:toISO(m.date),time:time24(m.time),points:m.points,runs:m.runs,absent:m.absent||''});
    dialog.current?.showModal();
  }
  function close(){set(null);dialog.current?.close();warn('');}
  async function save(clear=false){
    if(!edit||!selected||busy)return;
    if(!clear&&repeated.length&&!confirm('Segunda ausencia de '+repeated.join(', ')+'. Se aplicará W.O. general a sus partidas de grupos. ¿Confirmar?'))return;
    if(!clear&&edit.absent&&selected.done&&selected.absent!==edit.absent&&
      !confirm('¿Reemplazar el resultado guardado por un '+(woWinner?'W.O. a favor de '+woWinner:'doble W.O.')+'? Se retirarán las estadísticas de este partido.'))return;
    if(clear&&!confirm('¿Anular el marcador y retirar las estadísticas de este partido? Se conserva la programación.'))return;
    wait(true);warn('');
    try{
      await send({action:'score',result:{...edit,clear}});
      info(selected.label+' · '+(clear?'Resultado anulado.':'Guardado.')+' Clasificación actualizada.');close();
    }catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  if(create||empty)return <Nuevo store={store} key={generation} discarded={()=>{restart(v=>v+1);toggle(false);}} category={category} empty={empty} book={book} send={send} close={()=>{reset();toggle(false);}} history={history}/>;
  const goals:Partial<Record<Level,number[]>>={};
  for(const row of book['Base de Datos'].slice(2)){
    const level=rosterLevel(book,row);
    if(row[1]&&level)(goals[level]??=[]).push(+row[4]);
  }
  if(category==='parejas')goals.Parejas=book['Base de Datos'].slice(2).filter(r=>r[1]).map(r=>+r[4]);
  async function saveGoals(data:object){
    wait(true);
    try{await send(data);}finally{wait(false);}
  }
  return <div className="org">
    {dates&&<Dias initial={settings(book)} games={all} close={()=>editDates(false)}
      preview={hours=>send({action:'schedule',hours},true)}
      apply={async hours=>{await send({action:'schedule',hours});info('Calendario actualizado. Se conservaron los resultados y los grupos.');}}/>}
    <div className="org-card org-cover">
      <div className="mg-top"><div><small>{categories[category]} · {win||done===all.length?'Finalizado':all.find(m=>!m.done&&!m.blocked)?.stage||'En curso'}</small><h2>{titleOf(book)}</h2></div>
        <div className="mg-actions"><button disabled={busy} onClick={()=>toggle(true)}>{store.data?'Continuar borrador':'+ Nuevo campeonato'}</button>
        <button disabled={busy} aria-expanded={goalsOpen} onClick={()=>{editGoals(!goalsOpen);info('');}}>Meta por categoría</button>
        {done<all.length&&!dates&&<button disabled={busy} onClick={()=>{editDates(true);info('');window.scrollTo(0,0);}}>Editar días de juego</button>}
        <button className="mg-main" disabled={busy} onClick={archive}>Guardar y crear otro</button></div></div>
      {goalsOpen&&<>
        <Metas goals={goals} published busy={busy} apply={(level,goal)=>saveGoals({action:'goals',level,goal})}/>
        {category==='parejas'&&<PairEditor book={book} busy={busy} apply={saveGoals}/>}
      </>}
      <div className="mg-top"><b>{win?'Campeón · '+win:done===all.length?'Final sin campeón':'Progreso del torneo'}</b><span>{done} de {all.length} partidos</span></div>
      <progress value={done} max={all.length||1}/>
      {book.__torneo?.[0]?.[4]&&<b>Suplente · {book.__torneo[0][4]}</b>}
    </div>
    {!!out.size&&<p className="mg-hint">W.O. general por reincidencia en grupos · {[...out].join(', ')}. Para revertirlo, corrige la ausencia registrada. Se conservan las actas originales.</p>}
    {locked&&<p className="mg-hint">El cuadro de eliminación ya se jugó total o parcialmente. Corregir grupos actualiza sus estadísticas y conserva todos los cruces de eliminación.</p>}
    {error&&!edit&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
    <div className="org-board">
      <div className="org-card org-matches">
        <div className="mg-top"><h2><ListFilter size={19} aria-hidden/> Partidos</h2><span aria-live="polite">{visible.length} de {all.length} visibles</span></div>
        <div className="org-grid">
          <input type="search" aria-label="Buscar partido" placeholder="Nombre, fecha o partido" value={q} onChange={e=>search(e.target.value)}/>
          <select aria-label="Fase" value={stage} onChange={e=>select(e.target.value)}><option value="">Todas las fases</option>{phases.map(p=><option key={p.label}>{p.label}</option>)}
            {phases.map(p=><optgroup key={p.label} label={p.label}>{p.names.map(name=><option key={name}>{name}</option>)}</optgroup>)}</select>
          <select aria-label="Estado del partido" value={status} onChange={e=>filter(e.target.value)}><option value="">Todos los partidos</option><option value="pending">Por jugar</option><option value="played">Jugados</option></select>
        </div>
        <div className="org-shortcuts">
          {phases.map(({label,names})=><div key={label} role="group" aria-label={label}>
            <span>{label==='Grupos'?<Layers size={15} aria-hidden/>:<Trophy size={15} aria-hidden/>}{label}</span>
            {names.map(name=><button key={name} style={stageStyle(name)} className="phase"
              aria-pressed={stage===name} aria-label={name} title={name}
              onClick={()=>select(stage===name?'':name)}>
              {label==='Grupos'?name.replace('Grupo ',''):shortRoundName(name)}
            </button>)}
          </div>)}
        </div>
        {!visible.length&&<button onClick={reset}>Sin coincidencias · Ver todos</button>}
        {visible.map(m=><div key={id(m)} className="org-game phase phase-card" style={stageStyle(m.label)}>
          <div className="org-game-meta">
            <span className="phase-tag">{m.stage==='Grupos'?<Layers size={14} aria-hidden/>:<Trophy size={14} aria-hidden/>}{phaseOf(m.label)}</span>
            <span>Partido {m.label.split(' · ')[1]}</span>
            {m.absent&&<span className="org-absence">{m.absent.startsWith('R')?'Retiro':m.absent==='AB'?'Doble W.O.':'W.O.'}</span>}
            <span className="org-kickoff"><CalendarDays size={14} aria-hidden/>{m.date||'Sin fecha'}{m.time&&<><Clock3 size={14} aria-hidden/>{m.time}</>}</span>
          </div>
          <div className="org-players">
            {[m.home,m.away].map((v,i)=><div key={i} className="org-side">
              <strong>{v||'Por definir'}</strong>
              <b className={m.absent?'org-outcome':''}>{m.absent?(m.absent.includes(i?'B':'A')?'Ausente':'Ganó por W.O.'):m.done?m.scores[i]:'–'}</b>
            </div>)}
          </div>
          <button onClick={()=>open(m)}>{m.automatic?'Ver W.O.':m.done?'Editar':m.blocked?'Programar':'Registrar'}</button>
        </div>)}
      </div>
      <div className="org-card org-rank"><small>{!ranking&&book.RankingFinal[2]?.[1]?'Eliminación':'Ranking de grupos'}</small><h2>Clasificación</h2>
        {book.RankingFinal[2]?.[1]&&<button onClick={()=>view(!ranking)}>{ranking?'Ver eliminación':'Ver grupos'}</button>}
        {(ranking?book.RankingGrupos.slice(2).filter(r=>r[1]).map(r=>[r[1],r[12]||r[5]+' pts · '+(r[10]||'—')+(r[14]?' · '+r[14]:'')]):podium(book)).map(([name,value],i)=><div className="org-side org-line" key={i}><div className="org-place"><b>{i+1}</b>{name}</div><span>{value}</span></div>)}
      </div>
    </div>
    <dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
      {selected&&edit&&<form onSubmit={e=>{e.preventDefault();save();}}>
        <div className="mg-top"><h2 className="phase phase-tag" style={stageStyle(selected.label)}>{selected.label}</h2><button type="button" disabled={busy} onClick={close}>Cerrar</button></div>
        <fieldset disabled={busy}>
          <div className="org-grid"><label>{!pool&&!selected.key?'Fecha de la fase':'Fecha'}<input type="date" value={edit.date} onChange={e=>set({...edit,date:e.target.value})}/></label>
            <label>Hora<input type="time" value={edit.time} onChange={e=>set({...edit,time:e.target.value})}/></label></div>
          {selected.automatic?<p>W.O. general por reincidencia. Para revertirlo, corrige una de las ausencias originales. Puedes cambiar la fecha y la hora.</p>:selected.blocked?<p>Podrás registrar el resultado cuando se conozcan los dos clasificados.</p>:<>
            <label>Tipo de resultado<select disabled={busy} value={edit.absent} onChange={e=>{warn('');set({...edit,absent:e.target.value});}}>
              <option value="">Partido normal</option><option value="A">W.O. · Faltó {selected.home}</option><option value="B">W.O. · Faltó {selected.away}</option>
              <option value="AB">W.O. · Faltaron ambos</option>
            </select></label>
            {selected.stage==='Grupos'&&locked&&<p className="mg-hint">Esta corrección conserva los cruces ya sorteados y los resultados de eliminación.</p>}
            {edit.absent&&<p className="mg-hint">UMB · Art. 42. Salvo fuerza mayor, espera 15 minutos desde la hora programada. El art. 75 calcula el promedio con carambolas y entradas reales.</p>}
            {edit.absent&&edit.stage==='Grupos'&&<p className="mg-hint">En grupos, la segunda ausencia implica W.O. general. Cuentan tanto los W.O. individuales como los dobles.</p>}
            {edit.absent==='AB'&&<div className="org-box" role="status"><strong>Doble W.O. · 0 puntos para cada uno</strong>
              <p>Regla del club. Sin ganador, carambolas, entradas ni promedio. {edit.stage==='Grupos'?'Se suma una ausencia a cada participante.':selected===all.at(-1)?'La final quedará sin campeón.':'Ninguno avanza. El siguiente rival tendrá pase libre.'}</p></div>}
            {woWinner&&<div className="org-box" aria-live="polite">
              <strong>Gana por W.O. · {woWinner}</strong>
              <p>2 puntos de partido para quien se presentó. Sin carambolas, entradas ni promedio en este encuentro.</p>
              {edit.stage==='Eliminación'&&<><p>El ausente queda eliminado de inmediato.</p>
              <b>Promedio general de {woWinner} · {average===null?'Sin partidas jugadas':fmtAvg(average)}</b>
              <p>Se calcula con las partidas jugadas en grupos y eliminación. Este W.O. no cuenta para el promedio.</p></>}
            </div>}
            {edit.stage==='Grupos'&&edit.absent&&<div className="org-box">
              <strong>Promedios de grupos sin esta partida</strong>
              {repeated.length>0?<p>Segunda ausencia de {repeated.join(', ')}. Sus partidas quedarán por W.O. general y se excluirán de los promedios.</p>:
                [selected.home,selected.away].map(name=>{
                  const avg=groupAverage(book,name,selected.index,edit.absent);
                  return <div className="org-side" key={name}>{name}<b>{avg===null?'Sin promedio':fmtAvg(avg)}</b></div>;
                })}
              <p>Carambolas entre entradas de las partidas jugadas. El W.O. no suma entradas ni carambolas.</p>
            </div>}
            {(!edit.absent||edit.absent.startsWith('R'))&&[selected.home,selected.away].map((team,i)=><div className="org-box" key={i}>
              <div className="mg-top"><b>{team}</b><b>{pool?'Meta '+(selected.goals?.[i]||'—'):'Total '+edit.points[i].reduce((a,v)=>a+Number(v),0)}</b></div>
              <div className="org-scores">{edit.points[i].map((v,j)=><label key={j}>{pool?j?'Entradas':'Carambolas':j===4?'Extra':'C'+(j+1)}
                <input aria-label={team+' '+(pool?j?'entradas':'carambolas':'período '+(j+1))} inputMode="numeric" value={v} onChange={e=>{
                  if(!/^\d{0,3}$/.test(e.target.value))return;
                  const points=edit.points.map(a=>[...a]);points[i][j]=e.target.value;set({...edit,points});
                }}/></label>)}</div>
              {edit.stage==='Grupos'&&<label>Serie mayor (opcional)
                <input type="text" aria-label={'Series de '+team} value={edit.runs?.[i]||''} placeholder="Ej. 6 o 6, 4, 3" onChange={e=>{
                  const runs=[...(edit.runs||['',''])];runs[i]=e.target.value;set({...edit,runs});
                }}/>
              </label>}
            </div>)}
            {edit.stage==='Grupos'&&!edit.absent&&<p className="mg-hint">Si hay empate en puntos y promedio, se comparan las series mayores. Puedes ingresar varias separadas por comas.</p>}
            {planilla&&selected.key&&<div className="mg-top"><p>Los parciales actualizan la tabla. Para registrar canastas y asistencia, usa la planilla.</p>
              <button type="button" onClick={()=>{if(JSON.stringify(edit.points)!==JSON.stringify(selected.points)&&!confirm('¿Abrir la planilla sin guardar estos parciales?'))return;close();planilla(selected.key!);}}>Abrir planilla</button></div>}
          </>}
        </fieldset>
        {error&&<p role="alert">{error}</p>}
        <div className="mg-actions">{selected.done&&!selected.automatic&&<button type="button" className="mg-delete" disabled={busy} onClick={()=>save(true)}>Anular marcador</button>}
          <button className="mg-main" disabled={busy||selected.automatic&&edit.date===toISO(selected.date)&&edit.time===time24(selected.time)}>{busy?'Guardando…':'Guardar cambios'}</button></div>
      </form>}
    </dialog>
  </div>;
}
