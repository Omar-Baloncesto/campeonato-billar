'use client';

import {useState,useEffect,useRef} from 'react';
import {useRouter} from 'next/navigation';
import {sport,sections,column,type Edit} from '../lib/gestion-model';
import type {State} from '../lib/torneo-db';
import './gestion.css';
import {categories,type Category,type Archive,type DraftState} from '../lib/competencia';
import {lastCategory,remember,pendingDraft,settleDraft} from './borrador';
import Centro from './Centro';
import Relampago from '../relampago/Panel';
import Accesos from './Accesos';
import Guardados from './Guardados';

async function call(method='GET',body?:object,category?:Category) {
  if(method==='GET'){
    category??=lastCategory();
    if(category)await settleDraft(category);
  }
  const res=await fetch('/api/gestion'+(category?'?categoria='+category:''),{method,cache:'no-store',headers:{'Content-Type':'application/json','X-Gestion':'1'},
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
  const router=useRouter();
  const [flash,setFlash]=useState(false);
  function selectFlash(show:boolean){
    setFlash(show);
    window.history.replaceState(null,'',show?'/gestion?relampago=1':'/gestion');
  }
  const [history,showHistory]=useState(false);
  const [openPublished,setOpenPublished]=useState(false);
  const [advanced,advancedMode]=useState(false);

  const [state,setState]=useState<(State&{draft:DraftState;role:'super'|'organizador'})|null>(null);
  const [code,setCode]=useState('');
  const owner=state?.role==='super';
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
    Promise.resolve().then(()=>{if(active)setFlash(new URLSearchParams(location.search).has('relampago'));});
    call().then(data=>{if(active)setState(data);}).catch(()=>{});
    return ()=>{active=false;};
  },[]);
  useEffect(()=>{
    if(!state?.role)return;
    let active=true;
    async function verify(){
      try{
        const r=await fetch('/api/gestion?acceso=sesion',{cache:'no-store'});
        if(r.status===401||(r.ok&&(await r.json()).role!==state?.role)){
          if(active)location.reload();
        }
      }catch{/* El servidor vuelve a comprobar la sesión antes de cada operación. */}
    }
    const timer=setInterval(verify,30000);
    window.addEventListener('focus',verify);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('focus',verify);};
  },[state?.role]);
  async function run(action:()=>Promise<void>){
    setBusy(true);setError('');setInfo('');
    try{await action();}catch(e){setError(message(e));}finally{setBusy(false);}
  }
  const context={category:state?.category,expected:state?.active[state.category]||null};
  async function load(c:Category,archived=false,published=false){
    const next=await call('GET',undefined,c);
    if(flash)selectFlash(false);
    setState(next);showHistory(archived);setOpenPublished(published);advancedMode(false);setSearch('');setPage(0);
    if(!archived)remember(c);
    if(!archived&&next.id)document.cookie='categoria='+c+'; Path=/; SameSite=Lax; Max-Age=31536000';
    if(!archived)router.refresh();
  }
  function manage(action:'archive'|'restore'|'trash'|'trashPublished'|'undo',a?:Archive){
    if(!state)return;
    const category=a?.category||state.category;
    const title=a?.title||state.title;
    const message={
      archive:'¿Guardar «'+title+'» y preparar un nuevo campeonato en '+categories[category]+'?',
      restore:'¿Abrir «'+title+'» en '+categories[category]+'? Se guardará el torneo que esté activo en esta categoría.',
      trash:'¿Mover «'+title+'» de '+categories[category]+' a la papelera? Podrás recuperarlo cuando quieras.',
      trashPublished:'¿Retirar «'+title+'» de la vista pública de '+categories[category]+' y moverlo a la papelera? Podrás recuperarlo con todos sus resultados.',
      undo:'¿Devolver «'+title+'» al historial?'
    }[action];
    if(!confirm(message))return;
    run(async()=>{
      const keep=action==='trash'||action==='trashPublished'||action==='undo';
      await call('PATCH',{category,expected:state.active[category]||null,edit:{action,id:a?.id,revision:a?.revision},versions:{}});
      await load(keep?state.category:category,keep,action==='restore');
      if(action==='trashPublished')router.refresh();
      setInfo('«'+title+'» '+({archive:'guardado en el historial.',restore:'publicado.',trash:'en la papelera.',trashPublished:'retirado de la vista pública y enviado a la papelera.',undo:'recuperado.'})[action]);
      window.scrollTo(0,0);
    });
  }
  const selected=state?.sections.find(s=>s.name===section);
  const rows=selected?.rows||[];
  const meta=sections[section];
  const width=Math.max(meta.width,...rows.map(r=>r.length));
  const titles=Array.from({length:width},(_,i)=>meta.fields?.[i]||rows[meta.header-1]?.[i]||column(i));
  if(section==='RESULTADOS'){titles[16]='Series A';titles[17]='Series B';}
  if(section==='Eliminación Simple')titles[15]='W.O. · Ausente A, B o AB';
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
    const {affected}=await call('PATCH',{...context,edit,versions,preview:true}) as {affected:string[]};
    if(!affected.length){close();return;}
    const question=(edit.row?'Guardar cambios':'Vaciar esta fila')+' en '+affected.map(k=>sections[k]?.label||k).join(', ')+'?';
    if(!window.confirm('¿'+question))return;
    await call('PATCH',{...context,edit,versions});
    close();setInfo('Cambios guardados.');if(!edit.row&&page>0&&filtered.length===page*pageSize+1)setPage(page-1);
    setState(await call('GET',undefined,state!.category));
  }
  return <div className={'management '+sport}>
    <div className="mg-top">
      <div><small>{state?(owner?'Superadministrador':'Organizador'):'Administración'} · {sport}</small><h1>Gestión del campeonato</h1></div>
      {state&&<div className="mg-actions">
        {owner&&<Accesos disabled={busy}/>}
        {owner&&!flash&&<button disabled={busy||!state.id||history} onClick={()=>{advancedMode(!advanced);setInfo('');setError('');}}>{advanced?'Volver al campeonato':'Opciones avanzadas'}</button>}
        {!flash&&<button onClick={()=>run(async()=>{setState(await call('GET',undefined,state.category));setInfo('Datos actualizados.');})} disabled={busy}>Actualizar</button>}
        <button disabled={busy} onClick={()=>run(async()=>{await call('DELETE');setState(null);showHistory(false);setOpenPublished(false);advancedMode(false);setSearch('');setPage(0);})}>Cerrar sesión</button>
      </div>}
    </div>
    {state&&<nav aria-label="Categorías y torneos" className="mg-categories">
      {(Object.keys(categories) as Category[]).map(c=><button key={c} disabled={busy} aria-pressed={!flash&&!history&&c===state.category}
        onClick={()=>run(()=>load(c))}>{categories[c]}<span>{state.draft.filled.includes(c)||pendingDraft(c)?(state.active[c]?'Publicado y borrador':'Borrador'):state.active[c]?'Publicado':'+ Crear'}</span></button>)}
      <button disabled={busy} aria-pressed={flash} onClick={()=>{selectFlash(true);showHistory(false);advancedMode(false);setInfo('');setError('');}}>Torneo Relámpago<span>Parejas · Todos contra todos</span></button>
      <button aria-pressed={history} disabled={busy} onClick={()=>run(()=>load(state.category,true))}>{owner?'Torneos guardados':'Torneos publicados'}<span>{state.published.length+state.archives.filter(a=>!a.trash).length} en total{owner?' · Papelera':''}</span></button>
    </nav>}
    {error&&!draft&&<p role="alert">{error}</p>}
    {info&&<p role="status">{info}</p>}
    {!state?<form className="mg-login" onSubmit={e=>{
      e.preventDefault();const password=new FormData(e.currentTarget).get('password');
      setCode('');
      run(async()=>{
        const result=await call('POST',{password});
        if(result.pending){setCode(result.pending);return;}
        setState(await call());
      });
    }}>
      <h2>Acceso a la organización</h2>
      <p className="mg-hint">Si eres el organizador, usa siempre el mismo navegador y evita el modo privado. La primera vez necesitarás autorización.</p>
      <label>Clave de administración<input type="password" autoComplete="current-password" name="password" required/></label>
      {code&&<div role="status" className="mg-auth-code">
        <b>Código para tu superadministrador</b>
        <strong>{code}</strong>
        Comunícaselo directamente. Vence en 10 minutos. Cuando te confirme la autorización, pulsa «Entrar» otra vez en este navegador. Evita el modo privado.
      </div>}
      <button className="mg-main" disabled={busy}>{busy?'Consultando…':'Entrar'}</button>
    </form>:flash?<Relampago management/>:history?<Guardados owner={owner} published={state.published} archives={state.archives} busy={busy} manage={manage}
      open={category=>run(()=>load(category,false,true))}/>:!owner||!advanced?<Centro openPublished={openPublished} draft={state.draft} key={state.category+(state.id||'nuevo')} category={state.category} empty={!state.id}
      archive={()=>manage('archive')} history={()=>run(()=>load(state.category,true))}
      book={Object.fromEntries(state.sections.map(t=>[t.name,t.rows]))}

      send={async(edit,preview=false)=>{
        const versions=Object.fromEntries(state.sections.map(t=>[t.name,t.version]));
        setBusy(true);
        try{
          const response=await call('PATCH',{...context,edit,versions,preview});
          if(!preview)await load(state.category);
          return response.matches||[];
        }finally{setBusy(false);}
      }}/>:<div className="mg-layout">
      <aside>{Object.entries(sections).map(([key,tab])=><button key={key} aria-pressed={section===key}
        onClick={()=>{setPage(0);setSection(key);setSearch('');setInfo('');setError('');}}>{tab.label}</button>)}</aside>
      <section>
        <div className="mg-top"><h2>{meta.label}</h2>
          <button className="mg-main" onClick={()=>open(rows.length)}>+ Añadir registro</button>
        </div>
        {section==='RESULTADOS'&&<p className="mg-hint">Para registrar una ausencia, escribe A, B o AB en W.O. según quién faltó. Borra el campo para anular el W.O.</p>}
        {section==='Eliminación Simple'&&<p className="mg-hint">Para un W.O. vuelve al campeonato y selecciona quién faltó en Tipo de resultado. En esta tabla puedes indicar A, B o AB en la columna P dejando carambolas y entradas vacías.</p>}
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
