'use client';
import {useState} from 'react';
import {Check, Pencil, Plus, Shuffle, Undo2, Users} from 'lucide-react';
import {blankPair, pairGoal, pairTogether, swap, type Lightning, type Pair, type Player} from '../lib/relampago';
import {norm,unique} from '../lib/competencia';

type Props={initial:Lightning;rosterOnly:boolean;fresh:boolean;started:boolean;busy:boolean;error:string;cancel:()=>void;publish:(config:Lightning)=>void};
const numbered=(pairs:Pair[])=>pairs.map((p,i)=>({...p,group:p.group??i+1}));

export default function Editor({initial,rosterOnly,fresh,started,busy,error,cancel,publish}:Props){
  const [s,set]=useState<Lightning>(()=>fresh?{...initial,title:'',day:new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bogota'}).format(new Date()),pairs:numbered(Array.from({length:4},blankPair))}:{...initial,pairs:numbered(initial.pairs)});
  const [list,type]=useState('');
  const [warning,warn]=useState('');
  const [first,choose]=useState<number>();
  const [order,arrange]=useState<number[]>();
  const [details,expand]=useState<number>();
  const [previous,remember]=useState<Pair[]>();
  const [notice,announce]=useState('');
  const update=(patch:Partial<Lightning>)=>{set({...s,...patch});warn('');announce('');};
  const players=s.pairs.flatMap(p=>[p.a,p.b]);
  const change=(i:number,patch:Partial<Pair>)=>update({pairs:s.pairs.map((p,j)=>i===j?{...p,...patch}:p)});
  function replace(pairs:Pair[],message:string){
    remember(s.pairs);update({pairs});choose(undefined);expand(undefined);arrange(undefined);announce(message);
  }
  function fromList(){
    const names=list.split(/\r?\n/).map(n=>n.trim().replace(/^\d+[.)-]\s*/,'')).filter(Boolean);
    if(names.length%2||names.length<8){warn('Escribe un nombre por línea. Se necesitan al menos 8 jugadores y un número par.');return;}
    try{unique(names);}catch(e){warn((e as Error).message);return;}
    if(players.some(p=>p.name)&&!confirm('¿Reemplazar la lista en edición?'))return;
    const known=[...players,...initial.pairs.flatMap(p=>[p.a,p.b])];
    const get=(i:number)=>({...(known.find(p=>norm(p.name)===norm(names[i]))??{level:'Primera' as const,goal:20}),name:names[i]});
    replace(Array.from({length:names.length/2},(_,i)=>({group:i+1,a:get(i*2),b:get(i*2+1),goal:null})),'Lista cargada. Toca dos nombres para formar una pareja.');
    type('');
  }
  function shuffle(){
    if(!confirm('¿Sortear de nuevo todas las parejas y recalcular sus metas?'))return;
    let pairs=s.pairs;
    for(let i=players.length-1;i>0;i--)pairs=swap(pairs,i,Math.floor(Math.random()*(i+1)));
    replace(pairs,'Sorteo listo. Revisa las metas antes de guardar.');
  }
  function touch(index:number){
    if(first===undefined){choose(index);announce('');expand(undefined);warn('');return;}
    if(Math.floor(first/2)===Math.floor(index/2)){choose(undefined);return;}
    const pairs=pairTogether(s.pairs,first,index);
    replace(pairs,players[first].name+' y '+players[index].name+' quedan juntos en el grupo '+pairs[first>>1].group+'.');
  }
  function pick(index:number){
    if(!order||order.includes(index))return;
    const next=[...order,index];
    if(next.length<players.length){arrange(next);return;}
    replace(s.pairs.map((p,i)=>{
      const a=players[next[2*i]],b=players[next[2*i+1]];
      const prior=s.pairs.find(x=>(x.a===a&&x.b===b)||(x.a===b&&x.b===a));
      return {group:p.group,a,b,goal:prior?.goal??null};
    }),'Todas las parejas están listas. Revisa los grupos y las metas.');
  }
  function member(p:Pair,i:number,key:'a'|'b'){
    const v=p[key],index=i*2+Number(key==='b');
    const patch=(fields:Partial<Player>)=>{expand(i);change(i,{[key]:{...v,...fields}});};
    return <div className="rl-person" key={key}>
      <label>Jugador {index+1}<input required disabled={started} maxLength={72} value={v.name} onChange={e=>patch({name:e.target.value})}/></label>
      <div className="rl-level" role="group" aria-label={'Categoría de '+(v.name||'jugador '+(index+1))}>
        {(['Primera','Segunda'] as const).map(level=><button key={level} type="button" aria-pressed={v.level===level}
          onClick={()=>{if(v.level!==level)patch({level,goal:level==='Primera'?20:15});}}>{level}</button>)}
      </div>
      <label>Meta individual<input type="number" min="1" max="999" inputMode="numeric" required value={v.goal||''} onChange={e=>patch({goal:+e.target.value})}/></label>
    </div>;
  }
  const total=s.pairs.length*(s.pairs.length-1)/2;
  const complete=players.every(p=>p.name.trim());
  const duplicate=s.pairs.find((p,i)=>p.group&&s.pairs.some((q,j)=>j<i&&q.group===p.group));
  const selected=order?.length?players[order[order.length-1]]:undefined;
  return <form className="org-card rl-editor" onSubmit={e=>{
    e.preventDefault();
    if(order)return;
    if(players.some(v=>!Number.isInteger(v.goal)||v.goal<1||v.goal>999)){warn('Revisa las metas individuales. Usa valores entre 1 y 999.');return;}
    if(first!==undefined){warn('Elige al compañero o cancela la selección.');return;}
    if(duplicate){warn('El grupo '+duplicate.group+' está repetido. Escribe un número diferente para cada pareja.');return;}
    if(list.trim()){warn('Primero forma las parejas con la lista pendiente o vacía el cuadro.');return;}
    if(fresh&&!confirm('¿Publicar esta edición y guardar la anterior en el historial?'))return;
    publish(s);
  }}>
    <div className="mg-top"><h2>{fresh?'Nuevo Torneo Relámpago':'Parejas y metas'}</h2><button type="button" disabled={busy} onClick={cancel}>Cancelar</button></div>
    <fieldset disabled={busy}>
      {order?<section className="rl-picking">
        <div className="mg-top"><h3>Grupo {s.pairs[order.length>>1].group}</h3><span>{order.length>>1} de {s.pairs.length} parejas</span></div>
        <p role="status">{order.length%2?'Elige compañero para '+selected?.name+'.':'Toca los dos nombres de la pareja.'}</p>
        <div className="rl-roster">
          {players.map((p,i)=>({p,i})).sort((a,b)=>a.p.name.localeCompare(b.p.name,'es')).map(({p,i})=>{
            const pos=order.indexOf(i);
            return <button key={i} type="button" aria-pressed={pos===order.length-1&&pos>=0&&order.length%2===1} disabled={pos>=0}
              onClick={()=>pick(i)}>{p.name}<span>{pos>=0?'Grupo '+s.pairs[pos>>1].group:p.level+' · '+p.goal}</span></button>;
          })}
        </div>
        <div className="mg-top rl-save"><button type="button" onClick={()=>arrange(undefined)}>Volver sin aplicar</button>
          <button type="button" disabled={!order.length} onClick={()=>arrange(order.slice(0,-1))}><Undo2 size={15}/>Deshacer</button></div>
      </section>:<>
      <details open={fresh}>
        <summary>{fresh?'Datos del torneo':s.title+' · '+s.tables+' mesas'}</summary>
        <fieldset disabled={started||rosterOnly}>
          <label>Nombre del torneo<input required maxLength={90} value={s.title} onChange={e=>update({title:e.target.value})}/></label>
          <div className="org-grid">
            <label>Fecha<input type="date" value={s.day} required onChange={e=>update({day:e.target.value})}/></label>
            <label>Inicio<input type="time" value={s.time} required onChange={e=>update({time:e.target.value})}/></label>
            <label>Mesas<input type="number" min="1" max="32" required value={s.tables||''} onChange={e=>update({tables:+e.target.value})}/></label>
          </div>
        </fieldset>
      </details>
      {started?<p>Ya hay marcadores. Puedes cambiar el número de grupo y las metas de las partidas pendientes. Se conservan las parejas.</p>:<>
        <details open={fresh&&!complete}><summary>Pegar lista de jugadores</summary>
          <textarea rows={6} value={list} placeholder="Un nombre por línea" onChange={e=>type(e.target.value)}/>
          <div className="mg-actions">
            {fresh&&<button type="button" onClick={()=>{replace(numbered(initial.pairs),'Lista anterior cargada.');type('');}}>Usar lista anterior</button>}
            <button type="button" onClick={fromList}>Cargar nombres</button>
          </div>
        </details>
        <div className="mg-top">
          <button type="button" disabled={!complete} onClick={()=>{choose(undefined);arrange([]);}}><Users size={16}/>Armar todas</button>
          <button type="button" disabled={!complete} onClick={shuffle}><Shuffle size={16}/>Sortear parejas</button>
        </div>
        <p>Toca dos nombres para juntarlos en el grupo del primero. Los otros dos quedan juntos. Usa el lápiz para editar los datos individuales.</p>
      </>}
      <div className="rl-pair-head" aria-hidden="true"><span>Grupo</span><span>Jugadores</span><span>Meta</span></div>
      {s.pairs.map((p,i)=>{
        const opened=details===i||!p.a.name.trim()||!p.b.name.trim()||[p.a,p.b].some(v=>!Number.isInteger(v.goal)||v.goal<1||v.goal>999);
        return <section className="rl-pair" key={i}>
          <div className="rl-pair-line">
            <input aria-label={'Número de grupo de la pareja '+(i+1)} type="number" required min="1" max="999" inputMode="numeric"
              aria-invalid={!!duplicate&&duplicate.group===p.group} value={p.group||''} onFocus={e=>e.target.select()} onChange={e=>change(i,{group:+e.target.value})}/>
            <div className="rl-partners">
              {[p.a,p.b].map((v,j)=><button type="button" key={j} aria-pressed={first===2*i+j} disabled={started||!complete}
                onClick={()=>touch(2*i+j)}>{v.name||'Jugador '+(2*i+j+1)}</button>)}
            </div>
            <input type="number" aria-label={'Meta de pareja '+(i+1)} min="1" max="999" inputMode="numeric" placeholder={String(pairGoal(p))} value={p.goal??''}
              onFocus={e=>e.target.select()} onChange={e=>change(i,{goal:e.target.value?+e.target.value:null})}/>
            <button type="button" aria-label={'Editar integrantes de la pareja '+(i+1)} aria-expanded={opened} onClick={()=>{choose(undefined);expand(opened?undefined:i);}}>
              {opened?<Check size={17}/>:<Pencil size={15}/>}
            </button>
          </div>
          {opened&&<div className="rl-inline">
            {member(p,i,'a')}{member(p,i,'b')}
            <div className="mg-top">
              <span>{p.goal===null?'Automática':'Manual'} · {pairGoal(p)} carambolas</span>
              {p.goal!==null&&<button type="button" onClick={()=>change(i,{goal:null})}>Usar sugerida</button>}
              {!started&&s.pairs.length>4&&<button type="button" onClick={()=>{if(confirm('¿Quitar esta pareja de la lista?'))replace(s.pairs.filter((_,j)=>i!==j),'Pareja retirada.');}}>Quitar pareja</button>}
            </div>
          </div>}
        </section>;
      })}
      <p>El número identifica la pareja en el todos contra todos. Escribe su meta o deja el campo vacío para usar la sugerida. Al cambiar compañeros se recalculan las metas de las nuevas parejas.</p>
      {!started&&<button type="button" onClick={()=>{
        const group=Array.from({length:s.pairs.length+1},(_,i)=>i+1).find(n=>!s.pairs.some(p=>p.group===n));
        replace([...s.pairs,{...blankPair(),group}],'');expand(s.pairs.length);
      }}><Plus size={16}/>Añadir pareja</button>}
      <div className="rl-save">
        {first!==undefined?<div className="mg-top"><strong role="status">Elige compañero para {players[first].name}</strong><button type="button" onClick={()=>{choose(undefined);warn('');}}>Cancelar selección</button></div>:
          <strong role="status">{notice||s.pairs.length+' parejas · '+total+' partidas + 2 semifinales y final'}</strong>}
        {(warning||error)&&<div role="alert">{warning||error}</div>}
        {first===undefined&&<div className="mg-actions">
          {previous&&<button type="button" onClick={()=>{update({pairs:previous});remember(undefined);expand(undefined);}}><Undo2 size={15}/>Deshacer</button>}
          <button className="mg-main">{busy?'Guardando…':fresh?'Publicar torneo':'Guardar cambios'}</button>
        </div>}
      </div>
      </>}
    </fieldset>
  </form>;
}
