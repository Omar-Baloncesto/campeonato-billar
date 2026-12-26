import { isDeepStrictEqual } from 'node:util';
import { updateDraw } from '../../lib/cruces-relampago';
import { matches } from '../../lib/formato';
import { type NextRequest } from 'next/server';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { fail, json, sameOrigin, sessionProof } from '../gestion/acceso';
import { rpc } from '../../lib/torneo-db';
import { buildLightning, scoreLightning, updateLightning, type Panel } from '../../lib/relampago';

const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const secure=(r:NextRequest)=>r.nextUrl.protocol==='https:'||r.headers.get('x-forwarded-proto')==='https';
const cookie=(r:NextRequest)=>secure(r)?'__Host-relampago':'relampago';
const conflict=()=>fail('El torneo o tu acceso cambió. Actualiza antes de continuar. No se sobrescribieron resultados.',409);
const offline=()=>fail('No se pudo verificar el torneo. Revisa la conexión y actualiza.',503);
function call<T>(r:NextRequest,op:string,data:object){
  const token=r.cookies.get(cookie(r))?.value;
  return rpc<T>('relam',{op,p:{...data,...sessionProof(r),scorer:token?digest(token):null}});
}
async function read(r:NextRequest,id?:string){
  const panel=await call<Panel|null>(r,'read',{id});
  if(panel&&!panel.book)panel.book=buildLightning(panel.config,panel.id).book;
  return panel;
}
export async function GET(r:NextRequest){
  const id=r.nextUrl.searchParams.get('id')||undefined;
  if(id&&!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))return fail('Identificador inválido.');
  try{
    const panel=await read(r,id);
    return panel?json(panel):fail('No hay un torneo disponible.',404);
  }catch{return offline();}
}
export async function POST(r:NextRequest){
  if(!sameOrigin(r))return fail('Solicitud inválida.',403);
  const body=await r.json().catch(()=>null);
  if(!body||typeof body.id!=='string')return fail('Revisa los datos.');
  const {id,revision,action}=body;
  try{
    if(action==='join'){
      const ip=r.headers.get('x-vercel-forwarded-for')||r.headers.get('x-real-ip')||'local';
      if(!await rpc<boolean>('acceso',{op:'limite',p:{origen:digest('relampago|'+ip)}}))
        return fail('Espera cinco minutos antes de volver a intentar.',429);
      const token=randomBytes(32).toString('base64url');
      if(typeof body.code!=='string'||!await call(r,action,{id,invite:digest(body.code.trim()),next:digest(token)}))
        return fail('Código incorrecto, ya utilizado o vencido.',403);
      const response=json({ok:true});
      response.cookies.set(cookie(r),token,{httpOnly:true,secure:secure(r),sameSite:'strict',path:'/',maxAge:16*3600});
      return response;
    }
    let current=await read(r);
    if(!current||current.id!==id)return conflict();
    if(action==='issue'||action==='revoke'){
      if(current.role!=='super')return fail('Solo el superadministrador gestiona el código.',403);
      const code=action==='issue'?'REL-'+randomBytes(16).toString('base64url'):undefined;
      if(!await call(r,action,{id,invite:code?digest(code):null}))return conflict();
      return json({ok:true,code});
    }
    if(current.role==='publico'||(current.role==='anotador'&&action!=='score'&&action!=='setup'&&action!=='draw'))
      return fail('No tienes permiso para realizar esta operación.',403);
    if(action==='score'){
      // Si otra mesa guardó primero, recalcular sobre el libro más reciente.
      // La versión se comprueba de nuevo bajo bloqueo en la base de datos.
      for(let attempt=0;attempt<3;attempt++){
        if(!current||current.id!==id)return conflict();
        if(current.role==='publico')return fail('El acceso para anotar ya no está activo.',403);
        if(body.before){
          const game=matches(current.book).find(m=>m.stage===body.result?.stage&&m.index===body.result?.index);
          if(!game||!isDeepStrictEqual(game,body.before))
            return fail('Esta partida cambió mientras la editabas. Cierra el marcador y vuelve a abrirlo para revisar los cambios.',409);
        }else if(current.revision!==revision)return conflict();
        let data;
        try{data=scoreLightning(current,body.result);}
        catch(e){return fail(e instanceof Error&&e.constructor===Error?e.message:'Revisa el marcador.');}
        if(await call(r,action,{id,revision:current.revision,data}))return json({ok:true});
        if(!body.before||attempt===2)break;
        current=await read(r);
      }
      return conflict();
    }
    if(current.revision!==revision)return conflict();
    if(action==='draw'){
      let data;
      try{data=updateDraw(current,body.rows);}
      catch(e){return fail(e instanceof Error&&e.constructor===Error?e.message:'Revisa los cruces de la jornada.');}
      // Misma transacción y control de versión que la edición de parejas.
      if(!await call(r,'setup',{id,revision,data}))return conflict();
      return json({ok:true});
    }
    if(current.role==='anotador'&&(['title','day','time','tables'] as const).some(key=>body.config?.[key]!==current.config[key]))
      return fail('El anotador puede editar las parejas, sus grupos y metas, y los marcadores de esta edición.',403);
    const newId=randomUUID();
    let data;
    try{
      if(action==='new')data=buildLightning(body.config,newId);
      else if(action==='setup')data=updateLightning(current,body.config);
      else return fail('Operación desconocida.');
    }catch(e){return fail(e instanceof Error&&e.constructor===Error?e.message:'Revisa los datos del torneo.');}
    if(!await call(r,action,{id,revision,newId,data}))return conflict();
    return json({ok:true});
  }catch{return offline();}
}
