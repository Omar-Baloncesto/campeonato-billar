import { dateText, integer, normalizeRows, pairLevels, validHour, type Result } from './competencia';
import { start, matches, result, sync } from './formato';
import { groups } from './recalcular';
import { sections, type Book } from './gestion-model';
import { drawOf, updateDraw } from './cruces-relampago';
import { setPairGoal } from './metas';

export type Player = { name:string; level:'Primera'|'Segunda'; goal:number };
export type Pair = { group?:number; a:Player; b:Player; goal:number|null };
export type Lightning = {
  title:string; day:string; time:string; tables:number;
  pairs:Pair[];
};
export type Edition = { id:string; revision:number; config:Lightning; book:Book };
export type Access = 'super'|'organizador'|'anotador'|'publico';
export type Panel = Edition & {
  role:Access; codeStatus?:'disponible'|'activo'|'inactivo';
  history:{id:string;title:string;day:string}[];
};
export const pairGoal = (p:Pair)=>p.goal ?? Math.floor((p.a.goal+p.b.goal)/2);
export const keyOf = (m:{stage:string;index:number})=>m.stage+'-'+m.index;
export const blankPair = ():Pair=>({a:{name:'',level:'Primera',goal:20},b:{name:'',level:'Segunda',goal:15},goal:null});

export function swap(pairs:Pair[],from:number,to:number){
  const players=pairs.flatMap(p=>[p.a,p.b]);
  [players[from],players[to]]=[players[to],players[from]];
  return pairs.map((p,i)=>[from>>1,to>>1].includes(i)?{...p,a:players[2*i],b:players[2*i+1],goal:null}:p);
}

// El número identifica a la pareja. Los cruces siguen siendo todos contra todos.
export function pairNumbers(c:Lightning){
  return new Map(c.pairs.map((p,i)=>[p.a.name+' / '+p.b.name,p.group??i+1]));
}
export function pairTogether(pairs:Pair[],first:number,second:number){
  if(Math.floor(first/2)===Math.floor(second/2))return pairs;
  return swap(pairs,first^1,second);
}

// Las partidas de una tanda se detienen juntas, sin duración predeterminada.
export function turn(c:Lightning,index:number){
  const count=Math.floor(c.pairs.length/2);
  const round=Math.floor((index-1)/count);
  const pos=(index-1)%count;
  const batches=Math.ceil(count/c.tables);
  const batch=Math.floor(pos/c.tables);
  return {round:round+1,batch:batch+1,batches,first:!round&&!batch,table:1+(pos+round)%c.tables};
}

