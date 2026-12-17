// Ejecutar con node --test tests/competencia.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const require=createRequire(import.meta.url);
require.extensions['.ts']=(mod,path)=>mod._compile(ts.transpileModule(readFileSync(path,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
}).outputText,path);
const {start,matches,result,sync,podium,champion}=require('../app/lib/formato.ts');
const {toISO,normalizeRows}=require('../app/lib/competencia.ts');
const {sections}=require('../app/lib/gestion-model.ts');
const ball=false;
for(const mode of ['Individual','Parejas'])for(const n of [2,3,4,5,6,7,9,11,22,32,64,65,101]){
  test(mode+' · '+n+' inscripciones',()=>{
    const b=Object.fromEntries(Object.keys(sections).map(k=>[k,Array.from({length:4},()=>[])]));
    const setup={mode,title:'Copa',start:'2027-01-01',time:'16:30',duration:75,days:7,limit:30,seconds:40,legs:2,size:4,
      teams:Array.from({length:n},(_,i)=>({name:'Equipo '+i,partner:mode==='Parejas'?'Otro '+i:'',goal:20,city:'',category:'Primera',players:'7 Nombre '+i,color:'#222222'}))};
    assert.throws(()=>start(structuredClone(b),{...setup,teams:[setup.teams[0],...setup.teams]},'test'));
    start(b,setup,'test');
    normalizeRows(b);
    function score(m,a='12',c='6',clear=false){
      result(b,{stage:m.stage,index:m.index,date:toISO(m.date),time:m.time,points:ball?[[a,'2','3','2',''],[c,'2','3','2','']]:[[a,'3'],[c,'3']],absent:'',clear});
      normalizeRows(b);sync(b);
    }
    const first=matches(b)[0];
    score(first);score(first,'3','7');assert.ok(matches(b)[0].done);
    score(first,'','',true);assert.ok(!matches(b)[0].done);
    for(let i=0;i<matches(b).length;i++){
      const next=matches(b).find(v=>!v.done&&!v.blocked);
      assert.ok(next);score(next);
    }
    assert.ok(matches(b).every(v=>v.done));assert.ok(champion(b));assert.equal(podium(b).length,n);
    const final=matches(b).at(-1),old=champion(b);
    score(final,'2','7');assert.notEqual(champion(b),old);
    assert.throws(()=>score(matches(b).at(-2),'1','6',true));
    start(b,setup,'again');assert.ok(!champion(b));
  });
}

const {balanced,bucketsFor,suggested}=require('../app/lib/distribucion.ts');
const {parseGroupStandings,parseGlobalRanking,parseFixture}=require('../app/lib/parsers.ts');
const {groups}=require('../app/lib/recalcular.ts');
const blank=()=>Object.fromEntries(Object.keys(sections).map(k=>[k,Array.from({length:4},()=>[])]));
const setup=(n,count,mode='Individual')=>({mode,title:'Prueba',start:'2027-01-01',time:'17:00',days:1,duration:60,size:4,limit:30,seconds:40,groupCount:count,
  teams:Array.from({length:n},(_,i)=>({name:'Persona '+i,partner:mode==='Parejas'?'Socio '+i:'',goal:20,city:'',category:'Primera',players:''}))});
