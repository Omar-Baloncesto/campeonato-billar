'use client';
import {stageStyle} from '../lib/stageColors';
import {PairGroups} from './Parejas';
import {useState} from 'react';
import {nameOf,norm,type Setup} from '../lib/competencia';
import {balanced,suggested} from '../lib/distribucion';

type Props={setup:Setup;busy:boolean;change:(data:Partial<Setup>)=>void;back:()=>void;preview:(random:boolean)=>void};

export default function Grupos({setup:s,busy,change,back,preview}:Props){
  const [search,filter]=useState('');
  const [raw,input]=useState(String(s.groupCount));
  const n=s.teams.length,limit=Math.floor(n/2),count=s.groupCount!,unit=s.mode==='Parejas'?'parejas':'jugadores';
  const manual=s.assignment!==undefined;
  const ids=s.assignment??balanced(n,count);
  const buckets=Array.from({length:count},()=>[] as number[]);
  ids.forEach((group,i)=>{if(group)buckets[group-1].push(i);});
  const options=[...buckets.map((_,j)=>j+1),0];
  const remaining=ids.filter(v=>!v).length;
  const missing=buckets.findIndex(g=>g.length<2);
  const games=buckets.reduce((total,g)=>total+g.length*(g.length-1)/2,0);
  const valid=+raw===count;
  function resize(value:string){
    input(value);
    const size=Number(value);
    if(!Number.isInteger(size)||size<1||size>limit)return;
    change({groupCount:size,assignment:s.assignment?.map(g=>g>size?0:g)});
  }
  function mode(next:boolean){
    if(next===manual)return;
    if(!next&&!confirm('¿Volver al reparto automático y sustituir la asignación manual?'))return;
    filter('');
    change({assignment:next?ids:undefined});
  }
  function distribute(random:boolean){
    filter('');
    change({assignment:balanced(n,count,random)});
  }
  return <>
    <div className="mg-top"><h2>Conformar grupos</h2><b>{n} {unit} · {games} partidos de grupo</b></div>
    <div className="org-group-controls">
      <label>Número de grupos<input value={raw} type="number" min={1} max={limit} disabled={busy} onChange={e=>resize(e.target.value)}/></label>
      <button disabled={busy} onClick={()=>resize(String(suggested(n,s.size)))}>Usar sugerencia · {suggested(n,s.size)}</button>
      <div className="mg-actions" role="group" aria-label="Reparto">
        <button disabled={busy} aria-pressed={!manual} onClick={()=>mode(false)}>Automático</button>
        <button disabled={busy} aria-pressed={manual} onClick={()=>mode(true)}>Manual</button>
      </div>
    </div>
    {!valid&&<p role="alert">Elige entre 1 y {limit} grupos para que todos tengan rival.</p>}
    {!manual?<p>El sorteo reparte los inscritos con una diferencia máxima de uno entre grupos. {s.mode==='Parejas'&&'Las parejas se mantienen juntas.'} También puedes usar el orden de inscripción.</p>:<>
      <p>Elige el grupo de cada {s.mode==='Parejas'?'pareja':'jugador'}. Puedes mantener tamaños distintos con al menos dos {unit} por grupo.</p>
      <div className="mg-top"><button disabled={busy} onClick={()=>distribute(true)}>Sortear y ajustar</button>
        <button disabled={busy} onClick={()=>distribute(false)}>Equilibrar en orden</button>
        <button disabled={busy} onClick={()=>{if(confirm('¿Dejar a todos sin grupo para asignarlos uno a uno?')){filter('');change({assignment:ids.map(()=>0)});}}}>Asignar desde cero</button>
      </div>
    </>}
    {manual&&s.mode==='Parejas'?<PairGroups teams={s.teams} buckets={buckets} manual/>: <div className="org-buckets" aria-live="polite">{buckets.map((g,i)=><div key={i} style={stageStyle(i+1)} className={'org-box phase phase-card'+(g.length<2?' missing':'')}>
      <div className="mg-top"><strong>Grupo {i+1}</strong><b>{g.length} {unit}</b></div>
      {manual?g.map(j=><div key={j}>{nameOf(s.teams[j])}</div>):<span>{g.length*(g.length-1)/2} partidos</span>}
      {g.length<2&&<span>Faltan {2-g.length}</span>}
    </div>)}</div>}
    {manual&&<>
      <div className="mg-top"><strong>{n-remaining} de {n} asignados</strong><span>{remaining} sin grupo</span></div>
      <input value={search} type="search" aria-label="Buscar inscrito" placeholder="Buscar por nombre" onChange={e=>filter(e.target.value)}/>
      <div className="org-assignments">{s.teams.map((team,i)=>{
        const name=nameOf(team);
        if(!norm(name).includes(norm(search)))return null;
        return <div className="org-assignment" key={i}>
          <strong>{i+1}. {name}</strong>
          <div className="org-group-options" role="radiogroup" aria-label={'Grupo de '+name}>
            {options.map(group=><label key={group} className="phase" style={stageStyle(group)}>
              <input type="radio" name={'grupo-'+i} value={group} checked={ids[i]===group}
                aria-label={group?'Grupo '+group:'Sin grupo'} disabled={busy} onChange={()=>{
                  const assignment=[...ids];assignment[i]=group;change({assignment});
                }}/>
              <span>{group||'Sin grupo'}</span>
            </label>)}
          </div>
        </div>;
      })}</div>
      {remaining>0?<p role="alert">Asigna los {remaining} inscritos que faltan.</p>:missing>=0&&<p role="alert">El grupo {missing+1} necesita al menos dos {unit}.</p>}
    </>}
    <div className="mg-actions"><button disabled={busy} onClick={back}>Editar inscritos</button>
      {!manual&&<button disabled={busy||!valid} onClick={()=>preview(false)}>Usar este orden</button>}
      <button className="mg-main" disabled={busy||!valid||remaining>0||missing>=0} onClick={()=>preview(!manual)}>{manual?'Ver calendario →':'Sortear grupos'}</button>
    </div>
  </>;
}
