'use client';

import {useState,useEffect,useRef} from 'react';
import {sport,sections,column,type Edit} from '../lib/gestion-model';
import type {State} from '../lib/torneo-db';
import './gestion.css';
import Centro from './Centro';

async function call(method='GET',body?:object) {
  const res=await fetch('/api/gestion',{method,cache:'no-store',headers:{'Content-Type':'application/json','X-Gestion':'1'},
    body:body?JSON.stringify(body):undefined});
  const data=await res.json().catch(()=>{throw Error('No se recibió el calendario completo. Prueba con más grupos o comprueba la conexión.');});
  if(!res.ok)throw Error(data.error||'No se pudo consultar la aplicación.');
  return data;
}
const message=(e:unknown)=>e instanceof Error?e.message:'No se pudo completar la operación.';
const normal=(v:string)=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const pageSize=25;
function calculated(section:string,index:number,row:string[]){
  if(index<sections[section].header)return [];
  switch(section){
    case 'RESULTADOS':return [5,9,10,14,15];
    case 'Eliminación Simple':return +row[0]>0?[5,9,10,11,12]:[];
    case 'FIXTURE':return [9];
    case 'EstadisticasJugadores':
    case 'AsistenciasJugadores':
      if(!row[0]||row[0].startsWith('Equipo:')||row[0]==='Jugador')return [];
      return section==='EstadisticasJugadores'?[11,22,33,34]:[11,12,13,14];
    default:return [];
  }
}
export default function Gestion(){
  const [advanced,advancedMode]=useState(false);

  const [state,setState]=useState<State|null>(null);
  const [section,setSection]=useState(Object.keys(sections)[0]);
  const [draft,setDraft]=useState<Edit|null>(null);
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(0);
  const [error,setError]=useState('');
  const [info,setInfo]=useState('');
  const [busy,setBusy]=useState(false);
  const modal=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    let active=true;
    call().then(data=>{if(active)setState(data);}).catch(()=>{});
    return ()=>{active=false;};
  },[]);
  async function run(action:()=>Promise<void>){
    setBusy(true);setError('');setInfo('');
    try{await action();}catch(e){setError(message(e));}finally{setBusy(false);}
  }
  const selected=state?.sections.find(s=>s.name===section);
  const rows=selected?.rows||[];
  const meta=sections[section];
  const width=Math.max(meta.width,...rows.map(r=>r.length));
  const titles=Array.from({length:width},(_,i)=>meta.fields?.[i]||rows[meta.header-1]?.[i]||column(i));
  if(section==='Eliminación Simple')titles[15]='W.O. · Ausente A o B';
  const automatic=draft?.row?calculated(section,draft.index,draft.row):[];
  const filtered=rows.map((r,i)=>({r,i})).filter(({r,i})=>i!==meta.header-1&&r.some(Boolean)&&normal(r.join(' ')).includes(normal(search)));
  function open(index:number){
    const row=rows[index]||[];
    setError('');setInfo('');
    setDraft({section,index,row:Array.from({length:width},(_,j)=>row[j]||'')});
    modal.current?.showModal();
  }
  function close(){
    modal.current?.close();setDraft(null);setError('');
  }
  async function save(edit:Edit){
    if(edit.row && rows[edit.index] && edit.row.every((x,i)=>x===(rows[edit.index][i]||''))){
      close();setInfo('No hay cambios para guardar.');return;
    }
    const versions=Object.fromEntries(state!.sections.map(s=>[s.name,s.version]));
    const {affected}=await call('PATCH',{edit,versions,preview:true}) as {affected:string[]};
    if(!affected.length){close();return;}
    const question=(edit.row?'Guardar cambios':'Vaciar esta fila')+' en '+affected.map(k=>sections[k]?.label||k).join(', ')+'?';
    if(!window.confirm('¿'+question))return;
    await call('PATCH',{edit,versions});
    close();setInfo('Cambios guardados.');if(!edit.row&&page>0&&filtered.length===page*pageSize+1)setPage(page-1);
    setState(await call());
  }
  return <div className={'management '+sport}>
    <div className="mg-top">
      <div><small>Administración · {sport}</small><h1>Gestión del campeonato</h1></div>
      {state&&<div className="mg-actions">
        <button disabled={busy} onClick={()=>{advancedMode(!advanced);setInfo('');setError('');}}>{advanced?'Volver al campeonato':'Opciones avanzadas'}</button>
        <button onClick={()=>run(async()=>{setState(await call());setInfo('Datos actualizados.');})} disabled={busy}>Actualizar</button>
        <button disabled={busy} onClick={()=>run(async()=>{await call('DELETE');setState(null);advancedMode(false);setSearch('');setPage(0);})}>Cerrar sesión</button>
      </div>}
    </div>
    {error&&!draft&&<p role="alert">{error}</p>}
    {info&&<p role="status">{info}</p>}
    {!state?<form className="mg-login" onSubmit={e=>{
      e.preventDefault();const password=new FormData(e.currentTarget).get('password');
      run(async()=>{await call('POST',{password});setState(await call());});
    }}>
      <h2>Acceso del organizador</h2>
      <label>Clave de administración<input type="password" autoComplete="current-password" name="password" required/></label>
      <button className="mg-main" disabled={busy}>{busy?'Consultando…':'Entrar'}</button>
    </form>:!advanced?<Centro archives={('archives' in state?state.archives:[]) as import('../lib/competencia').Archive[]}
      book={Object.fromEntries(state.sections.map(t=>[t.name,t.rows]))}

      send={async(edit,preview=false)=>{
        const versions=Object.fromEntries(state.sections.map(t=>[t.name,t.version]));
        const response=await call('PATCH',{edit,versions,preview});
        if(!preview)setState(await call());
        return response.matches||[];
      }}/>:<div className="mg-layout">
      <aside>{Object.entries(sections).map(([key,tab])=><button key={key} aria-pressed={section===key}
        onClick={()=>{setPage(0);setSection(key);setSearch('');setInfo('');setError('');}}>{tab.label}</button>)}</aside>
      <section>
        <div className="mg-top"><h2>{meta.label}</h2>
          <button className="mg-main" onClick={()=>open(rows.length)}>+ Añadir registro</button>
        </div>
        {section==='RESULTADOS'&&<p className="mg-hint">Para registrar una ausencia, escribe A, B o AB en W.O. según quién faltó. Borra el campo para anular el W.O.</p>}
        {section==='Eliminación Simple'&&<p className="mg-hint">Para un W.O. vuelve al campeonato y selecciona quién faltó en Tipo de resultado. En esta tabla puedes indicar A o B en la columna P dejando carambolas y entradas vacías.</p>}
        <input aria-label="Buscar" placeholder="Buscar en esta sección" type="search" value={search}
          onChange={e=>{setSearch(e.target.value);setPage(0);}}/>
        <div className="mg-table"><table>
          <thead><tr><th>Fila</th>{titles.map((t,j)=><th key={j}>{t}</th>)}</tr></thead>
          <tbody>{filtered.slice(page*pageSize,(page+1)*pageSize).map(({r,i})=><tr key={i}>
            <td><button onClick={()=>open(i)}>Editar {i+1}</button></td>
            {titles.map((_,j)=><td key={j}>{r[j]||'—'}</td>)}
          </tr>)}</tbody>
        </table></div>
        <div className="mg-top">
          <span>{filtered.length} filas · Página {page+1} de {Math.max(1,Math.ceil(filtered.length/pageSize))}</span>
          <div className="mg-actions">
            <button disabled={!page} onClick={()=>setPage(page-1)}>Anterior</button>
            <button disabled={(page+1)*pageSize>=filtered.length} onClick={()=>setPage(page+1)}>Siguiente</button>
          </div>
        </div>
      </section>
    </div>}
    <dialog ref={modal} onCancel={e=>{e.preventDefault();if(!busy)close();}}>
      {draft?.row&&<form onSubmit={e=>{e.preventDefault();run(()=>save(draft));}}>
        <div className="mg-top"><h2>{meta.label}</h2><span>Fila {draft.index+1}</span></div>
        {automatic.length>0&&<p className="mg-hint">Los campos grises se calculan al guardar.</p>}
        {section==='RESULTADOS'&&draft.row[3]&&draft.row[7]&&!draft.row[11]&&(!draft.row[4]||!draft.row[8])&&<p role="alert">Faltan entradas. Se conserva el marcador y queda pendiente el promedio individual hasta completarlas.</p>}
        <div className="mg-fields">{titles.map((title,i)=><label key={i}>
          {column(i)===title?'Columna '+title:column(i)+' · '+title}
          <input readOnly={automatic.includes(i)||(draft.index<rows.length&&['RESULTADOS','Eliminación Simple'].includes(section)&&[0,1,2,6].includes(i))} placeholder={section==='RESULTADOS'&&i===11?'Ausente A, B o AB':''} disabled={busy} value={draft.row?.[i]||''} maxLength={3000} onChange={e=>{
            const row=[...draft.row!];row[i]=e.target.value;setDraft({...draft,row});
          }}/>
        </label>)}</div>
        {error&&<p role="alert">{error}</p>}
        <div className="mg-actions">
          {draft.index<rows.length&&<button className="mg-delete" type="button" disabled={busy}
            onClick={()=>run(()=>save({...draft,row:null}))}>Vaciar fila</button>}
          <button type="button" disabled={busy} onClick={close}>Cancelar</button>
          <button className="mg-main" disabled={busy}>{busy?'Validando…':'Guardar'}</button>
        </div>
      </form>}
    </dialog>
  </div>
}
