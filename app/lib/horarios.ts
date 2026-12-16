import {dateText,validHour,integer,type Hours,type Setup} from './competencia';

const minutes=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3));
export function scheduleDays(s:Hours){
  integer(s.duration,5,360,'La duración');
  if(!dateText(s.start)||!validHour(s.time))throw Error('Revisa la fecha y hora de inicio.');
  if(!s.end||!dateText(s.end)||s.end<s.start)throw Error('La fecha final debe ser igual o posterior al inicio.');
  if(!s.until||!validHour(s.until)||minutes(s.until)-minutes(s.time)<s.duration)throw Error('La franja diaria debe permitir al menos una partida completa.');
  if(!Array.isArray(s.weekdays)||(!s.weekdays.length&&!s.include?.length))throw Error('Selecciona los días en que se puede jugar.');
  if(s.weekdays.some(v=>!Number.isInteger(v)||v<0||v>6))throw Error('Día inválido.');
  for(const dates of [s.include||[],s.exclude||[]]){
    if(!Array.isArray(dates)||dates.some(d=>!dateText(d)||d<s.start||d>s.end!))throw Error('Revisa las fechas excepcionales del torneo.');
  }
  const include=new Set(s.include),exclude=new Set(s.exclude);
  const days:string[]=[];
  for(let t=Date.parse(s.start);t<=Date.parse(s.end);t+=86400000){
    const d=new Date(t);
    const iso=d.toISOString().slice(0,10);
    if(!exclude.has(iso)&&(include.has(iso)||s.weekdays.includes(d.getUTCDay())))days.push(dateText(d.toISOString().slice(0,10)));
  }
  if(!days.length)throw Error('Ninguno de los días seleccionados cae dentro del intervalo.');
  return days;
}

// Una mesa por grupo. Primero se completan los grupos y después cada ronda del cuadro.
export function timetable(s:Setup,buckets:number[][]){
  const n=s.teams.length,rounds=Math.ceil(Math.log2(n)),tables=buckets.length;
  const starts=[0,Math.max(...buckets.map(g=>g.length*(g.length-1)/2))];
  for(let r=1;r<=rounds;r++){
    const games=2**(rounds-r)-(r===1?2**rounds-n:0);
    starts.push(starts[r]+Math.ceil(games/tables));
  }
  const slots=allocate(s,starts[rounds+1]);
  return (round:number,position:number)=>slots[starts[round]+position];
}

// Repartir turnos completos entre los días disponibles, respetando el último partido cerrado.
export function allocate(s:Hours,count:number,after=''){
  const days=scheduleDays(s);
  const start=minutes(s.time),close=minutes(s.until!);
  const day=after.slice(0,10),last=after?minutes(after.slice(10)):-1;
  const first=(date:string)=>date.split('/').reverse().join('-')===day?
    start+Math.max(0,Math.floor((last-start)/s.duration)+1)*s.duration:start;
  const available=days.filter(date=>date.split('/').reverse().join('-')>=day&&first(date)+s.duration<=close);
  const capacity=available.reduce((sum,date)=>sum+Math.floor((close-first(date))/s.duration),0);
  if(capacity<count)throw Error('Se necesitan '+count+' turnos y solo caben '+capacity+'. Amplía el horario o selecciona más días.');
  const slot=(date:string,m=first(date))=>[date,String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')];
  if(count<=available.length)return Array.from({length:count},(_,i)=>slot(available[count===1?0:Math.round(i*(available.length-1)/(count-1))]));
  const output:string[][]=[];
  for(const [i,date] of available.entries()){
    const n=Math.ceil((count-output.length)/(available.length-i));
    for(let j=0,m=first(date);j<n&&m+s.duration<=close;j++,m+=s.duration)output.push(slot(date,m));
  }
  return output;
}