test('Reparto automático sin omisiones ni grupos solitarios',()=>{
  for(let n=2;n<170;n++)for(let count=1;count<=Math.floor(n/2);count++){
    const s=setup(n,count);
    const buckets=bucketsFor(s);
    const counts=buckets.map(g=>g.length);
    assert.ok(Math.min(...counts)>=2&&Math.max(...counts)-Math.min(...counts)<=1);
    assert.equal(new Set(buckets.flat()).size,n);
  }
  for(const [n,c,expected] of [[22,5,[5,5,4,4,4]],[17,4,[5,4,4,4]],[11,3,[4,4,3]],[7,3,[3,2,2]]]){
    const s=setup(n,c,'Parejas');s.assignment=balanced(n,c,true);
    assert.deepEqual(bucketsFor(s).map(g=>g.length),expected);
  }
  assert.equal(suggested(22,4),5);
});
for(const mode of ['Individual','Parejas'])test(mode+' · manual, 2 y 8, promedios completos y corrección',()=>{
  const s=setup(10,2,mode),b=blank();
  s.assignment=[2,2,1,2,2,2,1,2,2,2];
  if(mode==='Parejas')s.reserve='Suplente de prueba';
  start(b,s,'test');normalizeRows(b);
  assert.deepEqual(b.JUGADORES.slice(1).map(r=>+r[2]),s.assignment);
  assert.equal(b.__torneo[0][4],s.reserve||'');
  const games=matches(b).filter(m=>m.stage==='Grupos');
  assert.equal(games.length,29);
  assert.equal(new Set(games.map(m=>[m.home,m.away].sort().join('|'))).size,29);
  assert.ok(!JSON.stringify(games).includes('Suplente de prueba'));
  for(const m of games){
    const r=b.RESULTADOS[m.index];r[3]='12';r[4]='20';r[7]='12';r[8]='20';
  }
  groups(b);
  const parsed=parseGroupStandings(b.GRUPOS);
  assert.deepEqual(parsed.map(g=>g.standings.length),[2,8]);
  for(const t of parsed[1].standings){
    assert.equal(t.totalCA,84);assert.equal(t.totalCR,84);assert.equal(t.totalPts,7);assert.equal(t.played,7);
  }
  assert.equal(parseGlobalRanking(b.GRUPOS).length,10);
  const m=games.at(-1);
  result(b,{stage:m.stage,index:m.index,points:[['20','20'],['12','20']],date:toISO(m.date),time:m.time,absent:''});
  const row=parseGroupStandings(b.GRUPOS)[1].standings.find(t=>t.player===m.home);
  assert.equal(row.totalCA,92);assert.equal(row.totalPts,8);
  assert.equal(matches(b).filter(x=>x.stage==='Eliminación'&&!x.blocked).length>0,true);
});
test('No perder inscripciones ni repetir suplente ni dejar grupos sin rival',()=>{
  const s=setup(6,2,'Parejas');
  for(const assignment of [[1,1],[1,1,1,1,1,2],[1,1,1,2,0,2],[1,1,1,2,3,2],[1,1,1,1,1,1]])assert.throws(()=>start(blank(),{...s,assignment},'bad'));
  assert.throws(()=>start(blank(),{...s,reserve:'Persona 0'},'bad'));
  assert.throws(()=>start(blank(),{...s,groupCount:4},'bad'));
});
test('Más de 300 inscritos, 400 cruces y diez rondas',()=>{
  const b=blank();
  start(b,setup(1025,256),'large');normalizeRows(b);
  assert.equal(parseGroupStandings(b.GRUPOS).length,256);
  assert.equal(parseFixture(b.FIXTURE_GRUPOS).length,1540);
  assert.equal(matches(b).length,1540+1024);
  assert.equal(parseGlobalRanking(b.GRUPOS).length,1025);
});

const {parseElimination,parseRankingFinal}=require('../app/lib/parsers.ts');
const {tournamentAverage}=require('../app/lib/wo.ts');
function score(b,m,absent='',clear=false){
  result(b,{stage:m.stage,index:m.index,date:toISO(m.date),time:m.time,absent,clear,
    points:absent?[['1','0'],['0','0']]:[['12','20'],['7','20']]});
  normalizeRows(b);sync(b);
}
for(const mode of ['Individual','Parejas'])for(const side of ['A','B']){
  test(mode+' · eliminación por W.O. de '+side+' sin promedio asignado',()=>{
    const b=blank();start(b,setup(4,1,mode),'test');normalizeRows(b);
    const pending=matches(b).at(-1);
    assert.throws(()=>score(structuredClone(b),pending,side),/definirse/);
    for(const m of matches(b).filter(m=>m.stage==='Grupos'))score(b,m);
    const [first,second]=matches(b).filter(m=>m.stage==='Eliminación');
    const winner=side==='A'?first.away:first.home;
    const loser=side==='A'?first.home:first.away;
    const avg=tournamentAverage(b,winner,-1);
    assert.ok(avg>0);
    assert.throws(()=>score(structuredClone(b),first,'C'),/no válida/);
    score(b,first,side);
    const rows=b['Eliminación Simple'];
    assert.equal(rows[first.index][10],winner);
    assert.equal(rows[first.index][15],side);
    assert.ok([3,4,5,7,8,9].every(c=>rows[first.index][c]===''));
    assert.equal(parseElimination(rows)[0].status,'walkover');
    assert.equal(parseElimination(rows)[0].averageA,null);
    assert.equal(tournamentAverage(b,winner,-1),avg);
    const rank=n=>b.RankingFinal.find(r=>r[1]===n);
    assert.equal(rank(loser)[3],'Semifinal');assert.equal(rank(winner)[3],'EN JUEGO');
    assert.deepEqual(rank(winner).slice(4,9),['','','0','0','0']);
    assert.equal(matches(b).at(-1).home,winner);
    const state=structuredClone(b);
    score(b,first,side);assert.deepEqual(b,state);
    score(b,first,'',true);
    assert.equal(matches(b).at(-1).home,'');assert.equal(rows[first.index][10],'');
    score(b,first);
    assert.equal(rows[first.index][5],'0,600');
    score(b,first,side);score(b,second);
    const final=matches(b).at(-1),prior=rank(final.away).slice(4,9);
    score(b,final,'A');
    assert.equal(champion(b),final.away);
    assert.deepEqual(rank(final.away).slice(4,9),prior);
    assert.equal(rank(final.home)[3],'SUBCAMPEÓN');
    assert.throws(()=>score(structuredClone(b),first,'',true),/ronda posterior/);
    assert.throws(()=>score(structuredClone(b),matches(b)[0],'',true),/anula/i);
    score(b,final,'B');
    assert.equal(champion(b),final.home);
    score(b,final,'',true);assert.equal(champion(b),'');
    score(b,final);assert.equal(champion(b),final.home);
  });
}
test('Un pase libre no es un W.O. y el promedio sin entradas queda vacío',()=>{
  const b=blank();start(b,setup(3,1),'test');normalizeRows(b);
  for(const m of matches(b).filter(m=>m.stage==='Grupos')){
    score(b,m,m.home==='Persona 0'?'B':m.away==='Persona 0'?'A':'');
  }
  const rows=b['Eliminación Simple'];
  const free=parseElimination(rows).find(m=>m.isBye);
  assert.ok(free);assert.equal(matches(b).length,5);
  assert.equal(tournamentAverage(b,free.winner,-1),null);
  const first=matches(b).find(m=>m.stage==='Eliminación');
  score(b,first,'B');const final=matches(b).at(-1);score(b,final,final.home===free.winner?'B':'A');
  assert.equal(champion(b),free.winner);
  assert.equal(tournamentAverage(b,champion(b),-1),null);
  assert.ok(parseElimination(rows).filter(m=>!m.isBye).every(m=>m.status==='walkover'&&m.averageA===null&&m.averageB===null));
  b.RankingFinal[1]=['Ranking','Jugador','Categoría','Hasta dónde llegó','% de su objetivo','Promedio','Partidas','Carambolas','Entradas'];
  assert.equal(parseRankingFinal(b.RankingFinal)[0].average,null);
});

