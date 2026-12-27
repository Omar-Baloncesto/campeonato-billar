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
const {buildLightning,scoreLightning,updateLightning,swap,turn,pairTogether,pairNumbers,pairGoal,blankPair}=require('../app/lib/relampago.ts');
const {matches,champion}=require('../app/lib/formato.ts');
function create(n=8,tables=5){
  const pairs=Array.from({length:n},(_,i)=>{
    const p=blankPair();
    p.a.name='Jugador '+i;p.b.name='Compañero '+i;
    return p;
  });
  const id='test';
  return {id,...buildLightning({title:'Prueba',day:'2026-12-26',time:'15:00',tables,pairs},id)};
}
function play(e,m,points=[['9','22'],['3','22']],absent='',clear=false){
  return {id:e.id,...scoreLightning(e,{stage:m.stage,index:m.index,points,absent,clear})};
}
for(const n of [4,5,8,11])test('Relámpago · '+n+' parejas, cuatro semifinalistas y campeón',()=>{
  let e=create(n);
  const games=matches(e.book),group=games.filter(m=>m.stage==='Grupos');
  assert.equal(group.length,n*(n-1)/2);
  assert.equal(new Set(group.map(m=>[m.home,m.away].sort().join('|'))).size,group.length);
  assert.ok(games.slice(-3).every(m=>m.blocked));
  for(const m of group){
    const slot=turn(e.config,m.index);
    assert.equal(m.time,slot.first?'15:00':'');
    const concurrent=group.filter(x=>turn(e.config,x.index).round===slot.round);
    assert.equal(new Set(concurrent.flatMap(x=>[x.home,x.away])).size,2*concurrent.length);
    assert.equal(new Set(concurrent.map(x=>turn(e.config,x.index).table)).size,concurrent.length);
    if(n===8)assert.equal(concurrent.length,4);
    e=play(e,m);
  }
  const top=e.book.RankingGrupos.slice(2).map(r=>r[1]);
  const [a,b,final]=matches(e.book).slice(-3);
  assert.deepEqual([a.home,b.home,b.away,a.away],top.slice(0,4));
  assert.ok(final.blocked);
  assert.throws(()=>play(e,a,[['1','5'],['1','5']]),/empatado/);
  e=play(e,a);e=play(e,b);
  assert.throws(()=>play(e,group[0],undefined,'',true));
  assert.deepEqual(matches(e.book).at(-1).goals,['17','17']);
  e=play(e,final);
  assert.equal(champion(e.book),top[0]);
  assert.throws(()=>play(e,a,[['0','3'],['1','3']]));
});
test('Relámpago · sorteo, metas y correcciones',()=>{
  let e=create();
  const pairs=swap(e.config.pairs,0,3);
  assert.deepEqual(pairs.slice(0,3).map(pairGoal),[15,20,17]);
  e={id:e.id,...updateLightning(e,{...e.config,pairs})};
  const game=matches(e.book)[0];
  assert.throws(()=>play(e,game,[['16','23'],['1','23']]));
  e=play(e,game);
  assert.throws(()=>updateLightning(e,{...e.config,pairs:swap(pairs,0,3)}));
  const config=structuredClone(e.config);
  config.pairs[0].goal=12;
  const edited=updateLightning(e,config);
  assert.equal(matches(edited.book)[0].goals[0],'15');
  assert.ok(matches(edited.book).slice(1).some(m=>m.goals.includes('12')));
});
test('Relámpago · W.O. y corrección',()=>{
  let e=create();
  const [a,b]=matches(e.book).filter(m=>m.home===matches(e.book)[0].home);
  e=play(e,a,undefined,'AB');
  e=play(e,b,undefined,'A');
  assert.equal(e.book.RankingGrupos.find(r=>r[1]===a.home)[12],'W.O. general');
  e=play(e,b);
  assert.equal(e.book.RankingGrupos.find(r=>r[1]===a.home)[12],'');
});

