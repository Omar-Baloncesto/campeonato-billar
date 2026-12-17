import {NextRequest,NextResponse} from 'next/server';
import {revalidatePath} from 'next/cache';
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {connected,readState,sport,selectedCategory,rpc} from '../../lib/torneo-db';
import {randomUUID} from 'node:crypto';
import {start,matches,result,sync} from '../../lib/formato';
import {categories} from '../../lib/competencia';
import {setCategoryGoal,setPairGoal} from '../../lib/metas';
import {replan} from '../../lib/reprogramar';
import {apply} from '../../lib/recalcular';

const cookie='gestion_'+sport;
const password=process.env.TORNEO_ADMIN_PASSWORD;
const duration=60*60*6;
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(message:string,status=400)=>json({error:message},status);
function sign(text:string){
  return createHmac('sha256',password||'').update(sport+'|'+text).digest('hex');
}
function safe(a:string,b:string){
  const x=Buffer.from(a),y=Buffer.from(b);
  return x.length===y.length&&timingSafeEqual(x,y);
}
function authorized(req:NextRequest){
  const [expiry,nonce,sig]=req.cookies.get(cookie)?.value.split('.')||[];
  return !!password&&password.length>=16&&Number(expiry)>Date.now()&&!!sig&&safe(sign(expiry+'.'+nonce),sig);
}
function sameOrigin(req:NextRequest){
  const origin=req.headers.get('origin');
  if(!origin || req.headers.get('x-gestion')!=='1') return false;
  const secure=req.nextUrl.protocol==='https:' || req.headers.get('x-forwarded-proto')==='https';
  return origin===(secure?'https://':'http://')+req.headers.get('host');
}
const denied=()=>fail('Inicia sesión para administrar el campeonato.',401);
export async function POST(req:NextRequest){
  if(!sameOrigin(req))return denied();
  if(!connected || !password || password.length<16)return fail('La administración aún no está configurada.',503);
  const data=await req.json().catch(()=>null);
  if(typeof data?.password!=='string'||!safe(sign('pass|'+password),sign('pass|'+data.password)))return fail('Clave incorrecta.',401);
  const payload=(Date.now()+duration*1000)+'.'+randomBytes(16).toString('hex');
  const res=json({ok:true});
  res.cookies.set(cookie,payload+'.'+sign(payload),{secure:req.nextUrl.protocol==='https:'||req.headers.get('x-forwarded-proto')==='https',
    httpOnly:true,sameSite:'strict',maxAge:duration,path:'/api/gestion'});
  return res;
}
export async function DELETE(req:NextRequest){
  if(!sameOrigin(req))return denied();
  const res=json({ok:true});res.cookies.set(cookie,'',{path:'/api/gestion',maxAge:0});return res;
}
export async function GET(req:NextRequest){
  if(!authorized(req))return denied();
  try{
    const c=await selectedCategory(req.nextUrl.searchParams.get('categoria'));
    const [state,draft]=await Promise.all([readState(c),rpc('borrador',{c})]);
    return json({...state,draft});
  }
  catch{return fail('No se pudo consultar el proyecto. Vuelve a intentarlo.',503);}
}
export async function PUT(req:NextRequest){
  if(!authorized(req)||!sameOrigin(req))return denied();
  const input=await req.json().catch(()=>null);
  if(!input||typeof input.category!=='string'||!Object.hasOwn(categories,input.category))return fail('Categoría inválida.');
  const {category:c,base,revision:nueva,data:datos}=input;
  if(![base,nueva].every(v=>typeof v==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v)))return fail('Versión inválida.');
  if(datos!==null){
    if(!datos?.setup||datos.setup.mode!==(c==='parejas'?'Parejas':'Individual')||
      ![1,2,3,4].includes(datos.step)||!Array.isArray(datos.setup.teams)||
      typeof datos.list!=='string'||typeof datos.pick!=='string'||typeof datos.auto!=='boolean'||
      Buffer.byteLength(JSON.stringify(datos))>900000)return fail('Revisa el borrador o el tamaño de la lista.');
  }
  try{
    const ok=await rpc('editar_borrador',{c,base,nueva,datos});
    return ok?json({ok:true}):fail('Se modificó el borrador en otra pestaña. No se sobrescribió.',409);
  }catch{return fail('No se pudo sincronizar el borrador.',503);}
}
export async function PATCH(req:NextRequest){
  if(!authorized(req)||!sameOrigin(req))return denied();
  const input=await req.json().catch(()=>null);
  if(!input?.edit||!input.versions)return fail('No se recibió la edición.');
  try{
    if(!Object.hasOwn(categories,input.category))throw Error('version_conflict');
    const state=await readState(input.category);
    const {action,id,revision}=input.edit;
    const expected=state.active[state.category]||null;
    if(input.expected!==expected)throw Error('version_conflict');
    if(['archive','restore','trash','trashPublished','undo'].includes(action)){
      const valid=action==='archive'?!!state.id
        :action==='trashPublished'?!!state.id&&state.id===id&&state.revision===revision
        :state.archives.some(a=>a.id===id&&a.category===state.category&&a.revision===revision&&a.trash===(action==='undo'));
      if(!valid)throw Error('version_conflict');
      if(!input.preview){
        await rpc('cambiar',{c:state.category,esperado:expected,accion:action,destino:id,version_destino:revision});
        revalidatePath('/','layout');
      }
      return json({ok:true});
    }
    if(!state.id&&action!=='new')return fail('Primero publica el campeonato.');
    if(action==='new'&&input.edit.setup?.mode!==(state.category==='parejas'?'Parejas':'Individual'))return fail('La modalidad no corresponde a esta categoría.');
    if(state.sections.some(s=>s.version!==input.versions[s.name]))throw Error('version_conflict');
    const book=Object.fromEntries(state.sections.map(s=>[s.name,structuredClone(s.rows)]));
    const {section,index,row}=input.edit;
    const prev=book[section]?.[index];
    if (Array.isArray(row) && Array.isArray(prev)) {
      while(row.length>prev.length && row.at(-1)==='') row.pop();
      if(JSON.stringify(row)===JSON.stringify(prev))return json({ok:true,affected:[]});
    }
    try{
      if(action==='new')start(book,input.edit.setup,randomUUID());
      else if(action==='goals')setCategoryGoal(book,input.edit.level,input.edit.goal);
      else if(action==='pairGoal')setPairGoal(book,input.edit.name,input.edit.categoryA,input.edit.categoryB,input.edit.goal);
      else if(action==='schedule')replan(book,input.edit.hours);
      else if(action==='score')result(book,input.edit.result);
      else apply(book,input.edit);
      if(!action||action==='score')sync(book);
    }catch(e){
      return fail(e instanceof Error && e.constructor===Error?e.message:'Revisa los campos del registro.');
    }
    // Las filas incompletas deben conservar columnas vacías, nunca nulos.
    for (const rows of Object.values(book))for(const row of rows){
      for(let i=0;i<row.length;i++)row[i]??='';
    }
    const affected=state.sections.filter(s=>JSON.stringify(book[s.name])!==JSON.stringify(s.rows)).map(s=>s.name);
    if(Buffer.byteLength(JSON.stringify(book))>3_500_000){
      return fail('Esta distribución genera demasiados datos para el panel. Utiliza más grupos antes de publicar.');
    }
    if(input.preview)return json({affected,matches:matches(book)});
    if(action==='new')await rpc('publicar',{c:state.category,esperado:expected,datos:book,base:input.edit.draftRevision});
    else await rpc('cambiar',{c:state.category,esperado:expected,accion:'edit',datos:book});
    revalidatePath('/','layout');
    return json({ok:true,affected});
  }catch(e){
    if(e instanceof Error && e.message==='version_conflict')return fail('Otra persona modificó el torneo. Actualiza antes de volver a guardar.',409);
    return fail('No se confirmó el cambio. Actualiza antes de reintentarlo.',503);
  }
}
