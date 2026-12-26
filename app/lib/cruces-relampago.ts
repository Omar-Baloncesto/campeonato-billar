import type {Book} from './gestion-model';
import {matches} from './formato';
import {groups} from './recalcular';
import type {Edition} from './relampago';

// Cada fila contiene los índices de las parejas por mesa. En jornadas impares
// la última posición identifica a quien descansa.
export type Draw=number[][];
export function drawOf(book:Book):Draw{
  const ids=new Map(book['Base de Datos'].slice(2).map((p,i)=>[p[1],i]));
  const width=Math.floor(ids.size/2),rows:Draw=[];
  book.FIXTURE_GRUPOS.slice(1).forEach((r,i)=>{
    const row=rows[Math.floor(i/width)]??=[];
    row.push(ids.get(r[2])!,ids.get(r[4])!);
  });
  if(ids.size%2)for(const row of rows){
    const used=new Set(row);
    row.push([...ids.values()].find(v=>!used.has(v))!);
  }
  return rows;
}
export function fixedGames(book:Book){
  return new Set(matches(book).filter(m=>m.stage==='Grupos'&&m.done).map(m=>m.index));
}
const edge=(a:number,b:number)=>Math.min(a,b)*100+Math.max(a,b);
export function checkDraw(before:Draw,rows:Draw,fixed:Set<number>){
  const n=before[0].length, width=Math.floor(n/2);
  if(!Array.isArray(rows)||rows.length!==before.length)throw Error('Faltan jornadas en el calendario.');
  const used=new Set<number>();
  rows.forEach((row,r)=>{
    if(!Array.isArray(row)||row.length!==n||new Set(row).size!==n||row.some(v=>!Number.isInteger(v)||v<0||v>=n))
      throw Error('Revisa las parejas de la jornada '+(r+1)+'. Cada una debe aparecer una sola vez.');
    for(let i=0;i<2*width;i+=2){
      const index=r*width+i/2+1;
      if(fixed.has(index)&&(row[i]!==before[r][i]||row[i+1]!==before[r][i+1]))
        throw Error('No puedes cambiar la partida '+index+' porque ya tiene resultado.');
      const k=edge(row[i],row[i+1]);
      if(used.has(k))throw Error('Hay un enfrentamiento repetido en la jornada '+(r+1)+'.');
      used.add(k);
    }
  });
  if(used.size!==n*(n-1)/2)throw Error('Faltan cruces del todos contra todos.');
}

// Junta los dos rivales elegidos y reasigna a los otros dos. También se
// puede elegir la pareja que descansa cuando la cantidad de parejas es impar.
export function face(row:number[],a:number,b:number){
  const next=row.slice();
  if((a^1)>=row.length)[a,b]=[b,a];
  [next[a^1],next[b]]=[next[b],next[a^1]];
  return next;
}

// Conserva la jornada elegida y las actas cerradas. Se buscan emparejamientos
// completos, probando primero los cruces originales en su propia mesa.
export function completeDraw(before:Draw,round:number,chosen:number[],fixed:Set<number>):Draw{
  const n=chosen.length,width=Math.floor(n/2),size=n+n%2;
  const base=before.map((row,i)=>n%2?[...(i===round?chosen:row),n]:[...(i===round?chosen:row)]);
  const used=new Set<number>();
  const rows=base.map((row,r)=>row.map((v,i)=>r===round||fixed.has(r*width+Math.floor(i/2)+1)&&i<2*width?v:-1));
  const taken=rows.map(row=>new Set(row.filter(v=>v>=0)));
  for(const row of rows)for(let i=0;i<size;i+=2){
    if(row[i]<0)continue;
    const k=edge(row[i],row[i+1]);
    if(used.has(k))throw Error('Ese cruce ya tiene resultado en otra jornada. Elige otro rival.');
    used.add(k);
  }
  // Límite de trabajo para evitar bloquear el móvil en calendarios grandes.
  let budget=80000;
  function solve(r:number):boolean{
    if(--budget<0)return false;
    if(r===rows.length)return true;
    const busy=taken[r],row=rows[r],original=base[r];
    if(busy.size===size)return solve(r+1);
    const free=original.filter(v=>!busy.has(v));
    let a=free[0],options:number[]=[];
    for(const v of free){
      const rivals=free.filter(w=>v!==w&&!used.has(edge(v,w)));
      if(!rivals.length)return false;
      if(!options.length||rivals.length<options.length){a=v;options=rivals;}
    }
    const pos=original.indexOf(a),prior=original[pos^1];
    options.sort((x,y)=>Number(y===prior)-Number(x===prior));
    for(const b of options){
      const k=edge(a,b);
      busy.add(a);busy.add(b);used.add(k);
      // La posición del descanso queda reservada para la pareja ficticia.
      let j=a===n||b===n?size-2:pos&~1;
      if(j>=2*width&&a!==n&&b!==n||row[j]>=0)j=row.indexOf(-1);
      const reverse=a===n||b!==n&&original[j+1]===a;
      row[j]=reverse?b:a;row[j+1]=reverse?a:b;
      if(solve(r))return true;
      row[j]=row[j+1]=-1;
      busy.delete(a);busy.delete(b);used.delete(k);
      if(budget<0)break;
    }
    return false;
  }
  let result:Draw;
  if(n<=20&&solve(0))result=rows.map(row=>row.slice(0,n));
  else{
    // Renombrar las posiciones de todas las jornadas también conserva
    // la rotación completa. Nunca mover una partida resuelta.
    const map=new Map(before[round].map((v,i)=>[v,chosen[i]]));
    result=before.map(row=>row.map(v=>map.get(v)!));
  }
  checkDraw(before,result,fixed);
  return result;
}

export function updateDraw(current:Edition,rows:Draw){
  const book=structuredClone(current.book);
  const before=drawOf(book);
  checkDraw(before,rows,fixedGames(book));
  const roster=book['Base de Datos'].slice(2);
  const width=Math.floor(roster.length/2);
  rows.forEach((row,r)=>{
    for(let i=0;i<width;i++){
      const index=r*width+i+1;
      const a=row[i*2],b=row[i*2+1];
      if(a===before[r][i*2]&&b===before[r][i*2+1])continue;
      const sides=[roster[a][1],roster[a][4],roster[b][1],roster[b][4]];
      book.FIXTURE_GRUPOS[index].splice(2,4,...sides);
      book.Calendario[index+2].splice(5,4,...sides);
      const score=book.RESULTADOS[index];
      [score[2],score[12],score[6],score[13]]=sides;
    }
  });
  groups(book);
  return {config:current.config,book};
}
