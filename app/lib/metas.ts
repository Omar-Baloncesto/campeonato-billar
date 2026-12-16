import type {Book} from './gestion-model';
import {integer,norm,modeOf,pairLevels,type Setup,type Entry,type Level,type PairLevel} from './competencia';
import {excluded,effective,groupAbsent,settled} from './wo';

export type {Level} from './competencia';
export const levels=['Primera','Segunda',...pairLevels,'Parejas'] as const;
export const isPairLevel=(level:Level)=>level!=='Primera'&&level!=='Segunda';
export function pairLevel(a:string,b='Primera'):PairLevel{
  return pairLevels[Number(a==='Segunda')+Number(b==='Segunda')];
}
export const levelFor=(s:Setup,t:Pick<Entry,'category'|'partnerCategory'>):Level=>
  s.mode==='Parejas'?pairLevel(t.category,t.partnerCategory):t.category==='Segunda'?'Segunda':'Primera';
export const defaultGoal=(s:Setup,level:Level)=>s.goals?.[level]??(isPairLevel(level)?s.goals?.Parejas??20:level==='Segunda'?17:20);

export function updatePair(s:Setup,t:Entry,change:Partial<Entry>){
  const next={...t,...change};
  return {...next,goal:defaultGoal(s,levelFor(s,next))};
}

export function setDraftGoal(s:Setup,level:Level,goal:number):Setup{
  integer(goal,1,999,'La meta');
  const all=s.mode==='Parejas'&&level==='Parejas';
  const goals={...s.goals,[level]:goal};
  if(all)for(const type of pairLevels)goals[type]=goal;
  return {...s,goals,teams:s.teams.map(t=>all||levelFor(s,t)===level?{...t,goal}:t)};
}

export function rosterLevel(b:Book,row:string[]){
  const type=norm(row[2]||'');
  if(modeOf(b)==='Parejas')return pairLevels.find(level=>norm(level)===type)??'Parejas';
  return levels.find(level=>!isPairLevel(level)&&norm(level)===type);
}

// La ficha de cada partida cerrada conserva la meta con la que se disputó.
export function pendingGoals(b:Book,goals:Map<string,string>,reopened?:(row:string[])=>boolean){
  const pending=new Set<string>(),out=excluded(b);
  for(const r of b.RESULTADOS.slice(1)){
    if(!+r[0])continue;
    if(r[3]||r[7]||groupAbsent(effective(r,out))||(reopened&&!reopened(r)))continue;
    pending.add(r[0]+'-'+r[1]);
    if(goals.has(r[2]))r[12]=goals.get(r[2])!;
    if(goals.has(r[6]))r[13]=goals.get(r[6])!;
  }
  for(const f of b.FIXTURE_GRUPOS.slice(1)){
    if(!+f[0]||!pending.has(f[0]+'-'+f[1]))continue;
    if(goals.has(f[2]))f[3]=goals.get(f[2])!;
    if(goals.has(f[4]))f[5]=goals.get(f[4])!;
  }
  for(const c of b.Calendario.slice(3)){
    if(!c[3]||!pending.has(c[3].replace(/^Grupo /i,'')+'-'+c[4]))continue;
    if(goals.has(c[5]))c[6]=goals.get(c[5])!;
    if(goals.has(c[7]))c[8]=goals.get(c[7])!;
  }
  if(reopened)return;
  for(const r of b['Eliminación Simple']){
    if(!+r[0]||settled(r)||r[2]==='BYE'||r[6]==='BYE')continue;
    if(goals.has(r[2]))r[11]=goals.get(r[2])!;
    if(goals.has(r[6]))r[12]=goals.get(r[6])!;
  }
}

export function setCategoryGoal(b:Book,level:Level,goal:number){
  if(!levels.includes(level))throw Error('Selecciona una categoría válida.');
  integer(goal,1,999,'La meta');
  const roster=b['Base de Datos'].slice(2).filter(r=>r[1]);
  const pairs=modeOf(b)==='Parejas';
  const selected=roster.filter(r=>pairs&&level==='Parejas'||rosterLevel(b,r)===level);
  if(!selected.length)throw Error('La categoría no tiene inscritos en este campeonato.');
  const value=String(goal);
  for(const r of selected)r[4]=value;
  pendingGoals(b,new Map(selected.map(r=>[r[1],value])));
  if(pairs){
    for(const type of pairLevels){
      if(level===type||level==='Parejas')savePairDefault(b,type,value);
    }
    if(level!=='Parejas')return selected.length;
  }
  for(const row of b.CONFIGURACION){
    const label=norm(row[0]||'');
    if(!label.startsWith('carambolas'))continue;
    if(label.includes('primera')&&level!=='Segunda'||label.includes('segunda')&&level!=='Primera'||
      (roster.length===selected.length&&/semifinal|final|preliminar/.test(label)))row[1]=value;
  }
  return selected.length;
}

function savePairDefault(book:Book,level:PairLevel,value:string){
  const label='Meta '+level;
  const row=book.CONFIGURACION.find(r=>r[0]===label);
  if(row)row[1]=value;
  else book.CONFIGURACION.push([label,value]);
}

export function pairDefault(book:Book,level:PairLevel){
  const value=book.CONFIGURACION.find(r=>r[0]==='Meta '+level)?.[1];
  const prior=book['Base de Datos'].slice(2).find(r=>r[2]===level)?.[4];
  return Number(value)||Number(prior)||20;
}

export function members(book:Book,row:string[]){
  const meta=book.__torneo?.[Number(row[0])];
  const level=rosterLevel(book,row);
  if(meta?.[2]&&meta[3]&&pairLevel(meta[2],meta[3])===level)return [meta[2],meta[3]];
  return level&&level!=='Parejas'?level.split(' + '):['Primera','Primera'];
}

export function setPairGoal(b:Book,name:string,a:string,partner:string,goal:number){
  if(modeOf(b)!=='Parejas'||![a,partner].every(x=>x==='Primera'||x==='Segunda'))throw Error('Revisa las categorías de la pareja.');
  integer(goal,1,999,'La meta');
  const row=b['Base de Datos'].slice(2).find(r=>r[1]===name);
  const p=b.JUGADORES.slice(1).find(r=>r[1]===name);
  const meta=row&&Number(row[0])>0&&b.__torneo[Number(row[0])];
  if(!row||!p||!meta||!name)throw Error('No se encontró la pareja.');
  const type=pairLevel(a,partner);
  meta[2]=a;meta[3]=partner;
  row[2]=p[3]=type;
  row[4]=String(goal);
  pendingGoals(b,new Map([[name,row[4]]]));
  for(const r of b.RankingGrupos.slice(2))if(r[1]===name)r[2]=type;
  for(const r of b.RankingFinal.slice(2)){
    if(r[1]===name)r[2]=type;
    if(r[15]===name)r[16]=type;
  }
}
