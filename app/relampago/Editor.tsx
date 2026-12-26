'use client';
import {useState} from 'react';
import {ArrowLeftRight, Plus, Shuffle} from 'lucide-react';
import {blankPair, pairGoal, swap, type Lightning, type Pair, type Player} from '../lib/relampago';
import {dateText} from '../lib/competencia';

type Props={initial:Lightning;fresh:boolean;started:boolean;busy:boolean;error:string;cancel:()=>void;publish:(config:Lightning)=>void};
export default function Editor({initial,fresh,started,busy,error,cancel,publish}:Props){
  const [s,set]=useState<Lightning>(()=>fresh?{...initial,title:'',day:new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bogota'}).format(new Date()),pairs:Array.from({length:4},blankPair)}:initial);
  const [list,type]=useState('');
  const [warning,warn]=useState('');
  const update=(patch:Partial<Lightning>)=>{set({...s,...patch});warn('');};
  const players=s.pairs.flatMap(p=>[p.a,p.b]);
  const change=(i:number,patch:Partial<Pair>)=>update({pairs:s.pairs.map((p,j)=>i===j?{...p,...patch}:p)});
  function fromList(){
    const names=list.split(/\r?\n/).map(n=>n.trim().replace(/^\d+[.)-]\s*/,'')).filter(Boolean);
    if(names.length%2||names.length<8){warn('Escribe un nombre por línea. Se necesitan al menos 8 jugadores y un número par.');return;}
    if(players.some(p=>p.name)&&!confirm('¿Reemplazar la lista en edición?'))return;
    const known=initial.pairs.flatMap(p=>[p.a,p.b]);
    const get=(i:number)=>known.find(p=>p.name.toLowerCase()===names[i].toLowerCase())??{name:names[i],level:'Primera' as const,goal:20};
    update({pairs:Array.from({length:names.length/2},(_,i)=>({a:get(i*2),b:get(i*2+1),goal:null}))});
    type('');
  }
  function shuffle(){
    if(!confirm('¿Sortear de nuevo todas las parejas y recalcular sus metas?'))return;
    let pairs=s.pairs;
    for(let i=players.length-1;i>0;i--)pairs=swap(pairs,i,Math.floor(Math.random()*(i+1)));
    update({pairs});
  }
  function member(p:Pair,i:number,key:'a'|'b'){
    const v=p[key],index=i*2+Number(key==='b');
    const patch=(fields:Partial<Player>)=>change(i,{[key]:{...v,...fields},goal:fields.goal!==undefined?null:p.goal});
    return <div className="rl-person">
      <label>Jugador {key==='a'?1:2}<input required disabled={started} maxLength={72} value={v.name} onChange={e=>patch({name:e.target.value})}/></label>
      <label>Categoría<select value={v.level} onChange={e=>patch({level:e.target.value as Player['level'],goal:e.target.value==='Primera'?20:15})}>
        <option>Primera</option><option>Segunda</option></select></label>
      <label>Meta<input type="number" min="1" max="999" inputMode="numeric" required value={v.goal||''} onChange={e=>patch({goal:+e.target.value})}/></label>
      {!started&&<label className="rl-swap"><ArrowLeftRight size={14} aria-hidden/> Intercambiar
        <select aria-label={'Intercambiar a '+(v.name||('jugador '+(index+1)))} value="" onChange={e=>update({pairs:swap(s.pairs,index,+e.target.value)})}>
          <option value="" disabled>Elegir jugador</option>
          {players.map((x,j)=>Math.floor(j/2)!==i&&<option key={j} value={j}>{'P'+(Math.floor(j/2)+1)+' · '+(x.name||'Sin nombre')}</option>)}
        </select></label>}
    </div>;
  }
  const total=s.pairs.length*(s.pairs.length-1)/2;
  return <form className="org-card rl-editor" onSubmit={e=>{
    e.preventDefault();
    if(list.trim()){warn('Primero forma las parejas con la lista pendiente o vacía el cuadro.');return;}
    if(fresh&&!confirm('¿Publicar esta edición y guardar la anterior en el historial?'))return;
    publish(s);
  }}>
    <div className="mg-top"><h2>{fresh?'Nuevo Torneo Relámpago':'Parejas y metas'}</h2><button type="button" disabled={busy} onClick={cancel}>Cancelar</button></div>
    <fieldset disabled={busy}>
      <fieldset disabled={started}>
        <label>Nombre del torneo<input required maxLength={90} value={s.title} onChange={e=>update({title:e.target.value})}/></label>
        <div className="org-grid">
          <label>Fecha<input type="date" value={s.day} required onChange={e=>update({day:e.target.value})}/></label>
          <label>Inicio<input type="time" value={s.time} required onChange={e=>update({time:e.target.value})}/></label>
          <label>Mesas<input type="number" min="1" max="32" required value={s.tables||''} onChange={e=>update({tables:+e.target.value})}/></label>
        </div>
      </fieldset>
      {started?<p>Ya hay marcadores. Las nuevas metas solo se aplicarán a las partidas pendientes.</p>:<>
        <details><summary>Pegar lista de jugadores</summary>
          <textarea rows={6} value={list} placeholder="Un nombre por línea" onChange={e=>type(e.target.value)}/>
          <button type="button" onClick={fromList}>Formar parejas en orden</button>
        </details>
        <div className="mg-top"><p>Usa «Intercambiar» para cambiar dos jugadores de pareja. Cada uno conserva su categoría y su meta.</p>
        <div className="mg-actions">
          {fresh&&<button type="button" onClick={()=>update({pairs:initial.pairs})}>Usar lista anterior</button>}
          <button type="button" onClick={shuffle}><Shuffle size={16}/> Sortear parejas</button>
        </div></div>
      </>}
      <p>Para el marcador cuenta la meta de la pareja. Se sugiere el promedio de las dos metas individuales, redondeado hacia abajo. Puedes editarlo. Al cambiar de compañero, categoría o meta individual se recalcula la sugerencia.</p>
      <div className="rl-editor-grid">
        {s.pairs.map((p,i)=><section className="rl-team" key={i}>
          <div className="mg-top"><h3>Pareja {i+1}</h3>
            <label className="rl-goal">Meta de pareja<input type="number" min="1" max="999" inputMode="numeric" placeholder={String(pairGoal(p))} value={p.goal??''} onChange={e=>change(i,{goal:e.target.value?+e.target.value:null})}/></label>
          </div>
          {member(p,i,'a')}{member(p,i,'b')}
          <div className="mg-top">
            <span>{p.goal===null?'Automática':'Personalizada'} · {pairGoal(p)} carambolas</span>
            {p.goal!==null&&<button type="button" onClick={()=>change(i,{goal:null})}>Usar sugerida</button>}
            {!started&&s.pairs.length>4&&<button type="button" onClick={()=>{if(confirm('¿Quitar la pareja '+(i+1)+' de la lista?'))update({pairs:s.pairs.filter((_,j)=>i!==j)});}}>Quitar pareja</button>}
          </div>
        </section>)}
      </div>
      {!started&&<button type="button" onClick={()=>update({pairs:[...s.pairs,blankPair()]})}><Plus size={16}/> Añadir pareja</button>}
      <div className="rl-save">
        <strong>{s.pairs.length} parejas · {total} partidas + 2 semifinales y final</strong>
        <p>{dateText(s.day)} · {s.time} · Todas las mesas de la tanda se detienen con la primera victoria.</p>
        {(warning||error)&&<div role="alert">{warning||error}</div>}
        <div className="mg-actions"><button type="button" onClick={cancel}>Cancelar</button><button className="mg-main">{busy?'Guardando…':fresh?'Publicar torneo':'Guardar cambios'}</button></div>
      </div>
    </fieldset>
  </form>;
}