// Utiliza los mismos cálculos de resultados, desempates y W.O. del torneo de Parejas.
// La única fase de grupos tiene un cuadro fijo de cuatro plazas.
export function buildLightning(raw:Lightning,id:string){
  const {day,time,tables}=raw;
  if(!Array.isArray(raw.pairs)||raw.pairs.length<4)throw Error('Se necesitan al menos cuatro parejas para las semifinales.');
  integer(raw.pairs.length,4,64,'El número de parejas');
  integer(tables,1,32,'La cantidad de mesas');
  if(!dateText(day)||!validHour(time))throw Error('Revisa la fecha y la hora.');
  const player=({name,level,goal}:Player):Player=>{
    integer(goal,1,999,'La meta individual');
    if(level!=='Primera'&&level!=='Segunda')throw Error('Selecciona la categoría de cada jugador.');
    return {name:name.trim(),level,goal};
  };
  const numbers=new Set<number>();
  const pairs=raw.pairs.map(({a,b,goal,group},i)=>{
    const number=group??i+1;
    integer(number,1,999,'El número de grupo');
    if(numbers.has(number))throw Error('El grupo '+number+' está repetido. Usa un número diferente para cada pareja.');
    numbers.add(number);
    if(goal!==null)integer(goal,1,999,'La meta de pareja');
    return {a:player(a),b:player(b),goal,group:number};
  });
  const config:Lightning={title:raw.title.trim(),day,time,tables,pairs};
  const book:Book=Object.fromEntries(Object.entries(sections).map(([name,s])=>[name,Array.from({length:s.header},()=>[])]));
  start(book,{
    title:config.title,mode:'Parejas',start:day,time,duration:5,days:1,size:pairs.length,limit:999,seconds:40,
    legs:1,groupCount:1,goals:Object.fromEntries(pairLevels.map((v,i)=>[v,[20,17,15][i]])),
    teams:pairs.map(p=>({name:p.a.name,partner:p.b.name,category:p.a.level,partnerCategory:p.b.level,
      goal:pairGoal(p),players:'',color:'',city:''}))
  },id);

  const date=dateText(day);
  const weekday=new Intl.DateTimeFormat('es-CO',{weekday:'long',timeZone:'UTC'}).format(new Date(day));
  const fixtures=book.FIXTURE_GRUPOS.slice(1);
  const calendar=fixtures.map((f,i)=>{
    const slot=turn(config,i+1);
    f[6]=date;f[7]=slot.first?time:'';f[8]=String(slot.table);
    return [date,weekday,f[7],'Grupo 1',f[1],f[2],f[3],f[4],f[5]];
  });
  book.Calendario=[['Todos contra todos'],[calendar.length+' partidas · 1 día'],[],...calendar];
  const bracket=(r:number,n:number)=>[String(r),String(n),...Array<string>(11).fill(''),date,''];
  book['Eliminación Simple']=[['ELIMINACIÓN SIMPLE'],['SEMIFINAL'],[],
    bracket(1,1),bracket(1,2),['FINAL'],[],bracket(2,1)];
  book.RankingFinal[0][27]='2';
  groups(book);
  normalizeRows(book);
  return {config,book};
}

export function updateLightning(current:Edition,raw:Lightning){
  const next=buildLightning(raw,current.id);
  if(!matches(current.book).some(m=>m.done)){
    if(current.config.pairs.length!==next.config.pairs.length)return next;
    // Un cambio de meta o de nombres conserva el calendario de cada posición.
    return updateDraw({...current,...next},drawOf(current.book));
  }
  const {pairs,...settings}=current.config;
  const {pairs:updated,...rest}=next.config;
  if(Object.keys(settings).some(k=>settings[k as keyof typeof settings]!==rest[k as keyof typeof settings])||
    pairs.length!==updated.length||pairs.some((p,i)=>p.a.name!==updated[i].a.name||p.b.name!==updated[i].b.name))
    throw Error('Ya hay resultados. Se conservan las parejas. Puedes cambiar su número y ajustar las metas pendientes.');
  const book=structuredClone(current.book);
  updated.forEach(p=>setPairGoal(book,p.a.name+' / '+p.b.name,p.a.level,p.b.level,pairGoal(p)));
  return {config:next.config,book};
}

export function scoreLightning(current:Edition,x:Result){
  const book=structuredClone(current.book);
  const game=matches(book).find(m=>m.stage===x.stage&&m.index===x.index);
  if(!game||game.blocked||game.automatic)throw Error('Partida no disponible.');
  if(!x.clear&&!x.absent&&(!x.points?.[0]?.[0]||!x.points?.[1]?.[0]))throw Error('Completa ambos marcadores.');
  if(!x.clear&&!x.absent&&x.points.some((p,i)=>+p[0]>Number(game.goals?.[i])))
    throw Error('Las carambolas no pueden superar la meta de la pareja.');
  const fixed=book['Eliminación Simple'].some(row=>+row[0]&&(row[4]||row[8]||row[15]));
  result(book,{...x,date:current.config.day,time:game.time});
  sync(book);
  // Una corrección nunca debe trasladar un resultado a otra pareja.
  if(fixed&&x.stage==='Grupos'){
    const top=book.RankingGrupos.slice(2).filter(r=>!r[12]).slice(0,4).map(r=>r[1]);
    const first=book['Eliminación Simple'].filter(r=>r[0]==='1');
    if(first.some((r,i)=>r[2]!== (top[i]||'BYE')||r[6]!== (top[3-i]||'BYE')))
      throw Error('La corrección cambia las semifinales. Anula primero los resultados posteriores.');
  }
  normalizeRows(book);
  return {config:current.config,book};
}
