import {integer,type Setup} from './competencia';

// Los números de grupo son los que ve el organizador, desde 1.
export function suggested(n:number,size:number){
  if(n<2)return 1;
  const lower=Math.max(1,Math.floor(n/size)),upper=lower+1;
  // Minimizar primero la mayor desviación y, en empate, las plazas de diferencia.
  const extra=Math.ceil(n/lower)-size,short=size-Math.floor(n/upper);
  const closest=extra<short||(extra===short&&n-lower*size<=upper*size-n)?lower:upper;
  return Math.min(Math.floor(n/2),closest);
}

export function balanced(n:number,count:number,random=false){
  integer(count,1,Math.floor(n/2),'La cantidad de grupos');
  const choices=Array.from({length:n},(_,i)=>1+i%count);
  if(random)for(let i=n-1;i>0;i--){
    const j=Math.floor(crypto.getRandomValues(new Uint32Array(1))[0]/4294967296*(i+1));
    [choices[i],choices[j]]=[choices[j],choices[i]];
  }
  return choices;
}

export function bucketsFor(s:Setup){
  const n=s.teams.length;
  if(n<2)throw Error(s.mode==='Parejas'?'Inscribe al menos dos parejas completas.':'Inscribe al menos dos jugadores.');
  if(!Number.isSafeInteger(s.size)||s.size<2)throw Error('El tamaño sugerido debe ser de al menos dos.');
  const count=s.groupCount??suggested(n,s.size);
  integer(count,1,Math.floor(n/2),'La cantidad de grupos');
  const assignment=s.assignment===undefined?balanced(n,count):s.assignment;
  if(!Array.isArray(assignment)||assignment.length!==n)throw Error('Asigna un grupo a cada inscripción.');
  const buckets=Array.from({length:count},()=>[] as number[]);
  for(let i=0;i<n;i++){
    const group=assignment[i];
    if(!Number.isInteger(group)||group<1||group>count)throw Error('Selecciona un grupo válido para '+s.teams[i].name+'.');
    buckets[group-1].push(i);
  }
  const short=buckets.findIndex(g=>g.length<2);
  if(short>=0)throw Error('El grupo '+(short+1)+' necesita al menos dos '+(s.mode==='Parejas'?'parejas.':'jugadores.'));
  return buckets;
}

// Se conserva la disposición de columnas del libro original cuando hay hasta cinco inscritos por grupo.
export function headers(slots:number){
  const fields=(prefix:string)=>Array.from({length:slots},(_,i)=>prefix+' P'+(i+1));
  return ['No','Jugador',...fields('CA'),'TOTAL CA',...fields('CR'),'TOTAL CR','DIF %',...fields('PTS'),
    'TOTAL PTS','PTS x PARTIDO','VENTAJA x PARTIDO','ORDEN GRUPO','CLASIF GRAL'];
}
