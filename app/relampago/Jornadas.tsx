'use client';
import {useState} from 'react';
import type {Book} from '../lib/gestion-model';
import type {Match} from '../lib/competencia';
import {keyOf,pairNumbers,turn,type Lightning} from '../lib/relampago';
import {phaseOf,stageStyle} from '../lib/stageColors';
import {Trophy,Layers} from 'lucide-react';

function info(c:Lightning,m:Match){
  if(m.stage==='Grupos'){
    const {round,batch,batches,table}=turn(c,m.index);
    return {color:round,table,name:'Jornada '+round+(batches>1?' · Tanda '+batch:'')};
  }
  const semi=m.index!==7;
  const number=Number(m.label.split(' · ')[1]);
  return {color:m.label,table:Math.min(c.tables,number),name:semi?'Semifinales'+(c.tables===1?' · '+number:''):phaseOf(m.label)};
}
type Props={book:Book;games:Match[];config:Lightning;editRound?:(round:number)=>void;open?:(m:Match,label:string,quick?:boolean)=>void};
export default function Jornadas({book,games,config,open,editRound}:Props){
  const [view,filter]=useState('actual');
  const numbers=pairNumbers(config);
  const blocks=new Map<string,Match[]>();
  for(const m of games){
    const {name}=info(config,m);
    if(!blocks.has(name))blocks.set(name,[]);
    blocks.get(name)!.push(m);
  }
  const entries=[...blocks];
  const current=entries.find(([,games])=>games.some(m=>!m.done))?.[0]||entries.at(-1)?.[0];
  const selected=blocks.has(view)||view==='todas'?view:current;
  return <section className="org-card org-matches">
    <div className="mg-top"><h2>Partidos</h2>
      <select aria-label="Mostrar jornada" value={view} onChange={e=>filter(e.target.value)}>
        <option value="actual">En curso · {current}</option>
        <option value="todas">Todas las partidas</option>
        {entries.map(([name])=><option key={name}>{name}</option>)}
      </select>
    </div>
    {open&&<div className="rl-jump" role="group" aria-label="Editar marcadores por jornada">
      <strong>Editar marcadores y W.O.</strong>
      <div>
        {entries.map(([name])=><button type="button" key={name} aria-pressed={selected===name}
          onClick={()=>filter(name===current?'actual':name)}>{name}</button>)}
      </div>
      {view!=='actual'&&current&&<button type="button" onClick={()=>filter('actual')}>Volver a la jornada en curso · {current}</button>}
    </div>}
    {entries.map(([name,games])=>{
      if(selected!=='todas'&&name!==selected)return null;
      const first=info(config,games[0]);
      const remaining=games.filter(m=>!m.done).length;
      const stop=games.find(m=>m.done&&!m.absent&&m.scores.some((v,i)=>+v===Number(m.goals?.[i])));
      return <div key={name} className="rl-round">
        <div className="mg-top"><h3>{name}</h3>
          {editRound&&remaining>0&&typeof first.color==='number'&&<button onClick={()=>editRound(turn(config,games[0].index).round)}>Editar cruces</button>}
          <span>{games[0].time&&games[0].time+' · '}{games.length-remaining} de {games.length}</span></div>
        {open&&!stop&&remaining>0&&games.length>1&&!games[0].blocked&&<p>Anota primero la mesa que alcanzó la meta. Luego registra el marcador de cada una de las demás mesas al corte.</p>}
        {stop&&remaining>0&&<p className="rl-stop" role="status">Meta alcanzada en la mesa {info(config,stop).table}. Se detiene toda la tanda. {open?'Registra los demás marcadores al corte.':''}</p>}
        {games.map(m=>{
          const {table}=info(config,m);
          const label=name+' · Mesa '+table;
          const group=m.stage==='Grupos';
          const winner=book[group?'RESULTADOS':'Eliminación Simple'][m.index][10];
          return <article className="org-game phase phase-card" key={keyOf(m)} style={stageStyle(first.color)}>
            <div className="org-game-meta">
              <span className="phase-tag">{group?<Layers size={14}/>:<Trophy size={14}/>}Mesa {table}</span>
              <span>{group?'Partida '+m.index:m.index===7?'Final':m.label}</span>
              <span className="org-kickoff">{m.automatic?'W.O. general':m.absent==='AB'?'Doble W.O.':m.absent?'W.O.':m.done?winner==='EMPATE'?'Empate':'Finalizada':m.blocked?'Por definir':'Pendiente'}</span>
            </div>
            <div className="org-players">
              {[m.home,m.away].map((n,i)=><div key={i} className="org-side">
                <strong>{n&&<span className="rl-group-id">G{numbers.get(n)}</span>}{n&&n===winner&&!m.absent&&<span className="rl-win">Ganó</span>}{n||(m.index===7?'Ganador semifinal '+(i+1):((i?4-(m.index-3):m.index-2)+'.º de la tabla'))}</strong>
                {m.goals?.[i]&&<span>Meta {m.goals[i]}</span>}
                <b className={m.absent?'org-outcome':''}>{m.absent?m.absent.includes(i?'B':'A')?'Ausente':'Gana':m.scores[i]||'–'}</b>
              </div>)}
            </div>
            {open&&m.automatic&&<small>Para cambiar este W.O. general, corrige las ausencias originales en sus jornadas.</small>}
            {open&&!m.blocked&&!m.automatic&&<div className="rl-mark-actions">
              <button type="button" onClick={()=>open(m,label)}>{m.done?'Editar':'Registrar'}</button>
              <button type="button" onClick={()=>open(m,label,true)}>W.O.</button>
            </div>}
          </article>;
        })}
      </div>;
    })}
    {!entries.length&&<p>Sin partidas disponibles.</p>}
  </section>;
}
