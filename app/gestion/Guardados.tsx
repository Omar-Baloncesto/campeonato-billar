import {categories,type Archive,type Category} from '../lib/competencia';
import styles from './Guardados.module.css';

type Props={
  owner:boolean;
  published:Archive[];
  archives:Archive[];
  busy:boolean;
  open:(category:Category)=>void;
  manage:(action:'restore'|'trash'|'trashPublished'|'undo',item:Archive)=>void;
};

const dateFormat=new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Bogota'});

export default function Guardados({owner,published,archives,busy,open,manage}:Props){
  const saved=archives.filter(a=>!a.trash);
  const trash=archives.filter(a=>a.trash);
  function row(a:Archive,active:boolean){
    return <article key={a.id} className={'mg-top org-line '+styles.row} aria-label={a.title+' · '+categories[a.category]}>
      <div>
        <div className={styles.category}>
          <small>{categories[a.category]}</small>
          {!a.trash&&<span className={active?styles.public:styles.saved}>{active?'Publicado':'Archivado'}</span>}
        </div>
        <h3>{a.title}</h3>
        <time dateTime={a.date}>{a.trash?'Enviado a la papelera':'Último cambio'} · {dateFormat.format(new Date(a.date))}</time>
      </div>
      {a.trash?<button disabled={busy} onClick={()=>manage('undo',a)}>Recuperar</button>:
        <div className="mg-actions">
          {owner&&<button disabled={busy} className="mg-delete" onClick={()=>manage(active?'trashPublished':'trash',a)}>Borrar</button>}
          <button disabled={busy} className="mg-main" onClick={()=>active?open(a.category):manage('restore',a)}>
            {active?'Abrir torneo':'Abrir y publicar'}
          </button>
        </div>}
    </article>;
  }
  return <div className="org">
    <section className="org-card">
      <h2>{owner?'Torneos guardados':'Torneos publicados'}</h2>
      <p className={styles.note}>Cada torneo se guarda al publicarlo. Si publicas otro en la misma categoría, el anterior queda archivado con todos sus resultados.</p>
      {!published.length&&!saved.length&&<p>Aún no hay torneos guardados.</p>}
      {published.map(a=>row(a,true))}
      {saved.map(a=>row(a,false))}
    </section>
    {owner&&<details className="org-card">
      <summary>Papelera · {trash.length}</summary>
      <p className={styles.note}>Los torneos permanecen aquí hasta que los recuperes. Al recuperarlos vuelven al archivo y puedes elegir cuándo publicarlos.</p>
      {trash.map(a=>row(a,false))}
    </details>}
  </div>;
}
