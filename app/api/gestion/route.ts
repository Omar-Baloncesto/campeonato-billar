import {NextRequest} from 'next/server';
import {revalidatePath} from 'next/cache';
import {readState,selectedCategory,rpc} from '../../lib/torneo-db';
import {json,fail,denied,login,logout,roleFor,status,sameOrigin,write} from './acceso';
import {randomUUID} from 'node:crypto';
import {start,matches,result,sync} from '../../lib/formato';
import {categories} from '../../lib/competencia';
import {setCategoryGoal,setPairGoal} from '../../lib/metas';
import {replan} from '../../lib/reprogramar';
import {apply} from '../../lib/recalcular';

const unavailable=()=>fail('No se pudo verificar el acceso. Vuelve a intentarlo.',503);
export async function POST(req:NextRequest){
  try{return await login(req);}catch{return unavailable();}
}
export async function DELETE(req:NextRequest){
  try{return await logout(req);}catch{return unavailable();}
}
export async function GET(req:NextRequest){
  try{
    const role=await roleFor(req);
    if(!role)return denied();
    if(req.nextUrl.searchParams.has('acceso'))return await status(req,role);
    const c=await selectedCategory(req.nextUrl.searchParams.get('categoria'));
    const [state,draft]=await Promise.all([readState(c),rpc('borrador',{c})]);
    return json({...state,draft,role,archives:role==='super'?state.archives:[]});
  }
  catch{return fail('No se pudo consultar el proyecto. Vuelve a intentarlo.',503);}
}
export async function PUT(req:NextRequest){
  if(!sameOrigin(req))return denied();
  try{if(!await roleFor(req))return denied();}catch{return unavailable();}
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
    await write(req,'editar_borrador',{c,base,nueva,datos});
    return json({ok:true});
  }catch(e){
    if(e instanceof Error&&e.message==='version_conflict')return fail('Se modificó el borrador o cambió el acceso. No se sobrescribió.',409);
    return fail('No se pudo sincronizar el borrador.',503);
  }
}
export async function PATCH(req:NextRequest){
  if(!sameOrigin(req))return denied();
  const input=await req.json().catch(()=>null);
  if(!input?.edit||!input.versions)return fail('No se recibió la edición.');
  try{
    const role=await roleFor(req);
    if(!role)return denied();
    if(role==='organizador'&&(!['new','score','schedule','goals','pairGoal','archive'].includes(input.edit.action)||Object.hasOwn(input.edit,'section')))
      return fail('Esta opción está reservada al superadministrador.',403);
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
        await write(req,'cambiar',{c:state.category,esperado:expected,accion:action,destino:id,version_destino:revision});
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
    if(action==='new')await write(req,'publicar',{c:state.category,esperado:expected,datos:book,base:input.edit.draftRevision});
    else await write(req,'cambiar',{c:state.category,esperado:expected,accion:'edit',datos:book});
    revalidatePath('/','layout');
    return json({ok:true,affected});
  }catch(e){
    if(e instanceof Error && e.message==='version_conflict')return fail('Otra persona modificó el torneo. Actualiza antes de volver a guardar.',409);
    return fail('No se confirmó el cambio. Actualiza antes de reintentarlo.',503);
  }
}