const {parseResults}=require('../app/lib/parsers.ts');
for(const mode of ['Individual','Parejas'])for(const wo of ['A','B','AB']){
  test(mode+' · grupos, W.O. '+wo+' y corrección sin reiniciar eliminación',()=>{
    const b=blank();start(b,setup(2,1,mode),'wo');normalizeRows(b);
    const m=matches(b)[0];score(b,m,wo);
    const r=parseResults(b.RESULTADOS)[0];
    assert.equal(r.winner,wo==='AB'?'':wo==='A'?m.away:m.home);
    assert.equal(r.status,'walkover');assert.equal(r.averageA,null);
    for(const p of parseGroupStandings(b.GRUPOS)[0].standings){
      assert.equal(p.totalPts,p.player===r.winner?2:0);
      assert.equal(p.played,1);assert.equal(p.totalCA,0);assert.equal(p.totalCR,0);
      assert.equal(tournamentAverage(b,p.player,-1),null);
    }
    assert(!matches(b).some(game=>game.stage==='Eliminación'));
    if(wo==='AB')assert.equal(champion(b),'');
    score(b,m);
    score(b,matches(b).at(-1));
    const ko=structuredClone(b['Eliminación Simple']);
    score(b,m);score(b,m,'A');score(b,m,'B');score(b,m,'AB');
    assert.deepEqual(b['Eliminación Simple'],ko);
    assert.equal(champion(b),ko.at(-1)[10]);
  });
}
test('Doble ausencia · avance con vacante, dos vacantes y final sin ganador',()=>{
  const b=blank();start(b,setup(4,1),'wo');normalizeRows(b);
  for(const m of matches(b).filter(m=>m.stage==='Grupos'))score(b,m);
  const [left,right,last]=matches(b).filter(m=>m.stage==='Eliminación');
  score(b,left,'AB');assert.equal(champion(b),'');
  score(b,right,'A');assert.equal(champion(b),right.away);
  assert.equal(matches(b).length,8);
  score(b,right,'AB');assert.equal(champion(b),'');
  score(b,left,'A');score(b,right,'B');score(b,last,'AB');
  assert.equal(champion(b),'');assert.equal(matches(b).at(-1).done,true);
  assert.ok(!podium(b).some(r=>r[1].includes('CAMPEÓN')));
  score(b,last);assert.ok(champion(b));
});
test('Fechas inclusivas, días de juego, capacidad, mesas y reprogramación',()=>{
  const b=blank(),s={...setup(10,3),end:'2027-01-13',weekdays:[1,3,5],until:'21:00'};
  assert.throws(()=>start(blank(),{...s,end:s.start},'corto'),/turnos/);
  assert.throws(()=>start(blank(),{...s,weekdays:[]},'sin dias'),/días/);
  start(b,s,'dias');normalizeRows(b);
  const ms=matches(b),used=new Set();
  for(const m of ms){
    const iso=toISO(m.date);
    assert.ok(iso>=s.start&&iso<=s.end&&s.weekdays.includes(new Date(iso).getUTCDay()));
    assert.ok(m.time>=s.time&&m.time<='20:00');
    if(m.stage==='Grupos'){
      const key=m.date+m.time+m.label.split(' · ')[0];
      assert(!used.has(key));used.add(key);
    }
  }
  assert.equal(toISO(ms.at(-1).date),s.end);
  start(b,{...s,overrides:{Grupos1:{date:'2027-01-05',time:'10:30'}}},'editar');
  assert.equal(matches(b)[0].time,'10:30');assert.equal(matches(b)[0].date,'05/01/2027');
  const m=matches(b)[0];score(b,m,'AB');
  result(b,{...matches(b)[0],date:s.start,time:'11:00'});
  assert.equal(matches(b)[0].time,'11:00');assert.equal(matches(b)[0].absent,'AB');
});

