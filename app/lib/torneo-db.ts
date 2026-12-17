import 'server-only';
import {refreshStandings} from './recalcular';
import {effective,excluded} from './wo';
import {cache} from 'react';
import {cookies} from 'next/headers';
import {categories,type Category,type Archive} from './competencia';
import {queryTorneo} from './gestor-pg';

export const sport = 'billar';
export const connected = Boolean(process.env.TORNEO_SUPABASE_URL);
export type Section = {name:string; version:number; rows:string[][]};
export type Book = Record<string,string[][]>;
export type State = {title:string|null;id:string|null;category:Category;revision:number;sections:Section[];published:Archive[];archives:Archive[];active:Partial<Record<Category,string>>};

export async function rpc<T>(name:string, args:Record<string,unknown>):Promise<T> {
  if(process.env.TORNEO_DB_PASSWORD || process.env.TORNEO_POOLER_HOST) return queryTorneo<T>(name,args);
  const base = process.env.TORNEO_SUPABASE_URL;
  const key = process.env.TORNEO_SUPABASE_SECRET;
  if (!base || !key) throw Error('Falta la conexión a Supabase');
  const headers:Record<string,string> = {'Content-Type':'application/json', apikey:key};
  if(key.startsWith('eyJ')) headers.Authorization = 'Bearer '+key;
  const response = await fetch(base.replace(/\/$/,'')+'/rest/v1/rpc/torneo_'+name, {
    method:'POST', headers, body: JSON.stringify(args),cache:'no-store',signal:AbortSignal.timeout(12000)
  });
  if (!response.ok) {
    const detail = await response.json().catch(()=>null);
    if(detail?.code === '40001') throw Error('version_conflict');
    throw Error('Supabase no respondió correctamente ('+response.status+')');
  }
  const text = await response.text();
  return JSON.parse(text || 'null') as T;
}

export async function selectedCategory(value?:string|null):Promise<Category>{
  const c=value||(await cookies()).get('categoria')?.value||'primera';
  return Object.hasOwn(categories,c)?c as Category:'primera';
}
export async function readState(c:Category):Promise<State>{
  const {book,...state}=await rpc<State&{book:Book}>('panel',{c,vista:'admin'});
  if(!book?.__torneo)throw Error('Falta la plantilla de billar.');
  if(state.id)refreshStandings(book);
  return {...state,sections:Object.entries(book).map(([name,rows])=>({name,rows,version:state.revision}))};
}
export const current=cache(async()=>{
  const state=await rpc<{book:Book|null;category:Category;active:State['active'];title:string;mode:string}>('panel',{c:await selectedCategory(),vista:'publico'});
  if(state.book)refreshStandings(state.book);
  return state;
});
export async function rowsFor(name:string, range?:string):Promise<string[][]> {
  const book=(await current()).book;
  const rows=book?.[name]||[];
  if(book&&name==='RESULTADOS'){
    const out=excluded(book);
    return rows.map(row=>effective(row,out));
  }
  if(!range) return rows;
  const m=/^([A-Z]+)(\d+)?(?::([A-Z]+)(\d+)?)?$/.exec(range.toUpperCase());
  if(!m) throw Error('Rango no admitido');
  const col=(v:string)=>Array.from(v).reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
  const start=Number(m[2]||1)-1, end=m[3]?Number(m[4]||rows.length):start+1;
  return rows.slice(start,end).map(r=>r.slice(col(m[1])-1,col(m[3]||m[1])));
}
