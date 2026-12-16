import type {Book} from './gestion-model';
import {integer,norm,type Setup} from './competencia';
import {excluded,effective,groupAbsent,settled} from './wo';

export const levels=['Primera','Segunda','Parejas'] as const;
export type Level=typeof levels[number];
export const levelFor=(s:Setup,category:string):Level=>s.mode==='Parejas'?'Parejas':category==='Segunda'?'Segunda':'Primera';
export const defaultGoal=(s:Setup,level:Level)=>s.goals?.[level]??(level==='Segunda'?17:20);

export function setDraftGoal(s:Setup,level:Level,goal:number):Setup{
  integer(goal,1,999,'La meta');
  return {...s,goals:{...s.goals,[level]:goal},teams:s.teams.map(t=>
    levelFor(s,t.category)===level?{...t,goal}:t)};
}

export function rosterLevel(b:Book,row:string[]){
  return b.__torneo?.[0]?.[2]==='Parejas'?'Parejas':levels.find(level=>norm(row[2]||'')===norm(level));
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
  const selected=roster.filter(r=>rosterLevel(b,r)===level);
  if(!selected.length)throw Error('La categoría no tiene inscritos en este campeonato.');
  const value=String(goal);
  for(const r of selected)r[4]=value;
  pendingGoals(b,new Map(selected.map(r=>[r[1],value])));
  for(const row of b.CONFIGURACION){
    const label=norm(row[0]||'');
    if(!label.startsWith('carambolas'))continue;
    if(label.includes('primera')&&level!=='Segunda'||label.includes('segunda')&&level!=='Primera'||
      (roster.length===selected.length&&/semifinal|final|preliminar/.test(label)))row[1]=value;
  }
  return selected.length;
}
