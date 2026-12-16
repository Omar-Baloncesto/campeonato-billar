import {pendingGoals} from './metas';
import {orderStandings,validateRuns} from './clasificacion';
import {change,numbers,rename,type Book,type Edit} from './gestion-model';
import {blanks,manual} from './competencia';
import {absentSide,groupAbsent,settled,effective,excluded} from './wo';
const fmt=(v:number)=>v.toFixed(3).replace('.',',');
const pct=(v:number)=>(100*v).toFixed(1).replace('.',',')+'%';
const ratio=(n:string,d:string)=>n!==''&&n!=null&&d!==''&&d!=null?fmt(+d?+n/+d:0):'';
const has=(row:string[],...cols:number[])=>cols.every(i=>!!row[i]);
const real=(n:string)=>!!n&&n!=='BYE';
const numeric=(r:string[])=>Number(r[0])>0;
function byPlayer(rows:string[][]){
  const map=new Map<string,string[][]>();
  for(const r of rows)for(const name of [r[2],r[6]])if(real(name)){
    const games=map.get(name)??[];
    games.push(r);map.set(name,games);
  }
  return map;
}

// Recalcular las tablas al abrir ediciones anteriores, sin reescribir resultados ni el cuadro.
export function refreshStandings(book:Book){
  if(!book?.GRUPOS?.[1]||!book.RankingGrupos?.[1])return;
  const copy={...book,RESULTADOS:book.RESULTADOS.map(r=>r.slice())};
  groups(copy,true);
}

