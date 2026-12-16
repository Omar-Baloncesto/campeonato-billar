'use client';
import {useState} from 'react';
import type {Book} from '../lib/gestion-model';
import {levels,isPairLevel,members,pairLevel,pairDefault,type Level} from '../lib/metas';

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
  const custom=!published&&isPairLevel(level)&&base!==undefined&&values.some(v=>v!==base);
  const input=value??String((custom?base:current)||'');
  const goal=Number(input);
  const who=count+' '+(isPairLevel(level)?(count===1?'pareja':'parejas'):(count===1?'jugador':'jugadores'));
  async function save(){
    const action=count?'¿Asignar '+goal+' carambolas a '+who+' de '+level+'?':'';
    if(count&&(published||custom||current===null)&&!confirm(action+(published?' Los resultados ya registrados conservarán sus metas.':' Se reemplazarán las metas individuales.')))return;
    wait(true);warn('');notify('');
    try{
      await apply(level,goal);
      set(null);
      notify(level+' · '+goal+' carambolas'+(count?' para '+who:' para las nuevas inscripciones')+'.');
    }catch(e){warn((e as Error).message);}finally{wait(false);}
  }
  return <div>
    <div className="goal-line">
      <div><strong>{level==='Parejas'?'Todas las parejas':level}</strong><div>{count?who:'Nuevas inscripciones'}{custom?' · Con metas personalizadas':current===null?' · Metas diferentes':''}</div></div>
      <label>Carambolas<input aria-label={'Meta de '+level} type="number" min={1} max={999} step={1}
        placeholder="Varios" value={input} disabled={busy||saving}
        onChange={e=>{set(e.target.value);warn('');notify('');}}/></label>
      <button type="button" className="mg-main" disabled={busy||saving||!Number.isInteger(goal)||goal<1||goal>999}
        onClick={save}>{saving?'Aplicando…':count?'Aplicar a todos':'Fijar meta'}</button>
    </div>
    {value!==null&&isPairLevel(level)&&<p role="status">{count?'Pulsa Aplicar a todos para guardar el cambio.':'Pulsa Fijar meta para guardar el cambio.'}</p>}
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}

export default function Metas({goals,defaults,published,busy,apply}:Props){
  const pairs=levels.some(level=>isPairLevel(level)&&goals[level]);
  return <div className="org-box">
    <h3>{pairs?'Metas por tipo de pareja':'Meta por categoría'}</h3>
    {(!pairs||published)&&<p className="mg-hint">{published?'Cambia la meta de los inscritos y de sus partidas pendientes. Las partidas resueltas conservan la meta original.':'Se aplicará a los inscritos y a quienes añadas después. Puedes ajustar cada meta individualmente.'}</p>}
    {pairs&&!published&&<p>Pulsa «Fijar meta» en cada fila que cambies. Al inscribir, ambos integrantes comienzan en Primera. Elige su categoría y ajusta la meta de cada pareja si hace falta.</p>}
    {levels.map(level=>goals[level]&&<Meta key={level} level={level} values={goals[level]} base={defaults?.[level]} published={published} busy={busy} apply={apply}/>)}
  </div>;
}

export function PairEditor({book,busy,apply}:{book:Book;busy:boolean;apply:(data:object)=>Promise<void>}){
  const [name,select]=useState('');
  const [edit,set]=useState<{a:string;b:string;goal:number}|null>(null);
  const [message,notify]=useState(''),[error,warn]=useState('');
  const rows=book['Base de Datos'].slice(2).filter(r=>r[1]);
  const row=rows.find(r=>r[1]===name);
  const [a,b]=row?members(book,row):['',''];
  const value=edit??{a,b,goal:Number(row?.[4])};
  function change(categoryA:string,categoryB:string){
    set({a:categoryA,b:categoryB,goal:pairDefault(book,pairLevel(categoryA,categoryB))});
    notify('');warn('');
  }
  async function save(){
    if(!row||!confirm('¿Aplicar la meta de '+value.goal+' carambolas a '+name+'? Las partidas resueltas conservarán su meta.'))return;
    warn('');notify('');
    try{
      await apply({action:'pairGoal',name,categoryA:value.a,categoryB:value.b,goal:value.goal});
      set(null);notify('Meta actualizada para '+name+'.');
    }catch(e){warn((e as Error).message);}
  }
  const names=name.split(' / ');
  return <div className="org-box">
    <h3>Editar una pareja</h3>
    <label>Pareja<select disabled={busy} value={name} onChange={e=>{select(e.target.value);set(null);notify('');warn('');}}>
      <option value="">Elige una pareja</option>
      {rows.map(r=><option key={r[1]} value={r[1]}>{r[1]} · Meta {r[4]}</option>)}
    </select></label>
    {row&&<div className="org-grid">
      <label>{names[0]}<select disabled={busy} value={value.a} onChange={e=>change(e.target.value,value.b)}><option>Primera</option><option>Segunda</option></select></label>
      <label>{names[1]}<select disabled={busy} value={value.b} onChange={e=>change(value.a,e.target.value)}><option>Primera</option><option>Segunda</option></select></label>
      <label>Meta de la pareja<input type="number" min="1" max="999" value={value.goal||''} disabled={busy} onChange={e=>{set({...value,goal:+e.target.value});notify('');}}/></label>
      <button className="mg-main" type="button" disabled={busy||!Number.isInteger(value.goal)||value.goal<1||value.goal>999} onClick={save}>Guardar pareja</button>
    </div>}
    {message&&<p role="status">{message}</p>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}
