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
