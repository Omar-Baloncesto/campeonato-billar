import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixtures, standings, validateTeams, parseLeague, encodeLeague, decodeLeague, blankScore} from '../app/parejas/league.ts';

const teams = [['José','María'],['Carlos','Luz'],['Félix','Tomás']];
const league = {teams, target:20, scores:{}};
const result = (a,b) => ({...blankScore(),points:[a,b],finished:true});

test('cada pareja juega una vez con cada rival y una vez como máximo por jornada', () => {
  for (let n = 2; n <= 32; n++) {
    const matches = fixtures(n);
    assert.equal(matches.length,n*(n-1)/2);
    assert.equal(new Set(matches.map(m => [...m.sides].sort().join('-'))).size,matches.length);
    assert.equal(new Set(matches.flatMap(m => m.sides.map(s => m.round + '-' + s))).size,matches.length * 2);
    assert.ok(matches.every(m => m.sides.every(i => i >= 0 && i < n)));
  }
});

test('rechaza nombres duplicados o incompletos', () => {
  assert.equal(validateTeams(teams),'');
  assert.ok(validateTeams([...teams,['  jose  ','Otro']]));
  assert.ok(validateTeams([...teams,['   ','Otro']]));
});

test('solo los marcadores cerrados cuentan y se pueden corregir', () => {
  const [a,b,c] = fixtures(3);
  const scores = {[a.key]:result(20,0), [b.key]:result(7,7), [c.key]:blankScore()};
  let rows = standings({...league,scores});
  assert.equal(rows.find(r => r.index === a.sides[0]).difference,20);
  assert.equal(rows.reduce((s,r) => s + r.played,0),4);
  assert.equal(rows.reduce((s,r) => s + r.points,0),4);
  scores[a.key] = result(1,20);
  rows = standings({...league,scores});
  assert.equal(rows[0].index,a.sides[1]);
});

test('empate absoluto comparte puesto y no inventa un campeón', () => {
  const rows = standings({...league,teams:teams.slice(0,2),scores:{'0-1':result(20,20)}});
  assert.deepEqual(rows.map(r => [r.points,r.rank]),[[1,1],[1,1]]);
});

test('la copia conserva nombres, entradas y resultados y rechaza enlaces dañados', () => {
  const data = {...league,scores:{[fixtures(3)[0].key]:{...result(19,20),entries:[32,32]}}};
  assert.deepEqual(decodeLeague(encodeLeague(data)),data);
  assert.equal(decodeLeague('???'),null);
  assert.equal(parseLeague(JSON.stringify({...league,scores:{'1-2':result(50,1)}})),null);
  assert.equal(parseLeague(JSON.stringify({...league,scores:{'9-2':result(0,1)}})),null);
});