test('Art. 42 · reincidencia reversible sin borrar actas ni aportar promedios',()=>{
  const b=blank();start(b,setup(4,1),'repetido');normalizeRows(b);
  const who='Persona 0';
  const [a,c,d]=matches(b).filter(m=>[m.home,m.away].includes(who));
  const missing=m=>m.home===who?'A':'B';
  score(b,d);const acta=b.RESULTADOS[d.index].slice();
  score(b,a,missing(a));score(b,c,missing(c));
  assert.equal(matches(b)[d.index-1].automatic,true);
  assert.equal(tournamentAverage(b,who,-1),null);
  for(const m of matches(b).filter(m=>m.stage==='Grupos'&&!m.done))score(b,m);
  assert(!matches(b).some(m=>m.stage==='Eliminación'&&[m.home,m.away].includes(who)));
  assert.deepEqual(b.RESULTADOS[d.index],acta);
  score(b,c);
  assert.ok(tournamentAverage(b,who,-1)>0);
  assert.deepEqual(b.RESULTADOS[d.index],acta);
  assert.ok(matches(b).some(m=>m.stage==='Eliminación'&&[m.home,m.away].includes(who)));
});

const {orderStandings}=require('../app/lib/clasificacion.ts');
const {groupAverage,excluded}=require('../app/lib/wo.ts');
const {refreshStandings}=require('../app/lib/recalcular.ts');
function record(b,m,points,runs=['','']){
  result(b,{stage:m.stage,index:m.index,date:toISO(m.date),time:m.time,absent:'',points,runs});
  normalizeRows(b);sync(b);
}
for(const mode of ['Individual','Parejas']){
  test(mode+' · dos dobles W.O. excluyen incluso con una partida jugada',()=>{
    const b=blank();start(b,setup(4,1,mode),'wo');normalizeRows(b);
    const games=matches(b).filter(m=>m.stage==='Grupos');
    const name=games[0].home;
    const [first,second,played]=games.filter(m=>[m.home,m.away].includes(name));
    for(const m of games)score(b,m,m===first?'AB':'');
    const acta=b.RESULTADOS[played.index].slice();
    const eligible=()=>b['Eliminación Simple'].some(r=>r[2]===name||r[6]===name);
    assert.ok(eligible());
    assert.equal(excluded(b,{index:first.index,absent:'AB'}).size,0);
    assert.deepEqual([...excluded(b,{index:second.index,absent:'AB'})],[name]);
    assert.equal(groupAverage(b,name,second.index,'AB'),null);
    score(b,second,'AB');
    assert.deepEqual([...excluded(b)],[name]);
    assert.equal(groupAverage(b,name,-1),null);
    const p=parseGroupStandings(b.GRUPOS)[0].standings.find(p=>p.player===name);
    assert.equal(p.totalPts,0);assert.equal(p.disputed,0);assert.equal(p.reason,'W.O. general');
    assert.equal(eligible(),false);
    assert.deepEqual(b.RESULTADOS[played.index],acta);
    score(b,second);
    assert.ok(eligible());
    assert.equal(excluded(b).size,0);
    assert.deepEqual(b.RESULTADOS[played.index],acta);
    assert.ok(groupAverage(b,name,-1)>0);
  });
  test(mode+' · doble W.O. tras una ausencia individual de cada rival excluye a los dos',()=>{
    const b=blank();start(b,setup(4,1,mode),'wo');normalizeRows(b);
    const games=matches(b).filter(m=>m.stage==='Grupos');
    const [both]=games;
    for(const name of [both.home,both.away]){
      const first=games.find(m=>m!==both&&[m.home,m.away].includes(name));
      score(b,first,first.home===name?'A':'B');
    }
    assert.equal(excluded(b).size,0);
    const expected=new Set([both.home,both.away]);
    assert.deepEqual(excluded(b,{index:both.index,absent:'AB'}),expected);
    score(b,both,'AB');
    assert.deepEqual(excluded(b),expected);
    for(const m of matches(b).filter(m=>m.stage==='Grupos'&&!m.done))score(b,m);
    assert.equal(b.RankingGrupos.filter(r=>r[12]==='W.O. general').length,2);
    const final=matches(b).at(-1);
    assert.ok(!final.blocked&&![final.home,final.away].some(n=>expected.has(n)));
    score(b,both,'A');
    assert.deepEqual([...excluded(b)],[both.home]);
    score(b,both,'',true);
    assert.equal(excluded(b).size,0);
    assert.ok(!matches(b).some(m=>m.automatic));
  });
  test(mode+' · el doble W.O. se resuelve por persona y se revierte al corregir',()=>{
    const b=blank();start(b,setup(3,1,mode),'wo');normalizeRows(b);
    const games=matches(b).filter(m=>m.stage==='Grupos');
    const who=games[0].home,other=games[0].away;
    score(b,games[0],'AB');
    const second=games.slice(1).find(m=>[m.home,m.away].includes(who));
    score(b,second,second.home===who?'A':'B');
    score(b,games.slice(1).find(m=>m!==second));
    assert.deepEqual([...excluded(b)],[who]);
    const rank=name=>b.RankingGrupos.find(r=>r[1]===name);
    assert.equal(rank(who)[12],'W.O. general');assert.equal(rank(who)[10],'');
    assert.equal(rank(other)[12],'');assert.equal(rank(other)[13],'1');
    assert(!b['Eliminación Simple'].some(r=>r[2]===who||r[6]===who));
    assert(b['Eliminación Simple'].some(r=>r[2]===other||r[6]===other));
    score(b,second);assert.equal(rank(who)[12],'');
    assert(b['Eliminación Simple'].some(r=>r[2]===who||r[6]===who));
  });
}
test('Promedio ponderado, W.O. simple y doble, y series válidas',()=>{
  const b=blank();start(b,setup(5,1),'prom');normalizeRows(b);
  const games=matches(b).filter(m=>m.stage==='Grupos'&&[m.home,m.away].includes('Persona 0'));
  for(const [i,m] of games.entries()){
    const a=m.home==='Persona 0';
    if(i===2)score(b,m,'AB');
    else if(i===3)score(b,m,a?'B':'A');
    else{
      const data=[i?['9','30']:['10','10'],['7','20']];
      record(b,m,a?data:data.reverse(),['4','2']);
    }
  }
  const p=b.RankingGrupos.find(p=>p[1]==='Persona 0');
  assert.deepEqual(p.slice(8,11),['19','40','0,475']);assert.equal(p[5],'6');
  assert.equal(groupAverage(b,p[1],-1),19/40);
  assert.equal(groupAverage(b,p[1],games[1].index),1);
  assert.equal(p[13],'2');
  assert.throws(()=>record(structuredClone(b),games[0],[['10','10'],['8','10']],['8,6','5']),/series/);
  assert.throws(()=>record(structuredClone(b),games[0],[['10','10'],['8','10']],['x','5']),/serie mayor/);
  score(b,games[0],'AB');assert.equal(b.RESULTADOS[games[0].index][16],'');
});
test('Ranking de grupos y general por puesto, puntos, promedio exacto y series',()=>{
  const b=blank();start(b,setup(6,3),'ranking');normalizeRows(b);
  const games=matches(b).filter(m=>m.stage==='Grupos');
  record(b,games[0],[['20','40'],['1','40']],['8','1']);
  record(b,games[1],[['12','20'],['11','12']],['4','4']);
  record(b,games[2],[['15','25'],['5','10']],['6,5','3']);
  const expected=[games[2].home,games[1].home,games[0].home,games[1].away,games[2].away,games[0].away];
  assert.deepEqual(b.RankingGrupos.slice(2).map(r=>r[1]),expected);
  assert.ok(b.RankingGrupos.slice(2).every(r=>!r[14]));
  assert.deepEqual(parseGlobalRanking(b.GRUPOS).map(r=>r.player),expected);
  const before=structuredClone(b);refreshStandings(b);assert.deepEqual(b,before);
  const common={pts:2,order:0,reason:'',missingRuns:false,tie:''};
  const block=[{...common,car:1,entries:3,runs:[1]},{...common,car:333,entries:1000,runs:[7]}];
  orderStandings(block);assert.equal(block[0].car,1);
});
test('Series mayores y segundas series en empates, sin inventar datos',()=>{
  const b=blank();start(b,setup(2,1),'series');normalizeRows(b);
  const m=matches(b)[0],data=[['10','20'],['10','20']];
  record(b,m,data);assert.equal(b.RankingGrupos[2][14],'Falta serie');
  record(b,m,data,['5,2','5,3']);assert.equal(b.RankingGrupos[2][1],m.away);
  assert.equal(b.RankingGrupos[2][14],'');
  record(b,m,data,['6','5']);assert.equal(b.RankingGrupos[2][1],m.home);
  record(b,m,data,['6','6']);assert.equal(b.RankingGrupos[2][14],'Empate');
});

