-- Conserva las secciones originales y sus versiones como respaldo de la transición.
create table campeonato.torneos (
 id uuid primary key default gen_random_uuid(),
 categoria text not null check(categoria in ('primera','segunda','parejas')),
 estado text not null check(estado in ('activo','guardado','papelera')),
 libro jsonb not null check(libro ? '__torneo' and libro ? 'RESULTADOS'),
 revision integer not null default 1,
 actualizado timestamptz not null default now()
);
create unique index un_activo_por_categoria on campeonato.torneos(categoria) where estado='activo';
create table campeonato.versiones (
 torneo uuid not null references campeonato.torneos(id), revision integer not null,
 estado text not null, libro jsonb not null, fecha timestamptz not null default now(),
 primary key(torneo,revision)
);
alter table campeonato.torneos enable row level security;
alter table campeonato.versiones enable row level security;
revoke all on campeonato.torneos,campeonato.versiones from public,anon,authenticated;
grant select,insert,update(estado,libro,revision,actualizado) on campeonato.torneos to gestor_torneo;
grant insert on campeonato.versiones to gestor_torneo;
create policy gestion_torneos on campeonato.torneos to gestor_torneo using(true) with check(true);
create policy registro_torneos on campeonato.versiones for insert to gestor_torneo with check(revision>0);

insert into campeonato.torneos(categoria,estado,libro,actualizado)
select case when libro#>>'{__torneo,0,2}'='Parejas' then 'parejas'
       when libro#>>'{CONFIGURACION,4,1}'='Segunda' then 'segunda' else 'primera' end, estado,libro,fecha
from (
 select 'activo' as estado,jsonb_object_agg(nombre,datos) as libro,now() as fecha
 from campeonato.secciones where nombre<>'Visitas'
 union all select 'guardado',libro,fecha from campeonato.ediciones
) as copias;

create function campeonato.registrar_version() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 insert into campeonato.versiones(torneo,revision,estado,libro)
 values(old.id,old.revision,old.estado,old.libro);
 new.revision:=old.revision+1;
 new.actualizado:=now();
 return new;
end $$;
create trigger cambio_torneo before update on campeonato.torneos
for each row execute function campeonato.registrar_version();

create function campeonato.panel(c text, vista text) returns jsonb
language sql stable security invoker set search_path='' as $$
 with activos as (select * from campeonato.torneos where estado='activo'),
 t as (select * from activos where categoria=c or vista<>'admin'
       order by (categoria=c) desc, case categoria when 'primera' then 1 when 'segunda' then 2 else 3 end limit 1)
 select jsonb_build_object(
  'id',(select id from t),'category',coalesce((select categoria from t),c),
  'revision',coalesce((select revision from t),0),
  'title',(select libro#>>'{__torneo,0,1}' from t),'mode',(select libro#>>'{__torneo,0,2}' from t),
  'active',coalesce((select jsonb_object_agg(categoria,id::text||':'||revision) from activos),'{}'::jsonb),
  'book',case when vista='estado' then null when exists(select from t) then (select libro from t)
   when vista='admin' then coalesce((select libro from campeonato.torneos where categoria=c and estado='guardado'
    order by actualizado desc limit 1),(select jsonb_object_agg(nombre,datos) from campeonato.secciones where nombre<>'Visitas')) end,
  'archives',case when vista='admin' then coalesce((select jsonb_agg(jsonb_build_object(
    'id',id,'revision',revision,'category',categoria,'trash',estado='papelera','date',actualizado,
    'title',libro#>>'{__torneo,0,1}','mode',libro#>>'{__torneo,0,2}') order by actualizado desc)
    from campeonato.torneos where estado<>'activo'),'[]'::jsonb) end
 )
$$;

create function campeonato.cambiar(c text, esperado text, accion text, destino uuid, version_destino integer, datos jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare actual campeonato.torneos%rowtype;
begin
 if c not in ('primera','segunda','parejas') then raise exception 'categoria'; end if;
 perform pg_advisory_xact_lock(37702,hashtext(c));
 select * into actual from campeonato.torneos where categoria=c and estado='activo' for update;
 if (actual.id::text||':'||actual.revision) is distinct from esperado then
   raise exception 'version_conflict' using errcode='40001';
 end if;
 if accion in ('archive','new','restore') and actual.id is not null then
   update campeonato.torneos set estado='guardado' where id=actual.id;
 end if;
 if accion='new' then
   insert into campeonato.torneos(categoria,estado,libro) values(c,'activo',datos);
 elsif accion in ('restore','trash','undo') then
   update campeonato.torneos set estado=case accion when 'restore' then 'activo' when 'trash' then 'papelera' else 'guardado' end
    where id=destino and revision=version_destino and categoria=c
    and estado=case when accion='undo' then 'papelera' else 'guardado' end;
   if not found then raise exception 'version_conflict' using errcode='40001'; end if;
 elsif accion='edit' and actual.id is not null then
   update campeonato.torneos set libro=datos where id=actual.id;
 elsif accion<>'archive' or actual.id is null then
   raise exception 'accion';
 end if;
 return true;
end $$;
revoke all on function campeonato.registrar_version(),campeonato.panel(text,text),campeonato.cambiar(text,text,text,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function campeonato.panel(text,text),campeonato.cambiar(text,text,text,uuid,integer,jsonb) to gestor_torneo;