export function groups(book:Book,tablesOnly=false){
  const out=excluded(book);
  const results=book.RESULTADOS.slice(1).filter(numeric).map(r=>effective(r,out));
  for(const r of results){
    const wo=groupAbsent(r);
    if(wo){
      r[11]=wo;
      for(const col of [3,4,5,7,8,9,14,15])r[col]='';
      if(r.length>16)r[16]=r[17]='';
      r[10]='W.O.';
      continue;
    }
    r[5]=ratio(r[3],r[4]);r[9]=ratio(r[7],r[8]);
    const [a,b]=[+r[12]||1,+r[13]||1], diff=+r[3]*b- +r[7]*a;
    r[10]=!has(r,3,7)?'SIN JUGAR':diff>0?r[2]:diff<0?r[6]:'EMPATE';
    r[14]=r[3]?pct(+r[3]/a):'';r[15]=r[7]?pct(+r[7]/b):'';
  }
  const ready=results.length>0&&results.every(r=>groupAbsent(r)||has(r,3,7));
  const table=book.GRUPOS;
  const slots=table[1].filter(c=>/^CA P\d+$/i.test(c)).length||4;
  const totalCA=2+slots,totalCR=3+slots*2,ptsStart=totalCR+2,totalPts=ptsStart+slots,rank=totalPts+5;
  const gamesByName=byPlayer(results),players=new Map(book.JUGADORES.slice(1).map(p=>[p[1],p]));
  const stats=table.filter(numeric).map(row=>{
    const name=row[1], player=players.get(name);
    const games=gamesByName.get(name)||[];
    if(games.length>slots)throw Error('El calendario supera los partidos previstos para '+name+'. Revisa los cruces.');
    let made=0,against=0,adv=0,pts=0,car=0,entries=0;
    const runs:number[]=[];
    let played=0,missed=false,missingRuns=false;
    for(let i=0;i<slots;i++){
      const r=games[i],a=r?.[2]===name;
      const x=r?.[a?3:7]||'', y=r?.[a?7:3]||'';
      row[2+i]=x;row[totalCA+1+i]=y;
      made+=+x;against+=+y;
      const gap=r?+x/(+r[a?12:13]||1)- +y/(+r[a?13:12]||1):0;
      adv+=gap;
      const wo=r&&groupAbsent(r);
      row[ptsStart+i]=wo?(wo===(a?'B':'A')?'2':'0'):x&&y?(gap>0?'2':gap<0?'0':'1'):'';
      pts+=+row[ptsStart+i];
      if(wo&&wo.includes(a?'A':'B'))missed=true;
      if(r&&!wo&&x&&y){
        played++;
        const turns=+r[a?4:8];
        if(turns>0){car+=+x;entries+=turns;}
        const series=r[a?16:17];
        if(series)runs.push(...series.split(',').map(Number));
        else if(+x>0)missingRuns=true;
      }
    }
    const count=games.length||1;
    row[totalCA]=String(made);row[totalCR]=String(against);row[totalCR+1]=fmt(adv);
    row[totalPts]=String(pts);row[totalPts+1]=fmt(pts/count);row[totalPts+2]=fmt(adv/count);
    const reason=out.has(name)?'W.O. general':ready&&missed&&!played?'Sin partida jugada':'';
    runs.sort((a,b)=>b-a);
    return {reason,tie:'',runs,missingRuns,played,row,name,category:player?.[3]||'',group:player?.[2]||'',made,car,entries,adv,pts,pp:pts/count,ap:adv/count,order:0};
  });
  const byGroup=new Map<string,typeof stats>();
  for(const p of stats){
    const group=byGroup.get(p.group)??[];
    group.push(p);byGroup.set(p.group,group);
  }
  for(const block of byGroup.values())orderStandings(block);
  orderStandings(stats,true);
  const extra=['Series','Estado','Jugados','Desempate'];
  if(book.RankingGrupos[1].length<11)book.RankingGrupos[1]=['Ranking','Jugador','Categoría','Grupo','Puesto','Puntos','Pts x Partido','Ventaja x Partido','Carambolas','Entradas','Promedio'];
  book.RankingGrupos[1].splice(11,4,...extra);
  book.RankingGrupos.length=2;
  table[0].splice(rank+2,6,'Promedio','Entradas',...extra);
  stats.forEach((p,i)=>{
    const details=[p.runs.join(', '),p.reason,String(p.played),p.tie];
    const avg=p.entries?fmt(p.car/p.entries):'';
    p.row[totalPts+3]=String(p.order);
    while(p.row.length<rank+2)p.row.push('');
    p.row.splice(rank+2,6,avg,String(p.entries),...details);
    p.row[totalPts+4]=String(i+1);
    const row=table[i+1];while(row.length<rank)row.push('');
    row[rank]=String(i+1);row[rank+1]=p.name;
    book.RankingGrupos[i+2]=[String(i+1),p.name,p.category,p.group,String(p.order),String(p.pts),
      fmt(p.pp),fmt(p.ap),String(p.car),String(p.entries),avg,...details];
  });
  if(tablesOnly)return;
  // Una fase ya jugada conserva el sorteo. Nunca reasignar un marcador a otra persona.
  const bracket=book['Eliminación Simple'].filter(numeric);
  if(!manual(book)){
    if(bracket.some(settled)){
      if(!ready)throw Error('Anula primero los resultados de eliminación para reabrir la fase de grupos.');
      return;
    }
    const eligible=stats.filter(p=>!p.reason);
    const first=bracket.filter(r=>r[0]==='1');
    first.forEach((r,i)=>{
      const a=ready?eligible[i]?.name||'BYE':'',b=ready?eligible[first.length*2-1-i]?.name||'BYE':first.length*2-i>stats.length?'BYE':'';
      r[2]=a;r[6]=b;
    });
    book.RankingFinal.length=2;
    if(ready)eligible.forEach((p,i)=>book.RankingFinal.push([...blanks(15),p.name,...blanks(10),String(i+1)]));
    knockout(book);
    return;
  }
  if(!bracket.some(settled) && stats.length){
    const first=bracket.filter(r=>r[0]==='1');
    const eligible=stats.filter(p=>!p.reason);
    first.forEach((r,i)=>{r[2]=eligible[i]?.name||'BYE';r[6]=eligible[2*first.length-1-i]?.name||'BYE';});
    knockout(book);
  }
}

