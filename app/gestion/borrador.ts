import {categories,type Category,type DraftData,type DraftState} from '../lib/competencia';

type Pending={base:string;revision:string;data:DraftData|null};
const stores=new Map<Category,DraftStore>();
const key=(c:Category)=>'billar:borrador:1:'+c;
function read(c:Category):Pending|null{
  try{
    const p=JSON.parse(localStorage.getItem(key(c))||'null');
    if(p?.base&&p.revision&&(!p.data||p.data.setup&&Array.isArray(p.data.setup.teams)&&[1,2,3,4].includes(p.data.step)))return p;
  }catch{}
  return null;
}

export function lastCategory(){
  try{
    const c=sessionStorage.getItem('billar:organizar');
    if(c&&Object.hasOwn(categories,c))return c as Category;
  }catch{}
}
export function remember(c:Category){
  try{sessionStorage.setItem('billar:organizar',c);}catch{}
}

// Se escribe primero en este dispositivo. Las peticiones por categoría viajan en orden.
export class DraftStore{
  private pending:Pending|null=null;
  private sending:Promise<string>|null=null;
  private timer?:ReturnType<typeof setTimeout>;
  private listeners=new Set<()=>void>();
  private status='';
  conflict=false;
  private base:string;
  data:DraftData|null;
  constructor(private category:Category,remote:DraftState){
    this.base=remote.revision;
    this.data=remote.data;
    const local=read(category);
    if(local&&local.revision!==remote.revision){
      this.pending=local;
      this.data=local.data;
      this.status='Copia local pendiente de sincronizar';
    }else if(remote.data)this.status='Borrador guardado en Supabase';
  }
  subscribe=(notify:()=>void)=>{this.listeners.add(notify);return ()=>{this.listeners.delete(notify);};};
  snapshot=()=>this.status;
  private message(s:string){
    this.status=s;
    this.listeners.forEach(fn=>fn());
  }
  private persist(){
    try{
      if(this.pending)localStorage.setItem(key(this.category),JSON.stringify(this.pending));
      return true;
    }catch{return false;}
  }
  change(data:DraftData|null){
    if(this.data===data)return;
    if(this.data&&data&&this.data.setup===data.setup&&this.data.step===data.step&&
       this.data.list===data.list&&this.data.pick===data.pick&&this.data.auto===data.auto)return;
    this.data=data;
    this.pending={base:this.pending?.base||this.base,revision:crypto.randomUUID(),data};
    if(this.conflict){this.persist();return;}
    this.message(this.persist()?'Guardado en este dispositivo · Sincronizando…':'Sincronizando…');
    clearTimeout(this.timer);
    this.timer=setTimeout(this.sync,450);
  }
  sync=()=>{void this.flush().catch(()=>{});};
  async flush():Promise<string>{
    clearTimeout(this.timer);
    if(this.sending){await this.sending;return this.flush();}
    const pending=this.pending;
    if(!pending)return this.base;
    if(this.conflict)throw Error('Selecciona qué borrador quieres continuar.');
    const body=JSON.stringify({...pending,category:this.category});
    this.sending=(async()=>{
      try{
        const res=await fetch('/api/gestion',{method:'PUT',headers:{'X-Gestion':'1','Content-Type':'application/json'},
          body,keepalive:body.length<25000,signal:AbortSignal.timeout(12000)});
        if(res.status===409)this.conflict=true;
        if(!res.ok)throw Error((await res.json()).error||'Revisa la conexión.');
        this.base=pending.revision;
        if(this.pending===pending){
          this.pending=null;
          try{if(read(this.category)?.revision===this.base)localStorage.removeItem(key(this.category));}catch{}
          this.message(this.data?'Borrador guardado en Supabase':'');
        }else if(this.pending){
          this.pending.base=this.base;
          this.persist();
        }
        return this.base;
      }catch(e){
        this.message((this.persist()?'Solo en este dispositivo. ':'Falta guardar. ')+(e instanceof Error?e.message:'Revisa la conexión.'));
        throw e;
      }finally{this.sending=null;}
    })();
    await this.sending;
    return this.flush();
  }
  async resolve(local:boolean){
    if(!this.conflict||!this.pending)return;
    const res=await fetch('/api/gestion?categoria='+this.category,{cache:'no-store'});
    if(!res.ok)throw Error('Vuelve a iniciar sesión antes de continuar.');
    const {draft}:{draft:DraftState}=await res.json();
    const title=draft.data?.setup.title||'Sin título';
    if(local){
      if(!confirm('¿Guardar este borrador en lugar de «'+title+'» de Supabase? Los torneos publicados quedan intactos.'))return;
      this.pending.base=draft.revision;
      this.conflict=false;
      await this.flush();
    }else{
      if(!confirm('¿Descartar tus cambios locales y abrir la versión de Supabase?'))return;
      if(read(this.category)?.revision===this.pending.revision)localStorage.removeItem(key(this.category));
      this.pending=null;
      location.reload();
    }
  }
  hasPending(){return !!this.pending;}
}

export function draftStore(c:Category,remote:DraftState){
  const prev=stores.get(c);
  if(prev?.hasPending())return prev;
  const store=new DraftStore(c,remote);
  stores.set(c,store);
  return store;
}
export function pendingDraft(c:Category){
  return stores.get(c)?.data||read(c)?.data;
}

export async function settleDraft(c:Category){
  const store=stores.get(c);
  if(store?.hasPending())await store.flush().catch(()=>{});
}
