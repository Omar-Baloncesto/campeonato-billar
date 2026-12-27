'use client';
import {useEffect,useRef,useState} from 'react';
import type {Match} from '../lib/competencia';

import type {Book} from '../lib/gestion-model';
import {excluded} from '../lib/wo';

type Props={book:Book;quick?:boolean;game:Match;label:string;busy:boolean;error:string;close:()=>void;save:(result:object)=>void};
export default function Marcador({book,quick,game:m,label,busy,error,close,save}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const [absent,change]=useState(m.absent||'');
  const [wo,mode]=useState(quick||!!m.absent);
  const group=m.stage==='Grupos';
  const previous=m.absent?(m.absent==='AB'?'Doble W.O.':'W.O. por ausencia de '+(m.absent==='A'?m.home:m.away)):m.scores.join(' – ');
  const out=excluded(book);
  const repeated=group&&absent?[...excluded(book,{index:m.index,absent})].filter(n=>!out.has(n)):[];
  const warning=repeated.length?'Segunda ausencia de '+repeated.join(' y ')+'. Se aplica W.O. general y se recalcula la clasificación. Se conservan las actas originales.':'';
  useEffect(()=>{dialog.current?.showModal();},[]);
  function result(data:FormData,clear=false){
    if(!clear){
      if(wo&&!absent)return;
      const replace=m.done&&absent!==(m.absent||'')?label+' · Se reemplazará el resultado guardado ('+previous+').':'';
      if((replace||warning)&&!confirm([replace,warning,'¿Confirmas el cambio?'].filter(Boolean).join('\n')))return;
    }
    const value=(k:string)=>clear||absent?'':String(data.get(k)||'').trim();
    save({index:m.index,stage:m.stage,absent,clear,
      points:[0,1].map(i=>[value('c'+i),value('e'+i)]),
      runs:[value('s0'),value('s1')]});
  }
  return <dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)close();}} aria-label="Marcador">
    <form onSubmit={e=>{e.preventDefault();result(new FormData(e.currentTarget));}}>
      <div className="mg-top"><h2>{label}</h2><button type="button" disabled={busy} onClick={close}>Cerrar</button></div>
      <fieldset disabled={busy}>
        {m.done&&<p>Resultado guardado · <strong>{previous}</strong></p>}
        <div className="rl-outcomes" role="group" aria-label="Tipo de resultado">
          <button type="button" aria-pressed={!wo} onClick={()=>{mode(false);change('');}}>Partida jugada</button>
          <button type="button" aria-pressed={wo} onClick={()=>mode(true)}>W.O.</button>
        </div>
        {wo&&<>
          <p>Selecciona la pareja que faltó.</p>
          <div className="rl-absent" role="group" aria-label="Ausencia">
            <button type="button" aria-pressed={absent==='A'} onClick={()=>change('A')}>Faltó {m.home}</button>
            <button type="button" aria-pressed={absent==='B'} onClick={()=>change('B')}>Faltó {m.away}</button>
            <button type="button" aria-pressed={absent==='AB'} onClick={()=>change('AB')}>Doble W.O.</button>
          </div>
          {absent&&<p role="status">{absent==='AB'?(group?'Ambas parejas reciben 0 puntos.':'Ninguna pareja avanza.'):
            (group?'Gana 2 puntos ':'Avanza ')+(absent==='A'?m.away:m.home)+'.'} Sin carambolas ni entradas.</p>}
          {warning&&<p role="alert">{warning}</p>}
        </>}
        <fieldset hidden={wo} disabled={wo}>
        <p>Registra las carambolas y entradas al detenerse la tanda. Se compara el porcentaje de la meta de cada pareja.</p>
        {[m.home,m.away].map((name,i)=><section className="rl-team" key={i}>
          <div className="mg-top"><strong>{name}</strong><b>Meta {m.goals?.[i]}</b></div>
          <div className="org-grid">
            <label>Carambolas<input type="number" inputMode="numeric" required min="0" max={m.goals?.[i]} name={'c'+i} defaultValue={m.points[i][0]}/></label>
            <label>Entradas<input type="number" inputMode="numeric" required min="1" max="999" name={'e'+i} defaultValue={m.points[i][1]}/></label>
            {m.stage==='Grupos'&&<label>Series (opcional)<input name={'s'+i} placeholder="Ej. 3, 2" defaultValue={m.runs?.[i]}/></label>}
          </div>
        </section>)}
        </fieldset>
        {error&&<div role="alert">{error}</div>}
        <div className="mg-actions">
          {m.done&&<button type="button" onClick={()=>{if(confirm('¿Anular este marcador?'))result(new FormData(),true);}}>Anular marcador</button>}
          <button className="mg-main" disabled={wo&&!absent}>{busy?'Guardando…':wo?'Guardar W.O.':'Guardar marcador'}</button>
        </div>
      </fieldset>
    </form>
  </dialog>;
}
