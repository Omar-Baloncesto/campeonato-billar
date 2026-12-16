import {defaultGoal,levelFor} from './metas';
import type {Book} from './gestion-model';
import {pairLevels,type Setup,type Result,type Match,unique,validate,integer,nameOf,slot,roundRobin,validateResult,dateText,blanks,manual,time24,toISO,validHour} from './competencia';
import {timetable} from './horarios';
import {groups,apply} from './recalcular';
import {roundNameFor} from './rounds';
import {bucketsFor,headers} from './distribucion';
import {absentSide,groupAbsent,settled,effective,excluded} from './wo';

export function start(b:Book,s:Setup,id:string){
  validate(s);
  const pairs=s.mode==='Parejas',n=s.teams.length;
  if(!['Individual','Parejas'].includes(s.mode))throw Error('Selecciona la modalidad.');
  integer(s.limit,1,999,'El límite de entradas');integer(s.seconds,1,600,'El tiempo por entrada');
  const reserve=s.reserve?.trim()||'';
  if(reserve&&(!pairs||reserve.includes('/')))throw Error('Revisa el nombre del suplente.');
  unique([...s.teams.flatMap(e=>pairs?[e.name,e.partner]:[e.name]),...(reserve?[reserve]:[])]);
  if(!pairs&&s.teams.some(e=>e.partner))throw Error('El torneo individual admite un solo jugador por inscripción.');
  if(s.teams.some(e=>e.name.includes('/')||e.partner.includes('/')||(!pairs&&!['Primera','Segunda'].includes(e.category))))throw Error('Revisa la categoría y los nombres. Escribe cada persona en su propio campo sin barras.');
  const names=s.teams.map(nameOf);
  if(new Set(names).size!==n)throw Error('Revisa los nombres de las parejas.');
  for(const t of s.teams)integer(t.goal,1,999,'La meta de '+t.name);
  const category=pairs?'Parejas':new Set(s.teams.map(t=>t.category)).size>1?'Mixta':s.teams[0].category;
  const first=pairs?s.teams[0].goal:s.teams.find(t=>t.category==='Primera')?.goal??20;
  const second=pairs?first:s.teams.find(t=>t.category==='Segunda')?.goal??17;
  const finalGoal=category==='Segunda'?second:first;
  const buckets=bucketsFor(s),totalGroups=buckets.length;
  const assignment:number[]=[];
  buckets.forEach((group,g)=>group.forEach(i=>{assignment[i]=g+1;}));
  const slots=buckets.reduce((max,group)=>Math.max(max,group.length-1),4);
  // El calendario crece con los cruces, y la tabla con los partidos del grupo mayor.
  const games=buckets.reduce((sum,g)=>sum+g.length*(g.length-1)/2,0);
  if(games*100+n*slots*9>4_000_000)throw Error('El calendario es demasiado grande para cargarlo completo. Distribuye los inscritos en más grupos.');
  const planned=s.end!==undefined?timetable(s,buckets):null;
  const groupHeaders=headers(slots);
  const weekday=new Intl.DateTimeFormat('es-CO',{weekday:'long',timeZone:'UTC'});
  const base=b['Base de Datos'];
  b.__torneo=[[id,s.title,s.mode,s.start,reserve,...(planned?[s.end!,s.until!,s.weekdays!.join(','),s.time,String(s.duration),(s.include||[]).join(','),(s.exclude||[]).join(',')]:[])],...s.teams.map(e=>pairs?[e.name,e.partner,e.category,e.partnerCategory??'Primera']:[e.name,e.partner])];
  b.CONFIGURACION=[['CONFIGURACION DEL TORNEO'],[],['Numero total de jugadores',String(n)],['Jugadores por grupo',String(s.size)],
    ['Categoria',category],['Carambolas primera categoría',String(first)],['Carambolas segunda categoría',String(second)],
    ['Limite de entradas',String(s.limit)],['Tiempo por entrada (segundos)',String(s.seconds)],
    ['Carambolas - Semifinal',String(finalGoal)],['Carambolas - Final',String(finalGoal)]];
  if(pairs)for(const level of pairLevels){
    b.CONFIGURACION.push(['Meta '+level,String(defaultGoal(s,level))]);
  }
  if(pairs&&reserve)b.CONFIGURACION.push(['Categoría del suplente',s.reserveCategory??'Primera']);
  b['Base de Datos']=[[s.title],base[1]];
  b.JUGADORES=[b.JUGADORES[0]];
  b.GRUPOS=[];
  for(const [i,t] of s.teams.entries()){
    const cat=levelFor(s,t);
    b['Base de Datos'].push([String(i+1),names[i],cat,t.city,String(t.goal)]);
    b.JUGADORES.push([String(i+1),names[i],String(assignment[i]),cat,'SI',t.city]);
  }
  b.FIXTURE_GRUPOS=[['Grupo','Partido','Jugador A','Meta A','Jugador B','Meta B','Fecha','Hora','Mesa']];
  b.RESULTADOS=[b.RESULTADOS[0].slice(0,16)];
  b.RESULTADOS[0][16]='Series A';b.RESULTADOS[0][17]='Series B';
  b.RankingGrupos=b.RankingGrupos.slice(0,2);
  const schedule:string[][]=[];
  let days=0;
  buckets.forEach((bucket,g)=>{
    const group=String(g+1),rounds=roundRobin(bucket.length);
    days=Math.max(days,rounds.length);
    b.GRUPOS.push(['','GRUPO '+group],[...groupHeaders]);
    bucket.forEach((index,pos)=>b.GRUPOS.push([String(pos+1),names[index],...blanks(groupHeaders.length-2)]));
    b.GRUPOS.push([]);
    let m=0;
    rounds.forEach((games,day)=>games.forEach(([ai,bi],j)=>{
      const a=bucket[ai],c=bucket[bi],x=names[a],y=names[c],goalA=String(s.teams[a].goal),goalB=String(s.teams[c].goal);
      const [date,time]=planned?planned(0,m):slot(s,day,j);
      const number=String(++m);
      b.FIXTURE_GRUPOS.push([group,number,x,goalA,y,goalB,date,time,group]);
      b.RESULTADOS.push([group,number,x,'','','',y,'','','','','',goalA,goalB,'','']);
      schedule.push([date,weekday.format(new Date(date.split('/').reverse().join('-'))),time,'Grupo '+group,number,x,goalA,y,goalB]);
    }));
  });
  b.GRUPOS[0]=['','GRUPO 1',...blanks(groupHeaders.length-2),'Clasif','Ranking Jugadores'];
  b.Calendario=[['CALENDARIO · FASE DE GRUPOS'],[schedule.length+' partidos · '+new Set(schedule.map(r=>r[0])).size+' días de juego'],b.Calendario[2],...schedule.sort((a,c)=>(a[0].split('/').reverse().join('')+a[2]).localeCompare(c[0].split('/').reverse().join('')+c[2]))];
  const rounds=Math.ceil(Math.log2(n)),header=b['Eliminación Simple'][2];
  b['Eliminación Simple']=[['ELIMINACIÓN SIMPLE']];
  for(let r=1;r<=rounds;r++){
    const count=2**(rounds-r);
    b['Eliminación Simple'].push([roundNameFor(count,r).toUpperCase()],[...header]);
    for(let i=0;i<count;i++){
      const bye=r===1&&i<2**rounds-n;
      const position=Math.floor((i-(r===1?2**rounds-n:0))/totalGroups);
      const when=bye?['','']:planned?planned(r,position):slot(s,days+r-1,position);
      b['Eliminación Simple'].push([String(r),String(i+1),'','','','','','','','','','','',...when]);
    }
  }
  b.RankingFinal=b.RankingFinal.slice(0,2);b.RankingFinal[0][27]=String(rounds);b.RankingFinal[1][27]='';
  groups(b);
  if(s.overrides){
    for(const m of matches(b)){
      const change=s.overrides[m.stage+m.index];
      if(change)reschedule(b,m,change.date,change.time);
    }
  }
}

