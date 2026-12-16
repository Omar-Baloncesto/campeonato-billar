// Mundial UMB individual de tres bandas, secciones 4–6. El club conserva
// su cuadro abierto y extiende los bloques de primeros y segundos a todos los puestos.
export type Standing={
  pts:number;car:number;entries:number;order:number;runs:number[];
  missingRuns:boolean;reason:string;tie:string;
};

export function validateRuns(row:string[]){
  for(const [col,score] of [[16,3],[17,7]]){
    const value=row[col]?.trim();
    if(!value)continue;
    if(value.length>3000||!/^\d{1,3}(\s*[,;]\s*\d{1,3})*$/.test(value))
      throw Error('Indica la serie mayor o varias series separadas por comas.');
    const runs=value.split(/[,;]/).map(Number);
    if(!row[score]||!+row[score+1]||runs.length>+row[score+1]||
      runs.some(n=>n===0&&+row[score]>0)||runs.reduce((n,v)=>n+v,0)>+row[score])
      throw Error('Las series deben coincidir con las carambolas y entradas de '+row[score-1]+'.');
    row[col]=runs.sort((a,b)=>b-a).join(', ');
  }
}

function compareAverage(a:Standing,b:Standing){
  if(!a.entries||!b.entries)return Number(!!b.entries)-Number(!!a.entries);
  // Art. 75.3: conservar toda la precisión para deshacer empates a tres decimales.
  return b.car*a.entries-a.car*b.entries;
}

function compareRuns(a:Standing,b:Standing){
  for(let i=0;i<Math.max(a.runs.length,b.runs.length);i++){
    const diff=(b.runs[i]??0)-(a.runs[i]??0);
    if(diff)return diff;
  }
  return 0;
}

export function orderStandings<T extends Standing>(players:T[],global=false){
  const compare=(a:T,b:T)=>Number(!!a.reason)-Number(!!b.reason)||
    (global?a.order-b.order:0)||b.pts-a.pts||compareAverage(a,b);
  players.sort(compare);
  // Evitar que la ausencia de una planilla se interprete como una serie de cero.
  for(let i=0;i<players.length;){
    let end=i+1;
    while(end<players.length&&compare(players[i],players[end])===0)end++;
    if(end>i+1&&!players[i].reason&&(players[i].entries||players[i].pts)){
      const block=players.slice(i,end);
      if(block.some(p=>p.missingRuns)){
        for(const p of block)p.tie='Falta serie';
      }else{
        block.sort(compareRuns);
        block.forEach((p,j)=>{
          players[i+j]=p;
          if(j&&compareRuns(p,block[j-1])===0)p.tie=block[j-1].tie='Empate';
        });
      }
    }
    i=end;
  }
  if(!global)players.forEach((p,i)=>{p.order=i+1;});
}
