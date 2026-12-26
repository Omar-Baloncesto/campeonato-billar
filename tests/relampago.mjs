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
const {buildLightning,scoreLightning,updateLightning,swap,turn,pairGoal,blankPair}=require('../app/lib/relampago.ts');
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