test('Resultados sin empate no piden series y el promedio prima sobre la diferencia',()=>{
  const b=blank();start(b,setup(2,1),'tie');normalizeRows(b);
  const m=matches(b)[0];
  record(b,m,[['10','20'],['10','10']]);
  assert.equal(b.RankingGrupos[2][1],m.away);
  assert.ok(b.RankingGrupos.slice(2).every(r=>!r[14]));
  const r=parseGroupStandings(b.GRUPOS)[0].standings.find(p=>p.player===m.away);
  assert.equal(r.groupOrder,1);assert.equal(r.average,1);
  assert.equal(r.tie,'');
});

const {replan,settings}=require('../app/lib/reprogramar.ts');
const {scheduleDays}=require('../app/lib/horarios.ts');

for(const mode of ['Individual','Parejas']){
  test(mode+' · editar días, excepciones y fechas sin tocar grupos, resultados ni cuadro',()=>{
    const b=blank(),s={...setup(8,2,mode),end:'2027-01-31',weekdays:[1,2,3,4,5,6,0],until:'22:00'};
    start(b,s,'calendar');normalizeRows(b);
    const [first,second]=matches(b);
    score(b,first);score(b,second,'AB');
    const before=structuredClone(b);
    const hours={...settings(b),weekdays:[1,3,5],include:['2027-01-10'],exclude:['2027-01-08']};
    assert(!scheduleDays(hours).includes('08/01/2027'));
    assert(scheduleDays(hours).includes('10/01/2027'));
    replan(b,hours);
    assert.deepEqual(settings(b),hours);
    for(const k of ['GRUPOS','RESULTADOS','JUGADORES','RankingGrupos','RankingFinal'])assert.deepEqual(b[k],before[k]);
    assert.deepEqual(matches(b).filter(m=>m.done),matches(before).filter(m=>m.done));
    assert.deepEqual(b['Eliminación Simple'].map(r=>r.slice(0,13)),before['Eliminación Simple'].map(r=>r.slice(0,13)));
    const pending=matches(b).filter(m=>!m.done);
    assert(pending.every(m=>scheduleDays(hours).includes(m.date)));
    for(const f of b.FIXTURE_GRUPOS.slice(1)){
      const row=b.Calendario.find(r=>r[3]==='Grupo '+f[0]&&r[4]===f[1]);
      assert.equal(row[0],f[6]);assert.equal(row[2],f[7]);
    }
    const unchanged=structuredClone(b);
    assert.throws(()=>replan(b,{...hours,end:hours.start,exclude:[],include:[]}),/turnos/);
    assert.deepEqual(b,unchanged);
  });
}
test('Reprogramación en eliminación respeta el último partido, su duración y los W.O.',()=>{
  const b=blank();
  start(b,{...setup(8,2),end:'2027-01-07',weekdays:[0,1,2,3,4,5,6],until:'22:00'},'ko');
  normalizeRows(b);
  for(const m of matches(b).filter(m=>m.stage==='Grupos'))score(b,m);
  const next=matches(b).find(m=>m.stage==='Eliminación'&&!m.blocked);
  score(b,next,'A');
  const before=structuredClone(b),closed=matches(b).filter(m=>m.done);
  replan(b,{...settings(b),end:'2027-01-21',weekdays:[1,2,3]});
  assert.deepEqual(matches(b).filter(m=>m.done),closed);
  assert.deepEqual(b.RankingFinal,before.RankingFinal);
  const finish=Math.max(...closed.map(m=>Date.parse(toISO(m.date)+'T'+m.time+'Z')+3600000));
  assert(matches(b).filter(m=>!m.done).every(m=>Date.parse(toISO(m.date)+'T'+m.time+'Z')>=finish));
});

