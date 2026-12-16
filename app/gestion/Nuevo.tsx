'use client';
import {useState} from 'react';
import type {Book} from '../lib/gestion-model';
import {type Setup,type Match,type Entry,type Category,categories,toISO,modeOf,nameOf,unique,validate} from '../lib/competencia';
import {balanced,bucketsFor,suggested} from '../lib/distribucion';
import {scheduleDays} from '../lib/horarios';
import Grupos from './Grupos';

export type Send=(edit:object,preview?:boolean)=>Promise<Match[]>;

function shuffle(values:string[]){
  const arr=values.slice();
  for(let i=arr.length-1;i>0;i--){
    const j=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*(i+1));
    [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
}
const up=()=>window.scrollTo({top:0,behavior:'smooth'});
export default function Nuevo({book,category,empty,send,close,history}:{book:Book;category:Category;empty:boolean;send:Send;close:()=>void;history:()=>void}){
  function entry(name='',partner=''):Entry{
    return {name,partner,goal:category==='segunda'?17:20,category:category==='segunda'?'Segunda':'Primera',players:'',city:'',color:''};
  }
  const [s,set]=useState<Setup>(()=>({mode:category==='parejas'?'Parejas':'Individual',title:'',end:new Date(Date.now()-18000000+13*86400000).toISOString().slice(0,10),until:'22:00',weekdays:[1,2,3,4,5,6,0],start:new Date(Date.now()-18000000).toISOString().slice(0,10),
    time:'17:00',size:4,legs:1,days:1,duration:60,seconds:40,limit:30,teams:[],reserve:''}));
  const [step,go]=useState(1);
  const [list,write]=useState(''),[pick,choose]=useState('');
  const [busy,wait]=useState(false);
  const [error,warn]=useState('');
  const [preview,show]=useState<Match[]>([]);
  const [auto,automatic]=useState(true);
  const pair=s.mode==='Parejas',unit=pair?'parejas':'jugadores';
  const people=s.teams.flatMap(t=>pair?[t.name,t.partner]:[t.name]);
  const pending=list.split(pair?/[\n/]/:/\n/).map(v=>v.trim()).filter(Boolean);
  const odd=pair&&pending.length%2===1;
  function move(i:number){go(i);warn('');up();}
  function change(p:Partial<Setup>){
    const reset=p.teams&&p.teams.length!==s.teams.length||p.size!==undefined&&p.size!==s.size;
    set({...s,...p,...(reset?{groupCount:undefined,assignment:undefined}:{})});warn('');
  }
  function edit(i:number,p:Partial<Entry>){change({teams:s.teams.map((t,j)=>i===j?{...t,...p}:t)});}
  function paste(random:boolean){
    let arr=pending.slice(),reserve=s.reserve;
    if(!arr.length)return warn('Escribe los nombres para añadirlos.');
    if(odd&&reserve?.trim()){arr.unshift(reserve.trim());reserve='';}
    else if(odd){
      if(!pick)return warn('Elige a la persona que quedará como suplente.');
      reserve=arr.splice(+pick-1,1)[0];
    }
    if(random)arr=shuffle(arr);
    const teams=s.teams.slice();
    for(let i=0;i<arr.length;i+=pair?2:1)teams.push(entry(arr[i],pair?arr[i+1]:''));
    change({teams,reserve});write('');choose('');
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
      teams.push({...t,goal:r?.[2]===t.category||pair&&previousPairs?Number(r?.[4])||t.goal:t.goal,city:r?.[3]||''});
    }
    write('');change({teams,reserve:pair?prior:'',assignment:undefined,groupCount:undefined});
  }
  function swapReserve(index:number){
    if(index<0)return;
    const teams=s.teams.slice(),i=Math.floor(index/2),key=index%2?'partner':'name';
    teams[i]={...teams[i],[key]:s.reserve||''};
    change({teams,reserve:people[index]});
  }
  function prepare(){
    try{
      if(pending.length)throw Error('Añade la lista pendiente o vacía el cuadro de nombres antes de continuar.');
      const teams=s.teams.map(t=>({...t,name:t.name.trim(),partner:t.partner.trim()})),reserve=s.reserve?.trim()||'';
      if(teams.length<2)throw Error('Se necesitan al menos dos '+unit+'.');
      if(pair&&teams.some(t=>!t.name||!t.partner))throw Error('Completa las dos personas de cada pareja. Para una persona sin compañero usa Suplente.');
      const groupCount=s.groupCount??suggested(teams.length,s.size);
      const setup={...s,title:s.title.trim(),teams,groupCount,reserve};
      validate(setup);
      unique([...people,...(reserve?[reserve]:[])]);
      set(setup);move(3);
    }catch(e){warn((e as Error).message);}
  }
  async function draw(random:boolean,publish=false){
    if(publish&&!confirm('¿Publicar este campeonato en '+categories[category]+'?'+(empty?'':' El actual pasará al historial.')))return;
    wait(true);warn('');
    try{
      const assignment=random||!s.assignment?balanced(s.teams.length,s.groupCount!,random):s.assignment;
      const setup={...s,assignment,overrides:publish?s.overrides:undefined};
      const games=await send({action:'new',setup},!publish);
      if(publish){close();up();return;}
      automatic(random||!s.assignment);
      set(setup);show(games);move(4);
    }catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  const fields:[keyof Pick<Setup,'duration'|'seconds'|'limit'>,string][]=[['duration','Minutos por partido'],['limit','Límite de entradas'],['seconds','Segundos por entrada']];
  return <div className="org-card org-wizard">
    <div className="mg-top"><small>{categories[category]} · Nuevo campeonato · {step} de 4</small>
      <button disabled={busy} onClick={()=>{if((!s.title&&!s.teams.length&&!list&&!s.reserve)||confirm('¿Salir y descartar este borrador?')){if(empty)history();else close();}}}>{empty?'Ver guardados':'Cancelar'}</button></div>
    {step===1&&<><h2>Configura el torneo</h2>
      <label>Nombre del campeonato<input maxLength={90} value={s.title} placeholder="Ej. Copa de verano" onChange={e=>change({title:e.target.value})}/></label>
      <div className="org-grid">
        <label>Desde<input type="date" value={s.start} onChange={e=>change({start:e.target.value,end:(s.end||'')<e.target.value?e.target.value:s.end})}/></label>
        <label>Hasta<input type="date" min={s.start} value={s.end} onChange={e=>change({end:e.target.value})}/></label>
        <label>Hora de inicio<input type="time" value={s.time} onChange={e=>change({time:e.target.value})}/></label>
        <label>Hora de cierre<input type="time" value={s.until} onChange={e=>change({until:e.target.value})}/></label>
        {fields.map(([k,label])=><label key={k}>{label}<input type="number" min="1" value={s[k]||''} onChange={e=>change({[k]:+e.target.value})}/></label>)}
        <label>{pair?'Parejas':'Jugadores'} por grupo (aprox.)<input type="number" min="2" value={s.size||''} onChange={e=>change({size:+e.target.value})}/></label>
      </div>
      <fieldset><legend>Días de juego</legend><div className="org-week">
        {['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map((label,i)=>{
          const d=(i+1)%7,days=s.weekdays||[],on=days.includes(d);
          return <button key={d} aria-pressed={on} onClick={()=>change({weekdays:on?days.filter(v=>v!==d):[...days,d]})}>{label}</button>;
        })}</div></fieldset>
      <p>Con la lista completa podrás elegir cuántos grupos formar y repartir los inscritos de forma automática o manual. Se programa una mesa por grupo.</p>
      <div className="mg-actions"><button className="mg-main" disabled={!s.title.trim()||!s.start||!s.time||!Number.isSafeInteger(s.size)||s.size<2} onClick={()=>{try{scheduleDays(s);move(2);}catch(e){warn((e as Error).message);}}}>Inscribir {unit} →</button></div></>}
    {step===2&&<><div className="mg-top"><h2>{s.teams.length} {unit} {pair&&s.reserve?.trim()?' · 1 suplente':''}</h2><button onClick={load}>Cargar lista anterior</button></div>
      <details open={!s.teams.length||!!list}><summary>Añadir varios de una vez</summary>
        <textarea rows={4} aria-label="Lista de nombres" placeholder={pair?'Un nombre por línea o dos nombres separados por /':'Un jugador por línea'} value={list} onChange={e=>{write(e.target.value);choose('');warn('');}}/>
        {odd&&(s.reserve?.trim()?<p>Se incluirá a {s.reserve} en esta tanda para completar las parejas.</p>:<label>{pending.length} personas · Elige un suplente
          <select aria-label="Elegir suplente" value={pick} onChange={e=>{choose(e.target.value);warn('');}}><option value="">Selecciona un nombre</option>
            {pending.map((v,i)=><option value={i+1} key={i}>{v}</option>)}</select></label>)}
        <div className="mg-actions"><button onClick={()=>paste(false)}>{pair?'Formar en orden':'Añadir lista'}</button>
        {pair&&<button onClick={()=>paste(true)}>Sortear parejas</button>}</div>
      </details>
      {pair&&<div className="org-box">
        <div className="org-grid"><label>Suplente (opcional)<input placeholder="Nombre sin compañero" value={s.reserve||''} onChange={e=>change({reserve:e.target.value})}/></label>
          {!!s.reserve?.trim()&&people.length>0&&<label>Cambiar suplente por<select value="" onChange={e=>swapReserve(+e.target.value-1)}><option value="">Selecciona un integrante</option>
          {people.map((p,i)=>p&&<option key={i} value={i+1}>{p}</option>)}</select></label>}</div>
        <span>El suplente queda en la lista de inscritos, sin partidos ni puntos.</span>
      </div>}
      <div className="org-roster">{s.teams.map((t,i)=><div className="org-entry" key={i}>
        <b>{i+1}</b>
        <label>{pair?'Integrante A':'Jugador'}<input value={t.name} onChange={e=>edit(i,{name:e.target.value})}/></label>
        {pair?<label>Integrante B<input value={t.partner} onChange={e=>edit(i,{partner:e.target.value})}/></label>:
        <label>Categoría<select value={t.category} onChange={e=>edit(i,{category:e.target.value,goal:e.target.value==='Primera'?20:17})}><option>Primera</option><option>Segunda</option></select></label>}
        <label>Meta<input type="number" min="1" value={t.goal||''} onChange={e=>edit(i,{goal:+e.target.value})}/></label>
        <label>Ciudad<input value={t.city} onChange={e=>edit(i,{city:e.target.value})}/></label>
        <button aria-label={'Quitar inscripción '+(i+1)} onClick={()=>change({teams:s.teams.filter((_,j)=>i!==j)})}>×</button>
      </div>)}</div>
      <div className="mg-top"><button onClick={()=>{change({teams:[...s.teams,entry()]});requestAnimationFrame(()=>document.querySelector<HTMLInputElement>('.org-roster .org-entry:last-child input')?.focus());}}>+ Añadir {pair?'pareja':'jugador'}</button>
        {pair&&s.teams.length>1&&<button onClick={()=>{const a=shuffle(people);change({teams:s.teams.map((t,i)=>({...t,name:a[i*2],partner:a[i*2+1]}))});}}>Mezclar integrantes</button>}</div>
      <div className="mg-actions"><button onClick={()=>move(1)}>Atrás</button>
      <button className="mg-main" onClick={prepare}>Conformar grupos →</button></div></>}
    {step===3&&<Grupos setup={s} busy={busy} change={change} back={()=>move(2)} preview={draw}/>}
    {step===4&&<><h2>{s.title} · Vista previa</h2>
      <p>{s.teams.length} {unit} · {s.groupCount} grupos · {preview.length} partidos en total. El campeonato actual sigue publicado hasta que confirmes.</p>
      {s.reserve&&<b>Suplente · {s.reserve}</b>}
      <div className="org-buckets">{bucketsFor(s).map((g,i)=><div key={i} className="org-box"><small>Grupo {i+1} · {g.length} {unit}</small>{g.map(j=><div key={j}>{nameOf(s.teams[j])}</div>)}</div>)}</div>
      <div className="mg-actions"><button disabled={busy} onClick={()=>move(2)}>Editar inscritos</button>
        <button disabled={busy} onClick={()=>move(3)}>Ajustar grupos</button>
        {auto&&<button disabled={busy} onClick={()=>draw(true)}>Repetir sorteo</button>}
      </div>
      <p>Ajusta las fechas y horas antes de publicar. También podrás cambiarlas desde Partidos. Los cambios manuales sustituyen el horario automático.</p>
      <div className="org-preview">{preview.map(m=>{
        const key=m.stage+m.index,when=s.overrides?.[key]||{date:toISO(m.date),time:m.time};
        const update=(p:Partial<typeof when>)=>change({overrides:{...s.overrides,[key]:{...when,...p}}});
        return <div key={key} className="org-calendar">
          <div><strong>{m.label}</strong><div>{m.home||'Por definir'} vs. {m.away||'Por definir'}</div></div>
          <label>Fecha<input type="date" value={when.date} onChange={e=>update({date:e.target.value})}/></label>
          <label>Hora<input type="time" value={when.time} onChange={e=>update({time:e.target.value})}/></label>
        </div>;
      })}</div>
      <div className="mg-actions"><button disabled={busy} className="mg-main" onClick={()=>draw(false,true)}>Publicar campeonato</button></div></>}
    {busy&&<p role="status">Procesando…</p>}{error&&<p role="alert">{error}</p>}
  </div>;
}
