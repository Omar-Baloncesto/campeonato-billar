export type Book = Record<string,string[][]>;
export type Edit = { section:string; index:number; row:string[] | null };
export const sport = 'billar';
export const sections:Record<string,{label:string; header:number; width:number; fields?:string[]}> = {
  RESULTADOS:{label:'Resultados de grupos',header:1,width:16},
  'Eliminación Simple':{label:'Eliminación',header:3,width:15},
  FIXTURE_GRUPOS:{label:'Programación de grupos',header:1,width:9,fields:['Grupo','Partido','Jugador A','Meta A','Jugador B','Meta B','Fecha','Hora','Mesa']},
  JUGADORES:{label:'Jugadores',header:1,width:6},
  'Base de Datos':{label:'Inscripciones y metas',header:2,width:5},
  CONFIGURACION:{label:'Configuración',header:1,width:2,fields:['Parámetro','Valor']},
  Calendario:{label:'Calendario',header:3,width:9},
  GRUPOS:{label:'Posiciones de grupo',header:2,width:24},
  RankingGrupos:{label:'Ranking de grupos',header:2,width:11},
  RankingFinal:{label:'Ranking final',header:2,width:28}
};
export function column(index:number):string{
  return (index>=26?column(Math.floor(index/26)-1):'')+String.fromCharCode(65+index%26);
}
export function change(book:Book, edit:Edit) {
  const {section,index,row}=edit;
  const source=book[section];
  if(!Object.hasOwn(sections,section) || !Array.isArray(source) || !Number.isInteger(index) ||
    index<0 || index>source.length) throw Error('Fila no válida.');
  const before=source[index]??[];
  if(row===null){
    if(!before.length) throw Error('No hay datos en esta fila.');
    source[index]=[];
    return before;
  }
  const maxWidth=section==='GRUPOS'?source.reduce((w,r)=>Math.max(w,r.length),80):80;
  if(!Array.isArray(row) || row.length>maxWidth || !row.every(v=>typeof v==='string' && v.length<=3000 && !v.includes('\u0000')) ||
    !row.some(v=>v.trim())) throw Error('Comprueba los valores de la fila.');
  if(index>=sections[section].header && ['EQUIPOS','JUGADORES','Base de Datos'].includes(section) && (row[0]||row[1])){
    if(!row[0]?.trim() || !row[1]?.trim()) throw Error('Faltan el identificador o el nombre.');
    if(source.some((other,i)=>i!==index && other[0]===row[0])) throw Error('Ese identificador ya está en uso.');
  }
  source[index]=row;
  return before;
}
export function numbers(row:string[],indices:number[]){
  for(const i of indices) if(row[i] && !/^\d{1,6}$/.test(row[i])) throw Error('Usa enteros de cero a seis cifras en la columna '+column(i)+'.');
}
export function rename(book:Book,oldName:string,newName:string){
  if(!oldName || !newName || oldName===newName) return;
  if(!/[a-záéíóúñ]/i.test(oldName) || !/[a-záéíóúñ]/i.test(newName))throw Error("Usa un nombre completo.");
  for(const [name,rows] of Object.entries(book)){
    if(name==='Visitas'||name==='__torneo') continue;
    for(const row of rows) for(let i=0;i<row.length;i++){
      if(row[i]===oldName)row[i]=newName;
      else if(row[i]==='Equipo: '+oldName)row[i]='Equipo: '+newName;
    }
  }
}