const {setDraftGoal,defaultGoal,setCategoryGoal}=require('../app/lib/metas.ts');
test('Meta de borrador por categoría, con inscritos nuevos y sorteo ya hecho',()=>{
  const s=setup(6,2);
  s.teams[2].category='Segunda';
  s.assignment=[1,1,1,2,2,2];
  s.overrides={Grupos1:{date:'2027-01-03',time:'19:45'}};
  const next=setDraftGoal(s,'Primera',31);
  assert.deepEqual(next.teams.map(t=>t.goal),[31,31,20,31,31,31]);
  assert.equal(defaultGoal(next,'Primera'),31);
  assert.equal(defaultGoal(next,'Segunda'),17);
  assert.deepEqual(next.assignment,s.assignment);
  assert.deepEqual(next.overrides,s.overrides);
  assert.equal(s.teams[0].goal,20);
});
test('Meta masiva en torneo mixto conserva resultados, W.O., horarios y la otra categoría',()=>{
  const b=blank(),s=setup(6,1);
  s.teams.forEach((t,i)=>{if(i%2){t.category='Segunda';t.goal=17;}});
  start(b,s,'test');normalizeRows(b);
  score(b,matches(b)[0]);score(b,matches(b)[1],'AB');
  const old=structuredClone(b);
  for(const v of [0,-1,1.5,'25',1000])assert.throws(()=>setCategoryGoal(b,'Segunda',v));
  for(const l of ['Parejas','Mixta',''])assert.throws(()=>setCategoryGoal(b,l,25));
  assert.deepEqual(b,old);
  assert.equal(setCategoryGoal(b,'Segunda',25),3);
  assert.equal(b.CONFIGURACION[5][1],'20');
  assert.equal(b.CONFIGURACION[6][1],'25');
  assert.deepEqual(b.RankingGrupos,old.RankingGrupos);
  assert.deepEqual(b.GRUPOS,old.GRUPOS);
  const expected=name=>s.teams.find(t=>t.name===name).category==='Segunda'?'25':'20';
  for(const m of matches(b).filter(m=>m.stage==='Grupos')){
    const r=b.RESULTADOS[m.index],key=r[0]+'-'+r[1];
    const f=b.FIXTURE_GRUPOS.find(f=>f[0]+'-'+f[1]===key);
    const c=b.Calendario.find(c=>c[3]+'-'+c[4]==='Grupo '+key);
    const goals=m.done?old.RESULTADOS[m.index].slice(12,14):[expected(m.home),expected(m.away)];
    assert.deepEqual(m.goals,goals);
    assert.deepEqual([f[3],f[5]],goals);
    assert.deepEqual([c[6],c[8]],goals);
    assert.deepEqual(c.slice(0,5),old.Calendario[b.Calendario.indexOf(c)].slice(0,5));
    if(m.done)assert.deepEqual(r,old.RESULTADOS[m.index]);
  }
  score(b,matches(b)[1],'',true);
  const reopened=matches(b)[1];
  assert.deepEqual(reopened.goals,[expected(reopened.home),expected(reopened.away)]);
});
for(const mode of ['Individual','Parejas']){
  test(mode+' · cambio de meta entre semifinales conserva el ganador y llega a la final',()=>{
    const b=blank(),s=setup(4,1,mode);
    const level=mode==='Parejas'?'Parejas':'Segunda';
    for(const t of s.teams)t.category='Segunda';
    start(b,setDraftGoal(s,level,18),'test');normalizeRows(b);
    for(const m of matches(b).filter(m=>m.stage==='Grupos'))score(b,m);
    const ko=()=>matches(b).filter(m=>m.stage==='Eliminación');
    const first=ko()[0];
    score(b,first);
    const old=structuredClone(b['Eliminación Simple'][first.index]);
    const groupResults=structuredClone(b.RESULTADOS);
    assert.equal(setCategoryGoal(b,level,30),4);
    assert.deepEqual(ko()[0].goals,['18','18']);
    assert.deepEqual(ko()[1].goals,['30','30']);
    score(b,ko()[1],'A');
    assert.deepEqual(ko()[2].goals,['30','30']);
    setCategoryGoal(b,level,32);
    assert.deepEqual(ko()[1].goals,['30','30']);
    assert.deepEqual(ko()[2].goals,['32','32']);
    score(b,ko()[2]);
    assert.deepEqual(b['Eliminación Simple'][first.index],old);
    assert.deepEqual(b.RESULTADOS,groupResults);
    assert.equal(b.CONFIGURACION[10][1],'32');
    assert.ok(champion(b));
  });
}