export function reschedule(b:Book,m:Match,iso:string,time:string){
  const date=dateText(iso);
  if(!date||!validHour(time))throw Error('Revisa la fecha y hora de '+m.label+'.');
  if(m.stage==='Grupos'){
    const r=b.RESULTADOS[m.index];
    const i=b.FIXTURE_GRUPOS.findIndex(f=>f[0]===r[0]&&f[1]===r[1]);
    if(i<1)throw Error('Falta la programación de '+m.label+'.');
    const row=b.FIXTURE_GRUPOS[i].slice();row[6]=date;row[7]=time;
    apply(b,{section:'FIXTURE_GRUPOS',index:i,row});
  }else{
    const row=b['Eliminación Simple'][m.index];row[13]=date;row[14]=time;
  }
}
export function matches(b:Book):Match[]{
  const out:Match[]=[];
  const disqualified=excluded(b);
  const elimination=b['Eliminación Simple'],max=Math.max(1,...elimination.map(r=>+r[0]||0));
  const fixtures=new Map(b.FIXTURE_GRUPOS.map(r=>[r[0]+'-'+r[1],r]));
  for(const [stage,rows] of [['Grupos',b.RESULTADOS],['Eliminación',elimination]] as const){
    const group=stage==='Grupos';
    rows.forEach((raw,index)=>{
      const r=group?effective(raw,disqualified):raw;
      if(!Number(r[0])||r[2]==='BYE'||r[6]==='BYE')return;
      const f=fixtures.get(r[0]+'-'+r[1]);
      const scores=[r[group?3:4]||'',r[group?7:8]||''];
      const absent=group?groupAbsent(r):absentSide(r);
      if(absent)scores.fill('');
      out.push({stage,index,runs:group&&!absent?[r[16]||'',r[17]||'']:['',''],label:(group?'Grupo '+r[0]:roundNameFor(2**(max-Number(r[0])),+r[0]))+' · '+r[1],
        home:r[2],away:r[6],scores,goals:group?r.slice(12,14):r.slice(11,13),
        points:[[scores[0],r[group?4:3]||''],[scores[1],r[group?8:7]||'']],
        date:(group?f?.[6]:r[13])||'',time:(group?f?.[7]:r[14])||'',
        done:!!absent||scores.every(Boolean),blocked:!r[2]||!r[6],absent,automatic:r!==raw});
    });
  }
  return out;
}
export function result(b:Book,x:Result){
  validateResult(x,2);
  const match=matches(b).find(m=>m.index===x.index&&m.stage===x.stage);
  if(!match)throw Error('No se encontró el partido.');
  if(!x.clear&&(!x.runs||JSON.stringify(x.runs)===JSON.stringify(match.runs))&&x.absent===match.absent&&JSON.stringify(x.points)===JSON.stringify(match.points)&&(x.date!==toISO(match.date)||x.time!==time24(match.time))){
    reschedule(b,match,x.date,x.time);return;
  }
  if(match.automatic)throw Error('Corrige las ausencias que originaron el W.O. general.');
  const group=x.stage==='Grupos',section=group?'RESULTADOS':'Eliminación Simple';
  const row=[...b[section][x.index]];
  const absent=x.clear?'':x.absent;
  if(!['','A','B','AB'].includes(absent))throw Error('Ausencia no válida.');
  const [a,c]=x.clear||absent?[['',''],['','']]:x.points;
  const played=!!(a[0]||a[1]||c[0]||c[1]||absent);
  if(match.blocked&&played)throw Error('Antes deben definirse los participantes.');
  if(!x.clear&&match.done&&!played)throw Error('Usa Anular marcador para retirar el resultado.');
  if(!x.clear&&!x.absent&&played&&(!a[0]||!c[0]||!+a[1]||!+c[1]))throw Error('Indica carambolas y entradas de los dos participantes.');
  const date=dateText(x.date);
  if(!group&&played&&!absent&&+a[0]*(+row[12]||1)===+c[0]*(+row[11]||1)&&+a[0]*+c[1]===+c[0]*+a[1])throw Error('El partido está empatado. Completa el desempate para avanzar.');
  if(group){
    const f=b.FIXTURE_GRUPOS.findIndex(r=>r[0]===row[0]&&r[1]===row[1]);
    if(f>=1&&(x.date!==toISO(match.date)||x.time!==time24(match.time))){
      const fixture=[...b.FIXTURE_GRUPOS[f]];
      fixture[6]=date;fixture[7]=x.time;
      apply(b,{section:'FIXTURE_GRUPOS',index:f,row:fixture});
    }
    if(x.runs!==undefined&&(!Array.isArray(x.runs)||x.runs.length!==2||x.runs.some(v=>typeof v!=='string')))throw Error('Revisa las series.');
    if(x.runs||row.length>16){
      row[16]=x.clear||absent?'':x.runs?.[0]??row[16]??'';
      row[17]=x.clear||absent?'':x.runs?.[1]??row[17]??'';
    }
    row[3]=a[0];row[4]=a[1];row[7]=c[0];row[8]=c[1];row[11]=x.clear?'':x.absent;
  }else{
    row[3]=a[1];row[4]=a[0];row[7]=c[1];row[8]=c[0];
    if(absent)row[15]=absent;
    else if(absentSide(row))row.splice(15,1);
    if(x.date!==toISO(match.date))row[13]=date;
    if(x.time!==time24(match.time))row[14]=x.time;
  }
  apply(b,{section,index:x.index,row});
}
export function champion(b:Book){const win=b['Eliminación Simple'].filter(r=>Number(r[0])>0).at(-1)?.[10];return win&&win!=='BYE'?win:'';}
export function podium(b:Book){return (b.RankingFinal[2]?.[1]?b.RankingFinal:b.RankingGrupos).slice(2).filter(r=>r[1]).map(r=>[r[1],b.RankingFinal[2]?.[1]?r[3]:r[12]||r[5]+' pts · '+(r[10]||'—')+(r[14]?' · '+r[14]:'')]);}
export function sync(b:Book){
  if(manual(b))return;
  const out=excluded(b);
  if(b.RESULTADOS.slice(1).some(r=>effective(r,out)[10]==='SIN JUGAR')&&b['Eliminación Simple'].some(r=>Number(r[0])&&settled(r)))throw Error('Anula primero los resultados de eliminación que dependen de este partido.');
}