test('Relámpago · cinco mesas rotativas, sin turnos de duración fija',()=>{
  const e=create();
  const used=new Set();
  const group=matches(e.book).filter(m=>m.stage==='Grupos');
  for(const m of group){
    const slot=turn(e.config,m.index);
    used.add(slot.table);
    assert.equal(e.book.FIXTURE_GRUPOS[m.index][8],String(slot.table));
    assert.equal(m.time,m.index<=4?'15:00':'');
  }
  assert.equal(used.size,5);
  assert.equal(turn(create(8,2).config,3).batch,2);
});
test('Relámpago · en las otras mesas gana el mayor porcentaje de la meta',()=>{
  let e=create();
  const pairs=swap(e.config.pairs,0,3);
  e={id:e.id,...updateLightning(e,{...e.config,pairs})};
  const [m]=matches(e.book);
  assert.deepEqual(m.goals,['15','17']);
  e=play(e,m,[['9','16'],['10','17']]);
  assert.equal(e.book.RESULTADOS[m.index][10],m.home);
  assert.equal(e.book.RankingGrupos.find(r=>r[1]===m.home)[5],'2');
});

test('Relámpago · dos toques unen jugadores y conservan el resto de la lista',()=>{
  const e=create();
  const pairs=e.config.pairs;
  pairs[0].group=23;
  pairs[1].group=31;
  pairs[2].goal=18;
  const together=pairTogether(pairs,1,3);
  assert.deepEqual(together[0],{a:pairs[1].b,b:pairs[0].b,goal:null,group:23});
  assert.equal(pairGoal(together[0]),15);
  assert.equal(pairGoal(together[1]),20);
  assert.equal(together[2].goal,18);
  assert.equal(new Set(together.flatMap(p=>[p.a,p.b])).size,16);
  assert.equal(pairTogether(together,1,0),together);
  together[0].goal=13;
  const next=updateLightning(e,{...e.config,pairs:together});
  const games=matches(next.book).filter(m=>m.stage==='Grupos');
  assert.equal(games.length,28);
  assert.equal(games[0].goals[0],'13');
  assert.equal(pairNumbers(next.config).get(games[0].home),23);
  const played=play({id:e.id,...next},games[0]);
  const changes=structuredClone(next.config);
  changes.pairs[0].group=41;
  changes.pairs[0].goal=14;
  const updated=updateLightning(played,changes);
  assert.equal(pairNumbers(updated.config).get(games[0].home),41);
  assert.equal(matches(updated.book)[0].goals[0],'13');
  assert.deepEqual(updated.book.RESULTADOS[1],played.book.RESULTADOS[1]);
});
test('Relámpago · admite números anteriores implícitos y valida los manuales',()=>{
  const e=create();
  for(const p of e.config.pairs)delete p.group;
  assert.deepEqual([...pairNumbers(e.config).values()],[1,2,3,4,5,6,7,8]);
  for(const v of [0,-1,4.5,1000,2]){
    e.config.pairs[0].group=v;
    assert.throws(()=>buildLightning(e.config,e.id),/grupo/);
  }
});

