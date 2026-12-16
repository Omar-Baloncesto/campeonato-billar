'use client';
import {useState} from 'react';
import {levels,type Level} from '../lib/metas';

type Props={
  goals:Partial<Record<Level,number[]>>;
  defaults?:Partial<Record<Level,number>>;
  published?:boolean;
  busy:boolean;
  apply:(level:Level,goal:number)=>void|Promise<void>;
};

function Meta({level,values,base,published,busy,apply}:Pick<Props,'published'|'busy'|'apply'>&{level:Level;values:number[];base?:number}){
  const [value,set]=useState<string|null>(null);
  const [message,notify]=useState(''),[error,warn]=useState('');
  const [saving,wait]=useState(false);
  const count=values.length;
  const current=count?values.every(v=>v===values[0])?values[0]:null:base;
  const input=value??String(current||'');
  const goal=Number(input);
  const who=count+' '+(level==='Parejas'?(count===1?'pareja':'parejas'):(count===1?'jugador':'jugadores'));
  async function save(){
    const action=count?'¿Asignar '+goal+' carambolas a '+who+' de '+level+'?':'';
    if(count&&(published||current===null)&&!confirm(action+(published?' Los resultados ya registrados conservarán sus metas.':' Se reemplazarán las metas individuales.')))return;
    wait(true);warn('');notify('');
    try{
      await apply(level,goal);
      set(null);
      notify(level+' · '+goal+' carambolas'+(count?' para '+who:' para las nuevas inscripciones')+'.');
    }catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  return <div>
    <div className="goal-line">
      <div><strong>{level}</strong><div>{count?who:'Nuevas inscripciones'}{current===null?' · Metas diferentes':''}</div></div>
      <label>Carambolas<input aria-label={'Meta de '+level} type="number" min={1} max={999} step={1}
        placeholder="Varios" value={input} disabled={busy||saving}
        onChange={e=>{set(e.target.value);warn('');notify('');}}/></label>
      <button type="button" className="mg-main" disabled={busy||saving||!Number.isInteger(goal)||goal<1||goal>999}
        onClick={save}>{saving?'Aplicando…':count?'Aplicar a todos':'Fijar meta'}</button>
    </div>
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}

export default function Metas({goals,defaults,published,busy,apply}:Props){
  return <div className="org-box">
    <h3>Meta por categoría</h3>
    <p className="mg-hint">{published?'Cambia la meta de los inscritos y de sus partidas pendientes. Las partidas resueltas conservan la meta original.':'Se aplicará a los inscritos y a quienes añadas después. Puedes ajustar cada meta individualmente.'}</p>
    {levels.map(level=>goals[level]&&<Meta key={level} level={level} values={goals[level]} base={defaults?.[level]} published={published} busy={busy} apply={apply}/>)}
  </div>;
}
