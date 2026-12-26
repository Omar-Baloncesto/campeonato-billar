import 'server-only';
import {NextRequest,NextResponse} from 'next/server';
import {createHash,createHmac,randomBytes,scrypt,timingSafeEqual} from 'node:crypto';
import {connected,rpc} from '../../lib/torneo-db';

const initial=process.env.TORNEO_ADMIN_PASSWORD;
const secret=process.env.TORNEO_DB_PASSWORD||process.env.TORNEO_SUPABASE_SECRET;
type Role='super'|'organizador';
type Credentials={owner:string|null;seed:string|null};
type Fields=Record<string,unknown>;
export const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export const fail=(message:string,status=400)=>json({error:message},status);
export const denied=()=>fail('Inicia sesión para administrar el campeonato.',401);
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const equal=(a:string,b:string)=>timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)));
const random=()=>randomBytes(32).toString('base64url');
const secure=(r:NextRequest)=>r.nextUrl.protocol==='https:'||r.headers.get('x-forwarded-proto')==='https';
const name=(r:NextRequest,k:string)=>(secure(r)?'__Host-':'')+'billar_'+k;
function setCookie(r:NextRequest,res:NextResponse,k:string,value:string,maxAge:number){
  res.cookies.set(name(r,k),value,{secure:secure(r),httpOnly:true,sameSite:'strict',maxAge,path:'/'});
}
function readCookie(r:NextRequest,k:string){
  const v=r.cookies.get(name(r,k))?.value;
  return v&&/^[a-zA-Z0-9_-]{43}$/.test(v)?v:'';
}
export function sessionProof(r:NextRequest){
  const token=readCookie(r,'sesion');
  return token?{token:digest(token),equipo:digest(readCookie(r,'equipo'))}:{};
}
function access<T>(r:NextRequest,op:string,data:Fields={}){
  return rpc<T>('acceso',{op,p:{...data,token:digest(readCookie(r,'sesion')),equipo:digest(readCookie(r,'equipo'))}});
}
export function sameOrigin(r:NextRequest){
  return r.headers.get('x-gestion')==='1'&&r.headers.get('origin')===(secure(r)?'https://':'http://')+r.headers.get('host');
}
export async function roleFor(r:NextRequest){
  if(!readCookie(r,'sesion'))return false;
  const role=await access<Role|false>(r,'sesion');
  return role==='super'||role==='organizador'?role:false;
}
export async function write(r:NextRequest,tipo:string,data:Fields){
  if(!await access<boolean>(r,'escribir',{...data,tipo}))throw Error('version_conflict');
}
function derive(password:string,salt:string){
  return new Promise<string>((resolve,reject)=>scrypt(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024},
    (error,key)=>error?reject(error):resolve(salt+'.'+key.toString('hex'))));
}
async function isOwner(value:string,hash:string|null){
  if(!hash)return !!initial&&initial.length>=16&&equal(value,initial);
  return equal(await derive(value,hash.split('.')[0]),hash);
}
// La semilla se rota al sustituir al organizador. El secreto de servidor no sale de Vercel.
function delegateKey(seed:string){
  if(!secret)throw Error('Configuración incompleta');
  return 'ORG-'+createHmac('sha256',secret).update('billar/organizador/v1/'+seed).digest('base64url').slice(0,24);
}
export async function logout(r:NextRequest){
  if(!sameOrigin(r))return denied();
  if(readCookie(r,'sesion'))await access(r,'salir');
  const res=json({ok:true});
  setCookie(r,res,'sesion','',0);
  return res;
}
export async function status(r:NextRequest,role:Role){
  if(r.nextUrl.searchParams.get('acceso')==='sesion')return json({role});
  if(role!=='super')return fail('Solo el superadministrador puede gestionar accesos.',403);
  const state=await access<Fields|false>(r,'estado');
  return state?json(state):denied();
}
export async function login(r:NextRequest){
  if(!sameOrigin(r))return denied();
  if(!connected||!initial||initial.length<16||!secret)return fail('Revisa la configuración de acceso.',503);
  const data=await r.json().catch(()=>null);
  const action=data?.action??'entrar';
  if(action!=='entrar'&&await roleFor(r)!=='super')return fail('Acceso reservado al superadministrador.',403);
  const value=data?.password;
  if(typeof value!=='string'||!value||value.length>256)return fail('Revisa la clave.');
  const ip=r.headers.get('x-vercel-forwarded-for')||r.headers.get('x-real-ip')||'local';
  const scope=action==='entrar'?'login':'super';
  if(!await access<boolean>(r,'limite',{origen:digest(scope+'|'+ip)}))return fail('Demasiados intentos. Espera cinco minutos.',429);
  const {owner,seed}=await access<Credentials>(r,'credenciales');
  const superUser=await isOwner(value,owner);
  if(action!=='entrar'){
    if(!superUser)return fail('La clave de superadministrador es incorrecta.',403);
    if(action==='mostrar')return seed?json({key:delegateKey(seed)}):fail('Primero genera una clave.');
    const fields:Fields={owner};
    if(action==='principal'){
      const next=data.next;
      if(typeof next!=='string'||next.length<16||next.length>128||next!==next.trim()||next.startsWith('ORG-')||equal(next,value))
        return fail('Elige una clave nueva de 16 a 128 caracteres, sin espacios en los extremos ni prefijo ORG-.');
      fields.clave=await derive(next,random());
    }else if(action==='aprobar'){
      const code=typeof data.code==='string'?data.code.toUpperCase().replace(/[- ]/g,''):'';
      if(!/^[0-9A-F]{8}$/.test(code))return fail('Escribe los ocho caracteres del código.');
      fields.codigo=digest(code);
    }else if(action!=='revocar'&&action!=='generar')return fail('Operación no válida.');
    if(!await access<boolean>(r,action,fields))return fail('Código incorrecto, vencido o solicitud modificada. Actualiza y revisa los datos.',409);
    return json({ok:true});
  }
  if(!superUser&&(!seed||!equal(value,delegateKey(seed))))return fail('Clave incorrecta o acceso revocado.',401);
  const token=random(),device=readCookie(r,'equipo')||random();
  const code=randomBytes(4).toString('hex').toUpperCase();
  const rol:Role=superUser?'super':'organizador';
  const result=await rpc<unknown>('acceso',{op:'iniciar',p:{
    owner,seed,rol,token:digest(readCookie(r,'sesion')),nuevo:digest(token),equipo:digest(device),codigo:digest(code)
  }});
  if(result==='otro')return fail('La clave está vinculada a otro navegador. Pide al superadministrador una nueva si cambiaste de equipo.',403);
  if(result==='ocupado')return fail('Hay una solicitud en otro navegador. Consulta al superadministrador.',403);
  if(result!==true&&result!=='pendiente')return denied();
  const res=result===true?json({ok:true,role:rol}):json({pending:code.slice(0,4)+'-'+code.slice(4)},202);
  if(!superUser)setCookie(r,res,'equipo',device,365*86400);
  if(result===true)setCookie(r,res,'sesion',token,6*3600);
  return res;
}
