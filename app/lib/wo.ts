import type {Book} from './gestion-model';

// En Eliminación Simple, P identifica el lado ausente. Las filas anteriores solo tienen A:O.
export function absentSide(row:string[]){
  return row[15]==='A'||row[15]==='B'?row[15]:'';
}
export function settled(row:string[]){
  return Boolean(row[4]||row[8]||absentSide(row));
}

// UMB, reglas de organización, arts. 42.3 y 75.1. Sumar los datos reales, sin promediar promedios.
export function tournamentAverage(book:Book,name:string,excludeIndex:number){
  let points=0,innings=0;
  for(const group of [true,false]){
    const rows=group?book.RESULTADOS:book['Eliminación Simple'];
    rows.forEach((row,i)=>{
      if(!Number(row[0])||(group?row[11]==='SI':i===excludeIndex||absentSide(row)))return;
      if(row[2]!==name&&row[6]!==name)return;
      const offset=row[2]===name?0:4;
      const score=row[(group?3:4)+offset],turns=row[(group?4:3)+offset];
      if(score&&+turns>0){points+=+score;innings+=+turns;}
    });
  }
  return innings?points/innings:null;
}
