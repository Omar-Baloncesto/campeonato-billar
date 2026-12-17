'use client';
import {useEffect,useRef,useState} from 'react';
import {ShieldCheck,KeyRound,MonitorCheck} from 'lucide-react';
import styles from './Accesos.module.css';

type Status={enabled:boolean;approved:string|null;last:string|null;pending:string|null};
type Action='mostrar'|'aprobar'|'revocar'|'generar'|'principal';
const when=(date:string)=>new Date(date).toLocaleString('es-CO',{dateStyle:'short',timeStyle:'short',timeZone:'America/Bogota'});
const messages={
  aprobar:'Navegador autorizado. El organizador ya puede volver a pulsar «Entrar».',
  revocar:'Acceso retirado. La clave y la sesión del organizador quedaron anuladas.',
  generar:'Nueva clave lista. Pulsa «Ver clave del organizador» para consultarla.',
  principal:'Tu clave cambió. Las demás sesiones de superadministrador se cerraron.',
  mostrar:'Entrega únicamente esta clave al organizador por un canal privado.'
};
async function request(body?:object) {
  const res=await fetch('/api/gestion?acceso=panel',{method:body?'POST':'GET',
    headers:{'Content-Type':'application/json','X-Gestion':'1'},cache:'no-store',
    body:body?JSON.stringify(body):undefined});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||'No se pudo verificar tu sesión.');
  return data;
}

export default function Accesos({disabled}:{disabled:boolean}){
  const modal=useRef<HTMLDialogElement>(null);
  const form=useRef<HTMLFormElement>(null);
  const [state,set]=useState<Status|null>(null);
  const [busy,wait]=useState(false);
  const [error,warn]=useState('');
  const [info,say]=useState('');
  const [key,reveal]=useState('');
  const [change,changing]=useState(false);
  useEffect(()=>{
    if(!key)return;
    const t=setTimeout(()=>{reveal('');say('');},60000);
    return ()=>clearTimeout(t);
  },[key]);
  function clear(){
    form.current?.reset();reveal('');say('');warn('');changing(false);
  }
  async function load(){
    wait(true);warn('');
    try{set(await request());}catch{warn('No se pudo consultar el acceso. Actualiza o vuelve a entrar.');}
    finally{wait(false);}
  }
  async function handle(action:Action){
    if(!form.current||busy)return;
    const fields=new FormData(form.current);
    const password=fields.get('password');
    const code=fields.get('code'),next=fields.get('next');
    warn('');say('');reveal('');
    if(!password){warn('Confirma con tu clave de superadministrador.');return;}
    if(action==='principal'&&(!next||next!==fields.get('repeat'))){warn('Escribe la misma clave nueva dos veces.');return;}
    if(action==='revocar'&&!confirm('¿Retirar el acceso y cerrar la sesión del organizador? Los campeonatos se conservan.'))return;
    if(action==='generar'&&state?.enabled&&!confirm('¿Anular la clave anterior, la sesión y la autorización del navegador para generar otra clave?'))return;
    wait(true);
    try{
      const data=await request({action,password,code:action==='aprobar'?code:undefined,next:action==='principal'?next:undefined});
      if(!modal.current?.open)return;
      form.current.reset();changing(false);
      if(action==='mostrar')reveal(data.key);
      say(messages[action]);
      if(action!=='mostrar')await load();
    }catch(e){warn(e instanceof Error?e.message:'Revisa la conexión.');}
    finally{wait(false);}
  }
  return <>
    <button className={styles.trigger} disabled={disabled} onClick={()=>{clear();set(null);modal.current?.showModal();void load();}}>
      <ShieldCheck size={17} aria-hidden/> Accesos
    </button>
    <dialog ref={modal} aria-labelledby="access-title" className={styles.panel} onClose={clear} onCancel={e=>{if(busy)e.preventDefault();}}>
      <div className="mg-top">
        <div><small>Superadministrador</small><h2 id="access-title">Accesos de Billar</h2></div>
        <button type="button" disabled={busy} onClick={()=>modal.current?.close()}>Cerrar</button>
      </div>
      <form ref={form} onSubmit={e=>e.preventDefault()}>
        <div className={styles.summary}>
          <div className="mg-top"><b><MonitorCheck size={18} aria-hidden/> Organizador</b>
            <button type="button" disabled={busy} onClick={()=>void load()}>Actualizar estado</button></div>
          {state&&<strong>{!state.enabled?'Acceso retirado':state.approved?'Un navegador autorizado':state.pending?'Solicitud pendiente':'Clave lista · Sin navegador autorizado'}</strong>}
          {state?.approved&&<div>Autorizado el {when(state.approved)}. {state.last?'Último ingreso el '+when(state.last)+'.':''}</div>}
          <div>Puede organizar y publicar las tres categorías, programar partidos y corregir marcadores. Solo tú administras las claves y la papelera.</div>
        </div>
        <label>Tu clave de superadministrador<input name="password" type="password" autoComplete="current-password" maxLength={256} placeholder="Confirma con tu clave"/></label>
        {error&&<p role="alert">{error}</p>}
        {info&&<p role="status">{info}</p>}
        {key&&<div className={styles.secret}>
          <code>{key}</code><button type="button" onClick={async()=>{
            try{await navigator.clipboard.writeText(key);say('Clave copiada. Se ocultará al cerrar o al cumplirse un minuto.');}
            catch{warn('Selecciona la clave y cópiala manualmente.');}
          }}>Copiar clave</button>
          <button type="button" onClick={()=>{reveal('');say('');}}>Ocultar</button>
        </div>}
        {state&&<>
          <div className={styles.actions}>
            {state.enabled&&<button type="button" className="mg-main" disabled={busy} onClick={()=>handle('mostrar')}>Ver clave del organizador</button>}
            <button type="button" disabled={busy} onClick={()=>handle('generar')}>{state.enabled?'Generar otra clave':'Generar clave del organizador'}</button>
            {state.enabled&&<button type="button" className="mg-delete" disabled={busy} onClick={()=>handle('revocar')}>Quitar acceso</button>}
          </div>
          {state.enabled&&!state.approved&&<div className={styles.approve}>
            <h3>Autorizar el primer navegador</h3>
            <p>Entrega la clave al organizador. Al intentar entrar verá un código. Pídeselo directamente y confirma su identidad antes de autorizarlo.</p>
            {state.pending&&<b>Código válido hasta el {when(state.pending)} (Colombia).</b>}
            <div className={styles.actions}>
              <label>Código del organizador<input name="code" autoComplete="off" maxLength={9} placeholder="XXXX-XXXX"/></label>
              <button type="button" className="mg-main" disabled={busy} onClick={()=>handle('aprobar')}>Autorizar navegador</button>
            </div>
          </div>}
          {state.approved&&<p>Para cambiar de dispositivo o si se borran las cookies, genera otra clave y autoriza el navegador nuevo. Esto cierra la sesión anterior.</p>}
        </>}
        <button className={styles.trigger} type="button" disabled={busy} aria-expanded={change} onClick={()=>{changing(!change);reveal('');say('');warn('');}}>
          <KeyRound size={16} aria-hidden/> Cambiar mi clave de superadministrador
        </button>
        {change&&<>
          <label>Nueva clave personal (16 a 128 caracteres)<input type="password" name="next" autoComplete="new-password" maxLength={128}/></label>
          <label>Repite la nueva clave<input type="password" name="repeat" autoComplete="new-password" maxLength={128}/></label>
          <button type="button" className="mg-main" disabled={busy} onClick={()=>handle('principal')}>Guardar mi clave personal</button>
        </>}
      </form>
    </dialog>
  </>;
}
