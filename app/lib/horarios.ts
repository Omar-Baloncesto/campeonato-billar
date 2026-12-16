import {dateText,validHour,type Setup} from './competencia';

const minutes=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3));
export function scheduleDays(s:Setup){
  if(!s.end||!dateText(s.end)||s.end<s.start)throw Error('La fecha final debe ser igual o posterior al inicio.');
  if(!s.until||!validHour(s.until)||minutes(s.until)-minutes(s.time)<s.duration)throw Error('La franja diaria debe permitir al menos una partida completa.');
  if(!Array.isArray(s.weekdays)||!s.weekdays.length)throw Error('Selecciona los días en que se puede jugar.');
  const days:string[]=[];
  for(let t=Date.parse(s.start);t<=Date.parse(s.end);t+=86400000){
    const d=new Date(t);
    if(s.weekdays.includes(d.getUTCDay()))days.push(dateText(d.toISOString().slice(0,10)));
  }
  if(!days.length)throw Error('Ninguno de los días seleccionados cae dentro del intervalo.');
  return days;
}

// Una mesa por grupo. Primero se completan los grupos y después cada ronda del cuadro.
export function timetable(s:Setup,buckets:number[][]){
  const dates=scheduleDays(s);
  const n=s.teams.length,rounds=Math.ceil(Math.log2(n)),tables=buckets.length;
  const starts=[0,Math.max(...buckets.map(g=>g.length*(g.length-1)/2))];
  for(let r=1;r<=rounds;r++){
    const games=2**(rounds-r)-(r===1?2**rounds-n:0);
    starts.push(starts[r]+Math.ceil(games/tables));
  }
  const slots=starts[rounds+1],capacity=Math.floor((minutes(s.until!)-minutes(s.time))/s.duration);
  if(capacity*dates.length<slots)throw Error('Se necesitan '+slots+' turnos y solo caben '+capacity*dates.length+'. Amplía el horario o selecciona más días.');
  return (round:number,position:number)=>{
    const turn=starts[round]+position;
    const day=dates.length>=slots?Math.round(turn*(dates.length-1)/(slots-1)):Math.floor(turn*dates.length/slots);
    const row=dates.length>=slots?0:turn-Math.ceil(day*slots/dates.length);
    const time=minutes(s.time)+row*s.duration;
    return [dates[day],String(Math.floor(time/60)).padStart(2,'0')+':'+String(time%60).padStart(2,'0')];
  };
}
