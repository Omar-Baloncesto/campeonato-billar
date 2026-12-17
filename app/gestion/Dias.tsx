'use client';
import {stageStyle} from '../lib/stageColors';
import {useState} from 'react';
import {type Hours,type Match,toISO} from '../lib/competencia';
import {scheduleDays} from '../lib/horarios';

type Fields={value:Hours;change:(next:Partial<Hours>)=>void};
export function Days({value:s,change}:Fields){
  const [day,set]=useState('');
  const days=s.weekdays||[],plus=s.include||[],minus=s.exclude||[];
  const range=(start:string,end:string)=>{
    const keep=(d:string)=>d>=start&&d<=end;
    change({start,end,include:plus.filter(keep),exclude:minus.filter(keep)});
  };
  const allowed=day&&day>=s.start&&day<=(s.end||'');
  const standard=allowed&&days.includes(new Date(day).getUTCDay());
  const open=allowed&&(standard||plus.includes(day))&&!minus.includes(day);
  function exception(d:string,add?:boolean){
    const include=plus.filter(v=>v!==d),exclude=minus.filter(v=>v!==d);
    if(add===true&&!standard)include.push(d);
    if(add===false&&standard)exclude.push(d);
    change({include:include.sort(),exclude:exclude.sort()});
  }
  return <>
    <div className="org-grid">
      <label>Desde<input type="date" value={s.start} onChange={e=>range(e.target.value,(s.end||'')<e.target.value?e.target.value:s.end||'')}/></label>
      <label>Hasta<input type="date" min={s.start} value={s.end} onChange={e=>range(s.start,e.target.value)}/></label>
      <label>Hora de inicio<input type="time" value={s.time} onChange={e=>change({time:e.target.value})}/></label>
      <label>Hora de cierre<input type="time" value={s.until} onChange={e=>change({until:e.target.value})}/></label>
      <label>Minutos por partido<input type="number" min="5" max="360" value={s.duration||''} onChange={e=>change({duration:+e.target.value})}/></label>
    </div>
    <fieldset><legend>Días de juego</legend><div className="org-week">
      {['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map((label,i)=>{
        const d=(i+1)%7,on=days.includes(d);
        return <button type="button" key={d} aria-pressed={on} onClick={()=>change({weekdays:on?days.filter(v=>v!==d):[...days,d]})}>{label}</button>;
      })}
    </div></fieldset>
    <details open={!!(plus.length||minus.length)||undefined}><summary>Agregar o quitar una fecha concreta</summary>
      <div className="org-week"><label>Fecha excepcional<input type="date" min={s.start} max={s.end} value={day} onChange={e=>set(e.target.value)}/></label>
        <button type="button" disabled={!allowed} onClick={()=>exception(day,!open)}>{open?'Quitar este día':'Agregar este día'}</button>
      </div>
      {[...plus,...minus].map(d=><div className="mg-top" key={d}><span>{plus.includes(d)?'Se juega':'Sin juego'} · {d.split('-').reverse().join('/')}</span>
        <button type="button" onClick={()=>exception(d)}>Deshacer</button></div>)}
    </details>
  </>;
}

type Props={initial:Hours;games:Match[];close:()=>void;preview:(h:Hours)=>Promise<Match[]>;apply:(h:Hours,games:Match[])=>Promise<void>};
export default function Dias({initial,games,close,preview,apply}:Props){
  const [hours,set]=useState(initial);
  const [next,show]=useState<Match[]|null>(null);
  const [busy,wait]=useState(false),[error,warn]=useState('');
  const prior=new Map(games.map(m=>[m.stage+m.index,m]));
  const changes=(next||[]).filter(m=>{
    const old=prior.get(m.stage+m.index);
    return !m.done&&(m.date!==old?.date||m.time!==old?.time);
  }).sort((a,b)=>(toISO(a.date)+a.time).localeCompare(toISO(b.date)+b.time));
  async function process(){
    wait(true);warn('');
    try{
      scheduleDays(hours);
      if(next){await apply(hours,next);close();}
      else show(await preview(hours));
    }catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  return <section className="org-card org-days">
    <div className="mg-top"><h2>Editar días de juego</h2><button disabled={busy} onClick={close}>Cancelar</button></div>
    <p>Se mantienen los grupos y los resultados. Se redistribuyen los partidos pendientes, incluidos los que programaste manualmente.</p>
    <fieldset disabled={busy}>
      <Days value={hours} change={p=>{set({...hours,...p});show(null);warn('');}}/>
    </fieldset>
    {next&&<><h3>{changes.length} cambios de horario</h3><div className="org-preview">
      {changes.map(m=>{
        const before=prior.get(m.stage+m.index);
        return <div key={m.stage+m.index} className="phase phase-card mg-top" style={stageStyle(m.label)}><div><b>{m.label}</b><div>{m.home||'Por definir'} · {m.away||'Por definir'}</div></div>
          <div><del>{before?.date} {before?.time}</del> → <strong>{m.date} {m.time}</strong></div></div>;
      })}
    </div></>}
    {error&&<p role="alert">{error}</p>}
    <div className="mg-actions"><button disabled={busy} className="mg-main" onClick={process}>{busy?'Procesando…':next?'Aplicar cambios':'Ver nuevo calendario'}</button></div>
  </section>;
}