export function knockout(book:Book,edited?:string[],before?:string[]){
  const all=book['Eliminación Simple'].filter(numeric);
  const max=Math.max(...all.map(r=>+r[0]));
  if(max>all.length)throw Error('Revisa el número de ronda.');
  const roster=book['Base de Datos'].slice(2).filter(r=>r[1]);
  const goals=new Map(roster.map(p=>[p[1],p[4]]));
  let previous:string[][]=[];
  for(let round=1;round<=max;round++){
    const matches=all.filter(r=>+r[0]===round);
    matches.forEach((r,i)=>{
      if(round>1){
        const advance=(p:string[])=>p?.[10]||(p&&(absentSide(p)==='AB'||p[2]==='BYE'&&p[6]==='BYE')?'BYE':'');
        const left=advance(previous[i]),right=advance(previous[previous.length-i-1]);
        if((r[2]!==left||r[6]!==right)&&settled(r))throw Error('El cambio altera un cruce ya resuelto. Primero anula el resultado de la ronda posterior.');
        r[2]=left;r[6]=right;
      }
      const absent=absentSide(r);
      if(absent){
        if(!real(r[2])||!real(r[6]))throw Error('El W.O. requiere dos participantes definidos.');
        for(const col of [3,4,5,7,8,9])r[col]='';
      }else if(edited===r){
        if(before?.[3]!==r[3]||before?.[4]!==r[4])r[5]=ratio(r[4],r[3]);
        if(before?.[7]!==r[7]||before?.[8]!==r[8])r[9]=ratio(r[8],r[7]);
      }
      if(!settled(r)||!r[11])r[11]=goals.get(r[2])||'';
      if(!settled(r)||!r[12])r[12]=goals.get(r[6])||'';
      const gap=(+r[11]&&+r[12]?+r[4]*+r[12]- +r[8]*+r[11]:+r[4]- +r[8])||+r[4]*+r[7]- +r[8]*+r[3];
      r[10]=!r[2]||!r[6]||(!real(r[2])&&!real(r[6]))?'':r[6]==='BYE'?r[2]:r[2]==='BYE'?r[6]:
        absent==='AB'?'':absent==='A'?r[6]:absent==='B'?r[2]:!has(r,4,8)?'':gap>=0?r[2]:r[6];
    });
    previous=matches;
  }
  const final=previous[0]?.[10];
  const ranking=book.RankingFinal;
  const gamesByName=byPlayer(all),seeds=new Map(ranking.map((r,i)=>[r[15],i]));
  const labels=['Final','Semifinal','Cuartos de final','Octavos de final','Dieciseisavos de final','Treintaidosavos de final'];
  const ranked=roster.map(p=>{
    const name=p[1],games=gamesByName.get(name)||[];
    const round=Math.max(0,...games.map(r=>+r[0]));
    let car=0,entries=0,metas=0,played=0,wins=0,walkovers=0;
    for(const r of games){
      if(absentSide(r)){walkovers++;if(r[10]===name)wins++;continue;}
      if(!real(r[2])||!real(r[6])||!(+r[3]>0&&+r[7]>0))continue;
      played++;if(r[10]===name)wins++;
      const a=r[2]===name;
      car+=+r[a?4:8];entries+=+r[a?3:7];metas+=+r[a?11:12];
    }
    const active=wins===played+walkovers;
    const label=final===name?'CAMPEÓN':active?'EN JUEGO':round===max&&!final?'Final · doble W.O.':round===max?'SUBCAMPEÓN':labels[max-round]||'Ronda '+round;
    const order=final===name?max+1:round+(active ? 0.5 : 0);
    const seed=seeds.get(name)??-1;
    return {name,category:p[2],label,order,car,entries,played,wins,round,seed,walkovers,avg:entries?car/entries:0,performance:metas?car/metas:0};
  }).filter(p=>p.round).sort((a,b)=>b.order-a.order||b.performance-a.performance||b.avg-a.avg||a.seed-b.seed);
  ranked.forEach((p,i)=>{
    const r=ranking[i+2]??=[];
    const noStats=p.walkovers>0&&!p.played;
    r.splice(0,9,String(i+1),p.name,p.category,p.label,noStats?'':pct(p.performance),noStats?'':fmt(p.avg),String(p.played),String(p.car),String(p.entries));
    if(p.seed>=2)ranking[p.seed].splice(16,10,p.category,p.label,...[p.performance,p.avg,p.played,p.car,p.entries,p.order,p.round,p.wins].map(n=>String(+n.toPrecision(10)).replace('.',',')));
    if(noStats&&p.seed>=2)ranking[p.seed][18]=ranking[p.seed][19]='';
  });
  if(ranking[1]) ranking[1][27]=final||'';
}
export function apply(book:Book,edit:Edit){
  const {section:s,index:i}=edit;
  const priorOut=s==='RESULTADOS'&&book.RESULTADOS[i]&&groupAbsent(book.RESULTADOS[i])?excluded(book):null;
  const before=change(book,edit),r=book[s][i];
  if((s==='JUGADORES'&&i>0)||(s==='Base de Datos'&&i>1)){
    if(before[1]&&!r[1])throw Error('Conserva el historial y cambia el campo Activo a NO.');
    if(book[s].some((t,k)=>k!==i&&t[1]===r[1]))throw Error('El jugador ya está registrado.');
    rename(book,before[1],r[1]);
    if(s==='Base de Datos'){
      numbers(r,[4]);if(!+r[4])throw Error('Indica una meta mayor que cero.');
      const p=book.JUGADORES.find(t=>t[1]===r[1]);
      if(p){p[3]=r[2];p[5]=r[3];}
      if(before[4]!==r[4]&&before[1]){
        pendingGoals(book,new Map([[r[1],r[4]]]));
      }
    }else{
      const p=book['Base de Datos'].find(t=>t[1]===r[1]);
      if(p){p[2]=r[3];p[3]=r[5];}
    }
  }
  if(s==='RESULTADOS'&&i>0){
    if(!r.length)throw Error('Para anular el marcador, borra las carambolas y entradas de ambos jugadores.');
    if(r.length){
      const wo=(r[11]||'').toUpperCase().replace(/[.\s]/g,'');
      if(['A','B','AB','BA'].includes(wo)){
        r[3]=r[4]=r[7]=r[8]='';r[11]=wo==='BA'?'AB':wo;
      }else if(wo==='SI'&&before[11]==='SI'){
        for(const j of [3,4,7,8,11])r[j]=before[j];
      }else if(wo)throw Error('En W.O. indica si faltó A, B o ambos (AB).');
      else if(before[11]==='SI'&&[3,4,7,8].every(j=>r[j]===before[j]))r[3]=r[4]=r[7]=r[8]='';
      if(before.length&&[0,1,2,6].some(j=>before[j]!==r[j]))throw Error('Cambia los participantes desde Programación de grupos.');
      if(!wo)validateRuns(r);
      if(!wo&&[4,8].some(j=>r[j]&&+r[j]===0))throw Error('Las entradas deben ser positivas salvo en W.O.');
      numbers(r,[0,1,3,4,7,8,12,13]);
      if(!has(r,0,1,2,6,12,13)||r[2]===r[6]||!+r[12]||!+r[13])throw Error('Revisa los jugadores, el partido y las dos metas.');
      if([3,4,7,8].some(c=>r[c])&&!has(r,3,7))throw Error('Indica las carambolas de ambos jugadores. El promedio requiere las entradas.');
    }
    if(priorOut||(!r[3]&&!r[7]&&(before[3]||before[7]))){
      // Al anular una ausencia pueden reabrirse también los W.O. automáticos.
      const roster=book['Base de Datos'].slice(2);
      pendingGoals(book,new Map(roster.map(p=>[p[1],p[4]])),match=>
        match===r||!!priorOut&&(priorOut.has(match[2])||priorOut.has(match[6])));
    }
    groups(book);
  }
  if(s==='Eliminación Simple'&&numeric(before.length?before:r)){
    if(!r.length)throw Error('Para anular un resultado, vacía carambolas y entradas de los dos jugadores.');
    if(r[15]&&!absentSide(r))throw Error('En W.O. indica A, B o AB según quién faltó.');
    if(absentSide(r)&&[3,4,7,8].some(c=>r[c]))throw Error('El W.O. se guarda sin carambolas ni entradas. Usa Registrar o Editar en el panel del campeonato.');
    // Una reprogramación debe conservar los marcadores históricos importados con cero entradas.
    const scoreChanged=[3,4,7,8].some(c=>before[c]!==r[c]);
    if(scoreChanged&&!absentSide(r)&&[3,7].some(c=>r[c]&&+r[c]===0))throw Error('Las entradas deben ser positivas. Para una ausencia, selecciona W.O. en Tipo de resultado.');
    numbers(r,[0,1,3,4,7,8]);
    if(before.length&&[0,1,2,6].some(j=>before[j]!==r[j]))throw Error('El cuadro determina los participantes y la ronda.');
    if([3,4,7,8].some(c=>r[c])&&(!has(r,3,4,7,8)||!real(r[2])||!real(r[6])))throw Error('Comprueba los participantes, carambolas y entradas.');
    if(!+r[0]||!+r[1])throw Error('Falta el número de ronda o de partido.');
    knockout(book,r,before);
  }
  if(s==='FIXTURE_GRUPOS'&&i>0){
    numbers(r,[0,1,3,5,8]);
    const match=before.length?book.RESULTADOS.find(t=>t[0]===before[0]&&t[1]===before[1]):undefined;
    if(match&&(r[2]!==match[2]||r[4]!==match[6])&&(match[3]||match[7]||groupAbsent(match)))throw Error('El partido ya tiene resultados. Conserva sus participantes.');
    const cal=book.Calendario.find(t=>t[3]==='Grupo '+before[0]&&t[4]===before[1]);
    if(!r.length){
      if(match)match.length=0;
      if(cal)cal.length=0;
      groups(book);return;
    }
    if(!+r[0]||!+r[1]||!+r[3]||!+r[5]||!has(r,2,4)||r[2]===r[4])throw Error('Indica grupo, partido, dos jugadores y sus metas.');
    if(book.FIXTURE_GRUPOS.some((t,k)=>k!==i&&t[0]===r[0]&&t[1]===r[1])||
      book.RESULTADOS.some(t=>t!==match&&t[0]===r[0]&&t[1]===r[1]))throw Error('Ya existe ese número de partido en el grupo.');
    let day=cal?.[1]||'';
    if(r[6]!==before[6]){
      day='';
      if(r[6]){
        const [d,m,y]=r[6].split('/').map(Number);
        const date=new Date(Date.UTC(y,m-1,d));
        if(date.getUTCFullYear()!==y||date.getUTCMonth()!==m-1||date.getUTCDate()!==d)throw Error('Usa una fecha válida en formato día/mes/año.');
        day=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'][date.getUTCDay()];
      }
    }
    const next=[r[6]||'',day,r[7]===before[7]&&cal?cal[2]:r[7]||'','Grupo '+r[0],r[1],r[2],r[3],r[4],r[5]];
    if(cal)cal.splice(0,9,...next);else book.Calendario.push(next);
    if(!match||[0,1,2,3,4,5].some(c=>r[c]!==before[c])){
      const result=match||Array(16).fill('');
      if(!match)book.RESULTADOS.push(result);
      [result[0],result[1],result[2],result[12],result[6],result[13]]=r;
      groups(book);
    }
  }
}
