'use client';
import {useEffect,useRef,useState} from 'react';
import type {Match} from '../lib/competencia';

type Props={game:Match;label:string;busy:boolean;error:string;close:()=>void;save:(result:object)=>void};
export default function Marcador({game:m,label,busy,error,close,save}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const [absent,change]=useState(m.absent||'');
  useEffect(()=>{dialog.current?.showModal();},[]);
  function result(data:FormData,clear=false){
    const value=(k:string)=>clear||absent?'':String(data.get(k)||'').trim();
    save({index:m.index,stage:m.stage,absent,clear,
      points:[0,1].map(i=>[value('c'+i),value('e'+i)]),
      runs:[value('s0'),value('s1')]});
  }
  return <dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)close();}} aria-label="Marcador">
    <form onSubmit={e=>{e.preventDefault();result(new FormData(e.currentTarget));}}>
      <div className="mg-top"><h2>{label}</h2><button type="button" disabled={busy} onClick={close}>Cerrar</button></div>
      <fieldset disabled={busy}>
        <p>Registra las carambolas y entradas al detenerse la tanda. Se compara el porcentaje de la meta de cada pareja.</p>
        <label>Tipo de resultado<select value={absent} onChange={e=>change(e.target.value)}>
          <option value="">Partida jugada</option><option value="A">W.O. · Faltó {m.home}</option>
          <option value="B">W.O. · Faltó {m.away}</option><option value="AB">Doble W.O.</option>
        </select></label>
        {!absent&&[m.home,m.away].map((name,i)=><section className="rl-team" key={i}>
          <div className="mg-top"><strong>{name}</strong><b>Meta {m.goals?.[i]}</b></div>
          <div className="org-grid">
            <label>Carambolas<input type="number" inputMode="numeric" required min="0" max={m.goals?.[i]} name={'c'+i} defaultValue={m.points[i][0]}/></label>
            <label>Entradas<input type="number" inputMode="numeric" required min="1" max="999" name={'e'+i} defaultValue={m.points[i][1]}/></label>
            {m.stage==='Grupos'&&<label>Series (opcional)<input name={'s'+i} placeholder="Ej. 3, 2" defaultValue={m.runs?.[i]}/></label>}
          </div>
        </section>)}
        {absent&&<p>{absent==='AB'?'Ambas parejas pierden la partida.':'Gana la pareja presente.'} El W.O. no suma carambolas ni entradas.</p>}
        {error&&<div role="alert">{error}</div>}
        <div className="mg-actions">
          {m.done&&<button type="button" onClick={()=>{if(confirm('¿Anular este marcador?'))result(new FormData(),true);}}>Anular marcador</button>}
          <button className="mg-main">{busy?'Guardando…':'Guardar marcador'}</button>
        </div>
      </fieldset>
    </form>
  </dialog>;
}
