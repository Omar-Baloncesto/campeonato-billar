import {dateText,toISO,time24,type Hours,type Match} from './competencia';
import type {Book} from './gestion-model';
import {matches} from './formato';
import {allocate} from './horarios';

const key=(r:string[])=>r[0]+'-'+r[1];
const daysOf=(s:string)=>s?s.split(','):[];
export function settings(b:Book):Hours{
  const meta=b.__torneo[0],games=matches(b);
  const dates=games.map(m=>toISO(m.date)).filter(dateText).sort();
  const start=meta[3]||dates[0]||new Date().toISOString().slice(0,10);
  return {start,end:meta[5]||dates.at(-1)||start,time:meta[8]||time24(games[0]?.time)||'17:00',
    until:meta[6]||'22:00',duration:Number(meta[9])||60,weekdays:meta[7]?daysOf(meta[7]).map(Number):[1,2,3,4,5,6,0],
    include:daysOf(meta[10]),exclude:daysOf(meta[11])};
}

export function replan(b:Book,s:Hours){
  const games=matches(b);
  const fixture=new Map(b.FIXTURE_GRUPOS.slice(1).map(r=>[key(r),r]));
  const calendar=new Map(b.Calendario.slice(3).map(r=>[r[3]?.replace(/^Grupo /,'')+'-'+r[4],r]));
  const tables=new Set([...fixture.values()].map(r=>r[8]||r[0])).size||1;
  const perTable=new Map<string,number>();
  const group:Match[][]=[],rounds=new Map<number,Match[]>();
  let last='';
  const priorDuration=Number(b.__torneo[0][9])||60;
  for(const m of games){
    if(m.done){
      const date=toISO(m.date),time=time24(m.time);
      if(dateText(date)){
        const end=new Date(date+'T'+(time||'23:59')+':00Z');
        end.setUTCMinutes(end.getUTCMinutes()+(time?priorDuration:1)-1);
        const stamp=end.toISOString().slice(0,16).replace('T','');
        if(stamp>last)last=stamp;
      }
    }else if(m.stage==='Grupos'){
      const f=fixture.get(key(b.RESULTADOS[m.index]));
      if(!f)throw Error('Falta la programación de '+m.label);
      const table=f[8]||f[0],i=perTable.get(table)||0;
      (group[i]??=[]).push(m);perTable.set(table,i+1);
    }else{
      const round=+b['Eliminación Simple'][m.index][0];
      const list=rounds.get(round)||[];list.push(m);rounds.set(round,list);
    }
  }
  const waves=group.slice();
  for(const round of [...rounds.keys()].sort((a,b)=>a-b)){
    const batch=rounds.get(round)!;
    for(let i=0;i<batch.length;i+=tables)waves.push(batch.slice(i,i+tables));
  }
  if(!waves.length)throw Error('Ya se resolvieron todos los partidos.');
  const slots=allocate(s,waves.length,last);
  const weekday=new Intl.DateTimeFormat('es-CO',{weekday:'long',timeZone:'UTC'});
  for(const [i,wave] of waves.entries()){
    const [date,time]=slots[i];
    for(const m of wave){
      if(m.stage==='Grupos'){
        const id=key(b.RESULTADOS[m.index]),f=fixture.get(id)!,cal=calendar.get(id);
        f[6]=date;f[7]=time;
        const day=weekday.format(new Date(toISO(date)));
        if(cal)cal.splice(0,3,date,day,time);
        else b.Calendario.push([date,day,time,'Grupo '+f[0],f[1],f[2],f[3],f[4],f[5]]);
      }else{
        const r=b['Eliminación Simple'][m.index];r[13]=date;r[14]=time;
      }
    }
  }
  const ordered=b.Calendario.slice(3).sort((a,b)=>(toISO(a[0])+time24(a[2])).localeCompare(toISO(b[0])+time24(b[2])));
  b.Calendario=[...b.Calendario.slice(0,3),...ordered];
  b.Calendario[1]=[ordered.length+' partidos · '+new Set(ordered.map(r=>r[0])).size+' días de juego'];
  const meta=b.__torneo[0];meta[3]=s.start;
  if(!meta[4])meta[4]='';
  meta.splice(5,7,s.end!,s.until!,s.weekdays!.join(','),s.time,String(s.duration),(s.include||[]).join(','),(s.exclude||[]).join(','));
}
