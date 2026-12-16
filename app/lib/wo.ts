import type {Book} from './gestion-model';

// En Eliminación Simple, P identifica el lado ausente. Las filas anteriores solo tienen A:O.
export function absentSide(row:string[]){
  return row[15]==='A'||row[15]==='B'||row[15]==='AB'?row[15]:'';
}
export function groupAbsent(row:string[]){
  const code=row[11];
  // Compatibilidad con las planillas anteriores que usaban un marcador ficticio.
  if(code==='SI')return row[3]==='1'?'B':row[7]==='1'?'A':'AB';
  return code==='A'||code==='B'||code==='AB'?code:'';
}
// Art. 42.1. Solo se cuentan las faltas registradas por el organizador.
// Las derrotas derivadas no crean nuevas faltas y nunca sustituyen el acta original.
export function excluded(book:Book){
  const once=new Set<string>(),out=new Set<string>();
  for(const r of book.RESULTADOS){
    if(!Number(r[0]))continue;
    const side=groupAbsent(r);
    for(const key of ['A','B']){
      if(!side.includes(key))continue;
      const name=r[key==='A'?2:6];
      if(once.has(name))out.add(name);
      once.add(name);
    }
  }
  return out;
}
export function effective(r:string[],out:Set<string>){
  if(!Number(r[0])||!out.size)return r;
  const prior=groupAbsent(r);
  const a=out.has(r[2])||prior.includes('A'),b=out.has(r[6])||prior.includes('B');
  const side=(a?'A':'')+(b?'B':'');
  if(!side||side===prior)return r;
  const copy=r.slice();
  for(const col of [3,4,5,7,8,9,14,15])copy[col]='';
  copy[10]='W.O.';copy[11]=side;
  return copy;
}
export function settled(row:string[]){
  return Boolean(row[4]||row[8]||absentSide(row));
}

// UMB, reglas de organización, arts. 42.3 y 75.1. Sumar los datos reales, sin promediar promedios.
export function tournamentAverage(book:Book,name:string,excludeIndex:number,stage='Eliminación'){
  let points=0,innings=0;
  const out=excluded(book);
  for(const group of [true,false]){
    const rows=group?book.RESULTADOS.map(r=>effective(r,out)):book['Eliminación Simple'];
    rows.forEach((row,i)=>{
      if(!Number(row[0])||(group?groupAbsent(row):absentSide(row))||(i===excludeIndex&&group===(stage==='Grupos')))return;
      if(row[2]!==name&&row[6]!==name)return;
      const offset=row[2]===name?0:4;
      const score=row[(group?3:4)+offset],turns=row[(group?4:3)+offset];
      if(score&&+turns>0){points+=+score;innings+=+turns;}
    });
  }
  return innings?points/innings:null;
}