const {bracketEntry}=require('../app/lib/pases.ts');
test('Eliminación · 42 inscritos, 4 bajas, 26 BYE y 6 partidos de primera ronda',()=>{
  const ranking=Array.from({length:42},(_,i)=>({player:'Jugador '+(i+1),group:1+i%11,reason:i>=38?'W.O. general':''}));
  const first=Array.from({length:32},(_,i)=>({round:1,match:i+1,playerA:ranking[i].player,playerB:i<26?'BYE':ranking[63-i].player}));
  const entry=bracketEntry([...first,{round:2,match:1,playerA:'Jugador 1',playerB:'BYE'}],ranking);
  assert.equal(entry.size,64);
  assert.equal(entry.qualified,38);
  assert.equal(entry.openingMatches,6);
  assert.equal(entry.byes.length,26);
  assert.deepEqual(entry.eliminated,ranking.slice(38));
  assert.deepEqual(entry.byes.map(p=>p.name),ranking.slice(0,26).map(p=>p.player));
});
test('Eliminación · distingue pases reales, plazas pendientes, bajas y vacantes dobles',()=>{
  const ranking=[{player:'Una / Dos',group:1},{player:'Tres / Cuatro',group:1,reason:'Sin partida jugada'}];
  const pending={round:1,match:1,playerA:'',playerB:'BYE'};
  const before=bracketEntry([pending],ranking);
  assert.equal(before.ready,false);
  assert.equal(before.byes.length,0);
  assert.deepEqual(before.eliminated,ranking.slice(1));
  const entry=bracketEntry([{...pending,playerA:'BYE'},{...pending,match:2,playerA:'BYE',playerB:ranking[0].player}],ranking);
  assert.equal(entry.ready,true);
  assert.equal(entry.qualified,1);
  assert.deepEqual(entry.byes,[{name:ranking[0].player,match:2}]);
  assert.deepEqual(entry.eliminated,ranking.slice(1));
  const locked=bracketEntry([{...pending,playerA:ranking[0].player,playerB:ranking[1].player}],ranking);
  assert.equal(locked.eliminated.length,0);
  assert.equal(locked.byes.length,0);
});

