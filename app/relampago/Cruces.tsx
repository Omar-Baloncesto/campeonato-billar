'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Check,LockKeyhole,Undo2} from 'lucide-react';
import {completeDraw,drawOf,face,fixedGames,type Draw} from '../lib/cruces-relampago';
import {turn,type Edition} from '../lib/relampago';

type Props={data:Edition;round:number;busy:boolean;error:string;close:()=>void;save:(rows:Draw)=>void};
export default function Cruces({data,round,busy,error,close,save}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{dialog.current?.showModal();},[]);
  const {config,book}=data;
  const original=useMemo(()=>drawOf(book),[book]);
  const fixed=useMemo(()=>fixedGames(book),[book]);
  const [history,set]=useState<number[][]>([original[round-1]]);
  const [first,choose]=useState<number>();
  const row=history[history.length-1];
  const width=Math.floor(row.length/2);
  const number=(v:number)=>'G'+(config.pairs[v].group??v+1);
  const changed=row.some((v,i)=>v!==original[round-1][i]);
  const preview=useMemo(()=>{
    if(!changed)return {};
    try{return {rows:completeDraw(original,round-1,row,fixed)};}
    catch(e){return {warning:e instanceof Error?e.message:'Prueba otra combinación de rivales.'};}
  },[changed,original,round,row,fixed]);
  function touch(i:number){
    if(first===undefined){choose(i);return;}
    if(first!==i&&(first^1)!==i)set([...history,face(row,first,i)]);
    choose(undefined);
  }
  function side(i:number,locked=false){
    const pair=config.pairs[row[i]];
    return <button type="button" disabled={locked} aria-pressed={first===i} onClick={()=>touch(i)}>
      <b>{number(row[i])}</b>{pair.a.name} / {pair.b.name}
    </button>;
  }
  return <dialog className="rl-draw" aria-label="Editar cruces" ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <div className="mg-top"><h2>Jornada {round} · Cruces</h2><button disabled={busy} onClick={close}>Cancelar</button></div>
    <fieldset disabled={busy}>
      <p aria-live="polite">{first===undefined?'Toca dos parejas para enfrentarlas. Las otras dos se enfrentarán entre sí.':'Elige el rival de '+number(row[first])+' o vuelve a tocarla para cancelar.'}</p>
      {Array.from({length:width},(_,j)=>{
        const index=(round-1)*width+j+1;
        const {table,batch,batches}=turn(config,index);
        const locked=fixed.has(index);
        return <div key={index} className="rl-duel">
          <span>Mesa {table}{batches>1?' · Tanda '+batch:''} {locked&&<><LockKeyhole size={13}/> Con resultado</>}</span>
          <div>{side(j*2,locked)}<span>vs.</span>{side(j*2+1,locked)}</div>
        </div>;
      })}
      {row.length%2===1&&<div className="rl-duel"><span>Descansa</span>{side(row.length-1)}</div>}
      {preview.rows&&<section className="rl-review">
        <h3>Ajustes en las demás jornadas</h3>
        <p>Estos son los nuevos cruces para que todos jueguen una sola vez contra cada rival. Se conservan las partidas con resultado.</p>
        {preview.rows.map((line,r)=>{
          if(r===round-1)return null;
          const edits=[];
          for(let i=0;i<width*2;i+=2){
            if(line[i]===original[r][i]&&line[i+1]===original[r][i+1])continue;
            const slot=turn(config,r*width+i/2+1);
            edits.push('M'+slot.table+' · '+number(line[i])+' vs. '+number(line[i+1]));
          }
          return edits.length>0&&<div key={r}><b>Jornada {r+1}</b> {edits.join(' / ')}</div>;
        })}
      </section>}
      <div className="rl-save">
        {(preview.warning||error)&&<div role="alert">{preview.warning||error}</div>}
        <div className="mg-top">
          <button disabled={history.length<2&&first===undefined} onClick={()=>{if(first===undefined)set(history.slice(0,-1));choose(undefined);}}><Undo2 size={15}/>Deshacer</button>
          <button className="mg-main" disabled={!preview.rows||first!==undefined} onClick={()=>{if(preview.rows)save(preview.rows);}}><Check size={15}/>{busy?'Guardando…':'Guardar cruces'}</button>
        </div>
      </div>
    </fieldset>
  </dialog>;
}