const {drawOf,fixedGames,face,completeDraw,updateDraw,checkDraw}=require('../app/lib/cruces-relampago.ts');
test('Cruces · los 28 enfrentamientos se pueden elegir en cada jornada',()=>{
  const e=create(),draw=drawOf(e.book);
  for(let r=0;r<7;r++)for(let a=0;a<8;a++)for(let b=a+1;b<8;b++){
    const rows=completeDraw(draw,r,face(draw[r],a,b),new Set());
    assert.equal(rows[r][a^1],draw[r][b]);
    checkDraw(draw,rows,new Set());
  }
});
for(const n of [5,8,9,12,22])test('Cruces · calendario, metas y partidas para '+n+' parejas',()=>{
  const e=create(n,2);
  e.config.pairs.forEach((p,i)=>p.goal=i+10);
  const start={id:e.id,...buildLightning(e.config,e.id)};
  const before=drawOf(start.book);
  const rows=completeDraw(before,0,face(before[0],0,n%2?n-1:2),new Set());
  const updated={id:e.id,...updateDraw(start,rows)};
  assert.deepEqual(drawOf(updated.book),rows);
  for(const m of matches(updated.book).filter(m=>m.stage==='Grupos')){
    const f=updated.book.FIXTURE_GRUPOS[m.index];
    assert.deepEqual(f.slice(2,6),[m.home,m.goals[0],m.away,m.goals[1]]);
    assert.deepEqual(updated.book.Calendario[m.index+2].slice(5,9),f.slice(2,6));
    assert.deepEqual(f.slice(6),start.book.FIXTURE_GRUPOS[m.index].slice(6));
    for(const [i,name] of [m.home,m.away].entries())assert.equal(m.goals[i],updated.book['Base de Datos'].find(r=>r[1]===name)[4]);
  }
  updated.config.pairs[1].goal=21;
  assert.deepEqual(drawOf(updateLightning(updated,updated.config).book),rows);
});
test('Cruces · no se mueven resultados ni W.O. y se llega al campeón',()=>{
  let e=create();
  const games=matches(e.book);
  e=play(e,games[0]);e=play(e,games[1],undefined,'A');
  const fixed=fixedGames(e.book);
  const before=drawOf(e.book);
  const bad=completeDraw(before,0,face(before[0],0,2),new Set());
  assert.throws(()=>updateDraw(e,bad),/resultado/);
  const rows=completeDraw(before,0,face(before[0],4,6),fixed);
  const changed=updateDraw(e,rows);
  assert.deepEqual(changed.book.RESULTADOS.slice(1,3),e.book.RESULTADOS.slice(1,3));
  e={id:e.id,...changed};
  for(const m of matches(e.book).filter(m=>!m.done))e=play(e,m);
  assert.ok(champion(e.book));
});
test('Cruces · rechaza calendarios incompletos o repetidos',()=>{
  const e=create(),draw=drawOf(e.book);
  assert.throws(()=>updateDraw(e,draw.slice(1)));
  assert.throws(()=>updateDraw(e,[draw[1],...draw.slice(1)]));
  draw[0][2]=draw[0][0];
  assert.throws(()=>updateDraw(e,draw));
});

test('Relámpago · ausencia sin marcador preserva las actas y solo puntúa a la pareja presente',()=>{
  let e=create();
  const games=matches(e.book);
  for(const m of games.slice(0,16))e=play(e,m);
  const m=games[16];
  for(const code of ['A','B','AB']){
    const next=play(e,m,[['',''],['','']],code);
    assert.deepEqual(next.book.RESULTADOS.slice(1,17),e.book.RESULTADOS.slice(1,17));
    assert.equal(matches(next.book)[16].absent,code);
    for(const [name,side] of [[m.home,'A'],[m.away,'B']]){
      const row=t=>t.book.RankingGrupos.slice(2).find(r=>r[1]===name);
      assert.equal(+row(next)[5]-Number(row(e)[5]),code.includes(side)?0:2);
      assert.deepEqual(row(next).slice(8,10),row(e).slice(8,10));
    }
  }
});
test('Relámpago · W.O. en semifinal y final clasifica a la pareja presente',()=>{
  let e=create(4);
  for(const m of matches(e.book).filter(m=>m.stage==='Grupos'))e=play(e,m);
  const [a,b]=matches(e.book).slice(-3);
  e=play(e,a,[['',''],['','']],'A');
  e=play(e,b,[['',''],['','']],'B');
  const final=matches(e.book).at(-1);
  assert.deepEqual([final.home,final.away],[a.away,b.home]);
  e=play(e,final,[['',''],['','']],'A');
  assert.equal(champion(e.book),b.home);
});