const {pairLevels}=require('../app/lib/competencia.ts');
const {pairLevel,updatePair,members,pairDefault,setPairGoal}=require('../app/lib/metas.ts');
function pairSetup(){
  let s=setup(4,1,'Parejas');
  s.teams[1].partnerCategory='Segunda';
  s.teams[2].category='Segunda';
  s.teams[3].category=s.teams[3].partnerCategory='Segunda';
  for(const [i,level] of pairLevels.entries())s=setDraftGoal(s,level,[30,25,18][i]);
  return s;
}
test('Metas de parejas · dos de Primera, mixtas en cualquier orden y dos de Segunda',()=>{
  const s=pairSetup(),b=blank();
  assert.deepEqual(s.teams.map(t=>t.goal),[30,25,25,18]);
  assert.equal(pairLevel('Segunda','Primera'),pairLevel('Primera','Segunda'));
  assert.equal(updatePair(s,s.teams[1],{category:'Segunda'}).goal,18);
  s.teams[2].goal=23;
  start(b,s,'mixtas');normalizeRows(b);
  assert.deepEqual(b.JUGADORES.slice(1).map(r=>r[3]),[pairLevels[0],pairLevels[1],pairLevels[1],pairLevels[2]]);
  assert.deepEqual(members(b,b['Base de Datos'][4]),['Segunda','Primera']);
  assert.deepEqual(pairLevels.map(t=>pairDefault(b,t)),[30,25,18]);
  const names=b.JUGADORES.slice(1).map(r=>r[1]);
  for(const m of matches(b).filter(m=>m.stage==='Grupos')){
    assert.deepEqual(m.goals,[m.home,m.away].map(name=>String(s.teams[names.indexOf(name)].goal)));
  }
  const game=matches(b).find(m=>[m.home,m.away].includes(names[0])&&[m.home,m.away].includes(names[3]));
  const data=[['18','30'],['15','30']];
  record(b,game,game.home===names[0]?data:data.reverse());
  assert.equal(b.RESULTADOS[game.index][10],names[3]);
  const old=b.RESULTADOS[game.index].slice();
  assert.equal(setCategoryGoal(b,pairLevels[1],24),2);
  setPairGoal(b,names[0],'Segunda','Primera',21);
  assert.deepEqual(b['Base de Datos'].slice(2).map(r=>+r[4]),[21,24,24,18]);
  assert.deepEqual(b.RESULTADOS[game.index],old);
  for(const m of matches(b).filter(m=>m.stage==='Grupos'&&!m.done))score(b,m);
  assert.deepEqual(b.RESULTADOS[game.index],old);
  const round=matches(b).filter(m=>m.stage==='Eliminación'&&!m.blocked);
  const target=round[0];
  setPairGoal(b,target.home,'Segunda','Segunda',16);
  assert.equal(b['Eliminación Simple'][target.index][11],'16');
  score(b,target);
  const saved=b['Eliminación Simple'][target.index].slice();
  setPairGoal(b,target.home,'Primera','Primera',31);
  score(b,round[1]);
  assert.deepEqual(b['Eliminación Simple'][target.index],saved);
});
test('Parejas · conserva metas de borradores antiguos y rechaza categorías o metas inválidas',()=>{
  const s=setup(4,1,'Parejas'),b=blank();
  s.goals={Parejas:27};s.teams[0].goal=23;
  start(b,s,'anterior');
  assert.equal(b['Base de Datos'][2][4],'23');
  assert.ok(pairLevels.every(t=>defaultGoal(s,t)===27));
  const old=structuredClone(b),name=b.JUGADORES[1][1];
  assert.throws(()=>setPairGoal(b,name,'Primera','Tercera',22));
  assert.throws(()=>setPairGoal(b,name,'Primera','Segunda',0));
  assert.throws(()=>setPairGoal(b,'Inexistente','Primera','Segunda',22));
  assert.throws(()=>setCategoryGoal(b,'Primera',21));
  s.teams[0].partnerCategory='Otra';
  assert.throws(()=>start(b,s,'nueva'));
  assert.deepEqual(b,old);
});


test('cada grupo y ronda mantiene el mismo color en los filtros y en las partidas',()=>{
  const {stageColor,phaseOf}=require('../app/lib/stageColors.ts');
  const {roundNameFor,shortRoundName}=require('../app/lib/rounds.ts');
  const colors=new Set();
  for(let i=1;i<=32;i++){
    assert.equal(stageColor('Grupo '+i+' · 1'),stageColor(i));
    colors.add(stageColor(i));
  }
  for(const [i,count] of [64,32,16,8,4,2,1].entries()){
    const label=roundNameFor(count,i+1);
    assert.equal(phaseOf(label+' · 2'),label);
    assert.equal(stageColor(label+' · 2'),stageColor(shortRoundName(label)));
    assert.equal(stageColor(label.toLowerCase()),stageColor(label));
    colors.add(stageColor(label));
  }
  assert.equal(colors.size,39);
});
