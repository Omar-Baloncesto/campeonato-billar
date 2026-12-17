'use client';
import {stageStyle} from '../lib/stageColors';
import {useRef,useState,useLayoutEffect,useEffect,useSyncExternalStore} from 'react';
import type {Book} from '../lib/gestion-model';
import {type Setup,type Match,type Entry,type Category,pairLevels,categories,norm,toISO,modeOf,nameOf,unique,validate} from '../lib/competencia';
import {balanced,bucketsFor,suggested} from '../lib/distribucion';
import {matches,start} from '../lib/formato';
import type {DraftStore} from './borrador';
import Dias,{Days} from './Dias';
import {scheduleDays} from '../lib/horarios';
import Metas from './Metas';
import {defaultGoal,levelFor,members,pairDefault,setDraftGoal,updatePair,type Level} from '../lib/metas';
import {PairGroups,PairList,PairHeading,PairMatch} from './Parejas';
import pairStyles from './Parejas.module.css';
import Grupos from './Grupos';

export type Send=(edit:object,preview?:boolean)=>Promise<Match[]>;

function shuffle<T>(values:T[]){
  const arr=values.slice();
  for(let i=arr.length-1;i>0;i--){
    const j=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*(i+1));
    [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
}
const up=()=>window.scrollTo({top:0,behavior:'smooth'});
export default function Nuevo({store,discarded,book,category,empty,send,close,history}:{store:DraftStore;discarded:()=>void;book:Book;category:Category;empty:boolean;send:Send;close:()=>void;history:()=>void}){
  function entry(name='',partner=''):Entry{
    const level=category==='segunda'?'Segunda':'Primera';
    const t={name,partner,category:level,partnerCategory:s.mode==='Parejas'?'Primera':undefined,players:'',city:'',color:''};
    return {...t,goal:defaultGoal(s,levelFor(s,t))};
  }
  const [initial]=useState(store.data);
  const [s,set]=useState<Setup>(()=>initial?.setup??({mode:category==='parejas'?'Parejas':'Individual',title:'',end:new Date(Date.now()-18000000+13*86400000).toISOString().slice(0,10),until:'22:00',weekdays:[1,2,3,4,5,6,0],start:new Date(Date.now()-18000000).toISOString().slice(0,10),
    time:'17:00',size:4,legs:1,days:1,duration:60,seconds:40,limit:30,teams:[],reserve:''}));
  function build(setup:Setup){
    const copy=structuredClone(book);
    start(copy,{...setup,overrides:undefined},'borrador');
    return matches(copy);
  }
  const [restored]=useState(()=>{
    if(initial?.step===4)try{return build(s);}catch{return [];}
    return [];
  });
  const [step,go]=useState(initial?.step===4&&!restored.length?3:initial?.step||1);
  const [list,write]=useState(initial?.list||''),[pick,choose]=useState(initial?.pick||'');
  const [busy,wait]=useState(false);
  const [error,warn]=useState('');
  const [preview,show]=useState<Match[]>(restored);
  const [auto,automatic]=useState(initial?.auto??true);
  const [dates,editDates]=useState(false);
  const [defaults]=useState(s);
  const saved=useSyncExternalStore(store.subscribe,store.snapshot,()=> '');
  useLayoutEffect(()=>{
    if(defaults===s&&list===(initial?.list||'')&&pick===(initial?.pick||'')&&
      step===(initial?.step||1)&&auto===(initial?.auto??true)&&store.data===initial)return;
    store.change({setup:s,step,list,pick,auto});
  },[store,initial,defaults,s,step,list,pick,auto]);
  useEffect(()=>{
    store.sync();
    window.addEventListener('pagehide',store.sync);
    window.addEventListener('online',store.sync);
    return ()=>{
      window.removeEventListener('pagehide',store.sync);
      window.removeEventListener('online',store.sync);
      store.sync();
    };
  },[store]);
  async function resolve(local:boolean){
    wait(true);
    try{await store.resolve(local);warn('');}catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  async function discard(){
    if(!confirm('¿Descartar este borrador y sus grupos? Los torneos publicados quedan intactos.'))return;
    wait(true);
    try{store.change(null);await store.flush();discarded();}
    catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  const pair=s.mode==='Parejas',unit=pair?'parejas':'jugadores';
  const people=s.teams.flatMap(t=>pair?[t.name,t.partner]:[t.name]);
  const pending=list.split(pair?/[\n/]/:/\n/).map(v=>v.trim()).filter(Boolean);
  const odd=pair&&pending.length%2===1;
  const reserveField=useRef<HTMLSelectElement>(null);
  const reserveName=s.reserve?.trim()||'';
  const listedReserve=odd&&reserveName?pending.findIndex(name=>norm(name)===norm(reserveName)):-1;
  const returning=odd&&!!reserveName&&listedReserve<0;
  const newPairs=Math.floor((pending.length+Number(returning))/2);
  function move(i:number){go(i);warn('');up();}
  function change(p:Partial<Setup>){
    const reset=p.teams&&p.teams.length!==s.teams.length||p.size!==undefined&&p.size!==s.size;
    set({...s,...p,...(reset?{groupCount:undefined,assignment:undefined}:{})});warn('');
  }
  function edit(i:number,p:Partial<Entry>){change({teams:s.teams.map((t,j)=>i===j?{...t,...p}:t)});}
  // Construye la inscripción completa antes de cambiar el borrador o vaciar la lista.
  function withPending(random:boolean):Setup{
    let arr=pending.slice(),reserve=reserveName;
    if(!arr.length)throw Error('Escribe los nombres para añadirlos.');
    if(returning){arr.unshift(reserve);reserve='';}
    else if(odd){
      const index=listedReserve>=0?listedReserve:Number(pick)-1;
      if(!Number.isInteger(index)||index<0||index>=arr.length){
        reserveField.current?.closest('details')?.setAttribute('open','');
        reserveField.current?.focus();
        throw Error('Elige un suplente para completar las parejas. La lista se conserva.');
      }
      reserve=arr.splice(index,1)[0];
    }
    if(random)arr=shuffle(arr);
    const teams=s.teams.slice();
    for(let i=0;i<arr.length;i+=pair?2:1){
      const t=entry(arr[i],pair?arr[i+1]:'');
      if(returning&&s.reserveCategory){
        if(t.name===s.reserve?.trim())t.category=s.reserveCategory;
        if(t.partner===s.reserve?.trim())t.partnerCategory=s.reserveCategory;
        t.goal=defaultGoal(s,levelFor(s,t));
      }
      teams.push(t);
    }
    const added=teams.length-s.teams.length;
    return {...s,teams,reserve,reserveCategory:odd&&listedReserve<0?undefined:s.reserveCategory,
      assignment:s.assignment?.concat(Array(added).fill(0)),
      groupCount:added&&!s.assignment?undefined:s.groupCount};
  }
  function paste(random:boolean){
    try{
      const next=withPending(random);
      set(next);write('');choose('');warn('');
    }catch(e){warn((e as Error).message);}
  }
  function load(){
    if((s.teams.length||list.trim()||s.reserve)&&!confirm('¿Reemplazar el borrador de inscritos por la lista actual?'))return;
    const rows=book['Base de Datos'].slice(2).filter(r=>r[1]);
    const previousPairs=modeOf(book)==='Parejas';
    const prior=previousPairs?book.__torneo?.[0]?.[4]||'':'';
    const names=rows.flatMap(r=>previousPairs?r[1].split(' / '):[r[1]]);
    if(!pair&&prior)names.push(prior);
    choose('');
    if(pair&&names.length%2){
      change({teams:[],reserve:''});write(names.join('\n'));return;
    }
    const teams:Entry[]=[];
    const byName=new Map(rows.map(r=>[r[1],r]));
    for(let i=0;i<names.length;i+=pair?2:1){
      const t=entry(names[i],pair?names[i+1]:'');
      const r=byName.get(nameOf(t))||byName.get(t.name);
      if(pair&&previousPairs&&r)[t.category,t.partnerCategory]=members(book,r);
      const priorGoal=r?.[2]===t.category||pair&&previousPairs?Number(r?.[4])||t.goal:t.goal;
      teams.push({...t,goal:s.goals?.[levelFor(s,t)]??priorGoal,city:r?.[3]||''});
    }
    const goals={...s.goals};
    if(pair&&previousPairs)for(const level of pairLevels)goals[level]??=goals.Parejas??pairDefault(book,level);
    const reserveCategory=pair&&prior?book.CONFIGURACION.find(r=>r[0]==='Categoría del suplente')?.[1]:undefined;
    write('');change({teams,goals,reserve:pair?prior:'',reserveCategory,assignment:undefined,groupCount:undefined});
  }
  function swapReserve(index:number){
    if(index<0)return;
    const teams=s.teams.slice(),i=Math.floor(index/2),key=index%2?'partner':'name';
    const memberLevel=index%2?'partnerCategory':'category';
    const reserveCategory=teams[i][memberLevel]??'Primera';
    teams[i]=updatePair(s,teams[i],{[key]:s.reserve||'',[memberLevel]:s.reserveCategory??'Primera'});
    change({teams,reserve:people[index],reserveCategory});
  }
  function remix(){
    const players=shuffle(s.teams.flatMap(t=>[
      {name:t.name,category:t.category},{name:t.partner,category:t.partnerCategory??'Primera'}
    ]));
    change({teams:s.teams.map((t,i)=>{
      const [a,b]=[players[2*i],players[2*i+1]];
      const same=s.teams.find(v=>v.name===a.name&&v.partner===b.name||v.name===b.name&&v.partner===a.name);
      const next=updatePair(s,t,{name:a.name,category:a.category,partner:b.name,partnerCategory:b.category});
      return same?{...next,goal:same.goal}:next;
    })});
  }
  function prepare(){
    try{
      const next=pending.length?withPending(false):s;
      const teams=next.teams.map(t=>({...t,name:t.name.trim(),partner:t.partner.trim()})),reserve=next.reserve?.trim()||'';
      if(teams.length<2)throw Error('Se necesitan al menos dos '+unit+'.');
      if(pair&&teams.some(t=>!t.name||!t.partner))throw Error('Completa las dos personas de cada pareja. Para una persona sin compañero usa Suplente.');
      if(pair&&teams.some(t=>!Number.isInteger(t.goal)||t.goal<1||t.goal>999))throw Error('Indica una meta de 1 a 999 carambolas para cada pareja.');
      const groupCount=next.groupCount??suggested(teams.length,next.size);
      const setup={...next,title:next.title.trim(),teams,groupCount,reserve};
      validate(setup);
      const names=teams.flatMap(t=>pair?[t.name,t.partner]:[t.name]);
      unique([...names,...(reserve?[reserve]:[])]);
      set(setup);write('');choose('');move(3);
    }catch(e){warn((e as Error).message);}
  }
  async function draw(random:boolean,publish=false){
    if(publish&&!confirm('¿Publicar este campeonato en '+categories[category]+'?'+(empty?'':' El actual pasará al historial.')))return;
    wait(true);warn('');
    try{
      const assignment=random||!s.assignment?balanced(s.teams.length,s.groupCount!,random):s.assignment;
      const setup={...s,assignment,overrides:publish?s.overrides:undefined};
      if(!publish){
        set(setup);
        automatic(random||!s.assignment);
      }
      const draftRevision=publish?await store.flush():undefined;
      const games=await send({action:'new',setup,draftRevision},!publish);
      if(publish){close();up();return;}
      show(games);move(4);
    }catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  const shown:readonly Level[]=pair?pairLevels:[category==='segunda'?'Segunda':'Primera'];
  const goals:Partial<Record<Level,number[]>>={};
  const goalDefaults:Partial<Record<Level,number>>={};
  for(const level of shown){goals[level]=[];goalDefaults[level]=defaultGoal(s,level);}
  for(const t of s.teams)(goals[levelFor(s,t)]??=[]).push(t.goal);
  const metas=<Metas goals={goals} defaults={goalDefaults} busy={busy}
    apply={(level,goal)=>{
      const next=setDraftGoal(s,level,goal);
      if(step===4)show(build(next));
      set(next);warn('');
    }}/>;
  const fields:[keyof Pick<Setup,'seconds'|'limit'>,string][]=[['limit','Límite de entradas'],['seconds','Segundos por entrada']];
  return <div className="org-card org-wizard">
    <div className="mg-top"><small>{categories[category]} · Nuevo campeonato · {step} de 4</small>
      <div className="mg-actions">
        {saved&&!store.conflict&&<button disabled={busy} className="mg-delete" onClick={discard}>Descartar borrador</button>}
        <button disabled={busy} onClick={()=>{store.sync();if(empty)history();else close();}}>{empty?'Ver guardados':'Volver al torneo'}</button>
      </div></div>
    {saved&&<div className="mg-top"><span role="status">{saved}</span>
      {store.conflict?<div className="mg-actions"><button disabled={busy} onClick={()=>resolve(false)}>Abrir versión de Supabase</button><button disabled={busy} onClick={()=>resolve(true)}>Conservar mis cambios</button></div>:store.hasPending()&&<button disabled={busy} onClick={store.sync}>Guardar ahora</button>}</div>}
    {step===1&&<><h2>Configura el torneo</h2>
      <label>Nombre del campeonato<input maxLength={90} value={s.title} placeholder="Ej. Copa de verano" onChange={e=>change({title:e.target.value})}/></label>
      <Days value={s} change={change}/>
      {pair?metas:<details><summary>Meta por categoría</summary>{metas}</details>}
      <div className="org-grid">
        {fields.map(([k,label])=><label key={k}>{label}<input type="number" min="1" value={s[k]||''} onChange={e=>change({[k]:+e.target.value})}/></label>)}
        <label>{pair?'Parejas':'Jugadores'} por grupo (aprox.)<input type="number" min="2" value={s.size||''} onChange={e=>change({size:+e.target.value})}/></label>
      </div>
      <p>Con la lista completa podrás elegir cuántos grupos formar y repartir los inscritos de forma automática o manual. Se programa una mesa por grupo.</p>
      <div className="mg-actions"><button className="mg-main" disabled={!s.title.trim()||!s.start||!s.time||!Number.isSafeInteger(s.size)||s.size<2} onClick={()=>{try{scheduleDays(s);move(2);}catch(e){warn((e as Error).message);}}}>Inscribir {unit} →</button></div></>}
    {step===2&&<><div className="mg-top"><h2>{!s.teams.length&&pending.length?pending.length+' en la lista':s.teams.length+' '+unit}{pair&&reserveName?' · 1 suplente':''}</h2><button onClick={load}>Cargar lista anterior</button></div>
      {metas}
      <details open={!s.teams.length||!!list}><summary>Añadir varios de una vez</summary>
        <textarea rows={4} aria-label="Lista de nombres" placeholder={pair?'Un nombre por línea o dos nombres separados por /':'Un jugador por línea'} value={list} onChange={e=>{write(e.target.value);choose('');warn('');}}/>
        {odd&&(reserveName?<p>{returning?'Se incluirá a '+reserveName+' en esta tanda para completar las parejas.':reserveName+' se mantendrá como suplente.'}</p>:<label>{pending.length} personas · Elige un suplente
          <select ref={reserveField} aria-label="Elegir suplente" value={pick} onChange={e=>{choose(e.target.value);warn('');}}><option value="">Selecciona un nombre</option>
            {pending.map((v,i)=><option value={i+1} key={i}>{v}</option>)}</select></label>)}
        <div className="mg-actions"><button onClick={()=>paste(false)}>{pair?'Formar en orden':'Añadir lista'}</button>
        {pair&&<button onClick={()=>paste(true)}>Sortear parejas</button>}</div>
      </details>
      {pair&&<div className="org-box">
        <div className="org-grid"><label>Suplente (opcional)<input placeholder="Nombre sin compañero" value={s.reserve||''} onChange={e=>change({reserve:e.target.value})}/></label>
          {!!s.reserve?.trim()&&<label>Categoría del suplente<select value={s.reserveCategory??'Primera'} onChange={e=>change({reserveCategory:e.target.value})}><option>Primera</option><option>Segunda</option></select></label>}
          {!!s.reserve?.trim()&&people.length>0&&<label>Cambiar suplente por<select value="" onChange={e=>swapReserve(+e.target.value-1)}><option value="">Selecciona un integrante</option>
          {people.map((p,i)=>p&&<option key={i} value={i+1}>{p}</option>)}</select></label>}</div>
        <span>El suplente queda en la lista de inscritos, sin partidos ni puntos.</span>
      </div>}
      <div className="org-roster">{s.teams.map((t,i)=><div className={pair?'org-entry org-pair':'org-entry'} key={i}>
        <b>{i+1}</b>
        <label>{pair?'Integrante A':'Jugador'}<input value={t.name} onChange={e=>edit(i,{name:e.target.value})}/></label>
        {pair?<>
          <label>Categoría A<select value={t.category} onChange={e=>edit(i,updatePair(s,t,{category:e.target.value}))}><option>Primera</option><option>Segunda</option></select></label>
          <label>Integrante B<input value={t.partner} onChange={e=>edit(i,{partner:e.target.value})}/></label>
          <label>Categoría B<select value={t.partnerCategory??'Primera'} onChange={e=>edit(i,updatePair(s,t,{partnerCategory:e.target.value}))}><option>Primera</option><option>Segunda</option></select></label>
        </>:
        <label>Categoría<select value={t.category} onChange={e=>edit(i,{category:e.target.value,goal:defaultGoal(s,levelFor(s,{category:e.target.value}))})}><option>Primera</option><option>Segunda</option></select></label>}
        <label>{pair?'Meta de la pareja':'Meta'}<input type="number" min="1" max="999" value={t.goal||''} onChange={e=>edit(i,{goal:+e.target.value})}/></label>
        <label>Ciudad<input value={t.city} onChange={e=>edit(i,{city:e.target.value})}/></label>
        <button aria-label={'Quitar inscripción '+(i+1)} onClick={()=>change({teams:s.teams.filter((_,j)=>i!==j)})}>×</button>
      </div>)}</div>
      <div className="mg-top"><button onClick={()=>{change({teams:[...s.teams,entry()]});requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.org-roster .org-entry:last-child input')?.focus());}}>+ Añadir {pair?'pareja':'jugador'}</button>
        {pair&&s.teams.length>1&&<button onClick={remix}>Mezclar integrantes</button>}</div>
      {pending.length>0&&<p role="status">{pair
        ?(odd&&!reserveName&&!pick?'Elige un suplente. ':'')+'Al continuar se '+(newPairs===1?'formará 1 pareja':'formarán '+newPairs+' parejas')+' en el orden de la lista. Para mezclarlas, pulsa «Sortear parejas» antes de continuar.'
        :'Al continuar se añadirán los nombres de la lista.'}</p>}
      <div className="mg-actions"><button onClick={()=>move(1)}>Atrás</button>
      <button className="mg-main" onClick={prepare}>Conformar grupos →</button></div></>}
    {(step===3||step===4&&!dates)&&<details><summary>Meta por categoría</summary>{metas}</details>}
    {step===3&&<details><summary>Editar días de juego</summary><Days value={s} change={change}/></details>}
    {step===3&&pair&&<details><summary>Revisar parejas y metas · {s.teams.length}</summary>
      <div className="org-roster"><PairList teams={s.teams}/></div>
      <button onClick={()=>move(2)}>Editar parejas y categorías</button>
    </details>}
    {step===3&&<Grupos setup={s} busy={busy} change={change} back={()=>move(2)} preview={draw}/>}
    {step===4&&dates&&<Dias initial={s} games={preview.map(m=>{
      const override=s.overrides?.[m.stage+m.index];
      return override?{...m,time:override.time,date:override.date.split('-').reverse().join('/')}:m;
    })} close={()=>editDates(false)}
      preview={async hours=>build({...s,...hours})}
      apply={async(hours,games)=>{set({...s,...hours,overrides:undefined});show(games);warn('');}}/>}
    {step===4&&!dates&&<>
      {pair?<PairHeading setup={s} matchCount={preview.length}/>:<><h2>{s.title} · Vista previa</h2>
      <p>{s.teams.length} {unit} · {s.groupCount} grupos · {preview.length} partidos en total. El campeonato actual sigue publicado hasta que confirmes.</p></>}
      {s.reserve&&<b>Suplente · {s.reserve}</b>}
      {pair?<PairGroups teams={s.teams} buckets={bucketsFor(s)}/>: <div className="org-buckets">{bucketsFor(s).map((g,i)=><div key={i} style={stageStyle(i+1)} className="org-box phase phase-card"><small>Grupo {i+1} · {g.length} {unit}</small>{g.map(j=><div key={j}>{nameOf(s.teams[j])}</div>)}</div>)}</div>}
      <div className="mg-actions"><button disabled={busy} onClick={()=>{editDates(true);up();}}>Editar días de juego</button>
        <button disabled={busy} onClick={()=>move(2)}>Editar inscritos</button>
        <button disabled={busy} onClick={()=>move(3)}>Ajustar grupos</button>
        {auto&&<button disabled={busy} onClick={()=>draw(true)}>Repetir sorteo</button>}
      </div>
      {pair?<div className={pairStyles.scheduleTitle}>
        <h3>Calendario de partidos</h3>
        <span>Si ajustas la fecha o la hora, se usará el horario que elijas. Después de publicar podrás editarlo en Partidos.</span>
      </div>:<p>Ajusta las fechas y horas antes de publicar. También podrás cambiarlas desde Partidos. Los cambios manuales sustituyen el horario automático.</p>}
      <div className="org-preview">{preview.map(m=>{
        const key=m.stage+m.index,when=s.overrides?.[key]||{date:toISO(m.date),time:m.time};
        const update=(p:Partial<typeof when>)=>change({overrides:{...s.overrides,[key]:{...when,...p}}});
        return <div key={key} style={stageStyle(m.label)} className={`phase phase-card org-calendar ${pair?pairStyles.calendar:""}`}>
          {pair?<PairMatch match={m}/>: <div><strong>{m.label}</strong><div>{m.home||'Por definir'} vs. {m.away||'Por definir'}</div></div>}
          <label>Fecha<input type="date" value={when.date} onChange={e=>update({date:e.target.value})}/></label>
          <label>Hora<input type="time" value={when.time} onChange={e=>update({time:e.target.value})}/></label>
        </div>;
      })}</div>
      {pair&&!empty&&<p>El campeonato actual sigue publicado hasta que confirmes.</p>}
      <div className="mg-actions"><button disabled={busy} className="mg-main" onClick={()=>draw(false,true)}>Publicar campeonato</button></div></>}
    {busy&&<p role="status">Procesando…</p>}{error&&<p role="alert">{error}</p>}
  </div>;
}
