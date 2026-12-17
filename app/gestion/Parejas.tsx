import {stageStyle} from '../lib/stageColors';
import { CalendarDays, Layers, UsersRound } from 'lucide-react';
import type { Entry, Match, Setup } from '../lib/competencia';
import styles from './Parejas.module.css';

function CategoryMark({category='Primera'}:{category?:string}){
  const first=category!=='Segunda';
  return <abbr className={first?styles.first:styles.second} title={category} aria-label={category}>{first?'1ª':'2ª'}</abbr>;
}

function PairRow({team}:{team:Entry}){
  return <li className={styles.row}>
    <div className={styles.members}>
      <div><CategoryMark category={team.category}/><strong>{team.name}</strong></div>
      <div><CategoryMark category={team.partnerCategory}/><strong>{team.partner}</strong></div>
    </div>
    <div className={styles.goal} title="Meta de carambolas"><small>Meta</small><b>{team.goal}</b></div>
  </li>;
}

export function PairList({teams}:{teams:Entry[]}){
  return <ul className={styles.list}>{teams.map((team,i)=><PairRow key={i} team={team}/>)}</ul>;
}

export function PairGroups({teams,buckets,manual=false}:{teams:Entry[];buckets:number[][];manual?:boolean}){
  return <div className={styles.board} aria-live={manual?'polite':undefined}>
    <div className={styles.legend}>
      <div><CategoryMark category="Primera"/> Primera</div>
      <div><CategoryMark category="Segunda"/> Segunda</div>
      <div>Meta en carambolas</div>
    </div>
    <div className={'org-buckets '+styles.groups+(manual?' '+styles.manual:'')}>
      {buckets.map((group,i)=><section className={styles.group} key={i} aria-label={'Grupo '+(i+1)}>
        <div className={styles.bar} style={stageStyle(i+1)}>
          <h3>Grupo {i+1}</h3>
          <span>{group.length} {group.length===1?'pareja':'parejas'}</span>
        </div>
        <PairList teams={group.map(index=>teams[index])}/>
        {group.length<2&&<div className={styles.missing}>{group.length?'Falta 1 pareja':'Faltan 2 parejas'}</div>}
      </section>)}
    </div>
  </div>;
}

export function PairHeading({setup,matchCount}:{setup:Setup;matchCount:number}){
  return <div className={styles.heading}>
    <div><small>Vista previa</small><h2>{setup.title}</h2></div>
    <div className={styles.stats}>
      <div><UsersRound aria-hidden size={17}/>{setup.teams.length} parejas</div>
      <div><Layers aria-hidden size={17}/>{setup.groupCount} {setup.groupCount===1?'grupo':'grupos'}</div>
      <div><CalendarDays aria-hidden size={17}/>{matchCount} partidos</div>
    </div>
  </div>;
}

function Opponent({name}:{name:string}){
  return <div>{name?name.split(' / ').map((n,i)=><div key={i}>{n}</div>):<em>Por definir</em>}</div>;
}

export function PairMatch({match}:{match:Match}){
  return <div className={styles.game}>
    <strong>{match.label}</strong>
    <div className={styles.sides}>
      <Opponent name={match.home}/><span>vs.</span><Opponent name={match.away}/>
    </div>
  </div>;
}
