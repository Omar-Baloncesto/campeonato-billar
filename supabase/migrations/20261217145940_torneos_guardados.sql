-- Cada publicación ya crea una fila persistente. El organizador también
-- necesita el resumen de las activas, sin descargar los libros de otras categorías.
create or replace function campeonato.panel(c text, vista text) returns jsonb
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
  'published',case when vista='admin' then coalesce((select jsonb_agg(jsonb_build_object(
    'id',id,'revision',revision,'category',categoria,'trash',false,'date',actualizado,
    'title',libro#>>'{__torneo,0,1}','mode',libro#>>'{__torneo,0,2}')
    order by case categoria when 'primera' then 1 when 'segunda' then 2 else 3 end)
    from activos),'[]'::jsonb) end,
  'archives',case when vista='admin' then coalesce((select jsonb_agg(jsonb_build_object(
    'id',id,'revision',revision,'category',categoria,'trash',estado='papelera','date',actualizado,
    'title',libro#>>'{__torneo,0,1}','mode',libro#>>'{__torneo,0,2}') order by actualizado desc)
    from campeonato.torneos where estado<>'activo'),'[]'::jsonb) end
 )
$$;

create or replace function campeonato.cambiar(c text, esperado text, accion text, destino uuid, version_destino integer, datos jsonb)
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
 elsif accion='trashPublished' then
   -- Retirar de la vista pública y mover a la papelera en un solo cambio de estado.
   update campeonato.torneos set estado='papelera'
    where id=actual.id and id=destino and revision=version_destino and categoria=c and estado='activo';
   if not found then raise exception 'version_conflict' using errcode='40001'; end if;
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
