-- Ediciones independientes. No se modifican las tablas ni las funciones de los otros torneos.
create table campeonato.relampagos (
 id uuid primary key default gen_random_uuid(),
 creado timestamptz not null default clock_timestamp(),
 revision integer not null default 1,
 activo boolean not null default true,
 datos jsonb not null,
 invitacion text,
 anotador text,
 vence timestamptz
);
create unique index relampago_activo on campeonato.relampagos(activo) where activo;
alter table campeonato.relampagos enable row level security;
revoke all on campeonato.relampagos from public,anon,authenticated;
grant select,insert,update on campeonato.relampagos to gestor_torneo;
create policy relampago_privado on campeonato.relampagos to gestor_torneo using(true) with check(true);

create function campeonato.relam(op text, p jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 t campeonato.relampagos%rowtype;
 rol text := 'publico';
 previous jsonb;
begin
 if op='read' and p->>'id' is not null then
   select * into t from campeonato.relampagos where id=(p->>'id')::uuid;
 elsif op='read' then
   select * into t from campeonato.relampagos where activo;
 else
   perform 1 from campeonato.control_acceso for share;
   select * into t from campeonato.relampagos where activo for update;
 end if;
 if t.id is null then return 'null'::jsonb; end if;
 if t.activo then
   if p->>'token' is not null then rol:=campeonato.acceso('sesion',p)#>>'{}'; end if;
   if rol is null or rol not in ('super','organizador') then
     rol:=case when t.anotador=p->>'scorer' and t.vence>now() then 'anotador' else 'publico' end;
   end if;
 end if;
 if op='read' then
   select coalesce(jsonb_agg(jsonb_build_object('id',id,'title',datos#>>'{config,title}','day',datos#>>'{config,day}') order by creado desc),'[]'::jsonb)
   into previous from campeonato.relampagos where not activo;
   return jsonb_build_object('id',t.id,'revision',t.revision,'config',t.datos->'config','book',t.datos->'book',
      'history',previous,'role',rol,'codeStatus',case when rol='super' then
        case when t.vence>now() and t.anotador is not null then 'activo'
             when t.vence>now() and t.invitacion is not null then 'disponible' else 'inactivo' end end);
 end if;
 if (p->>'id') is distinct from t.id::text then return 'false'::jsonb; end if;
 if op='join' and t.vence>now() and t.invitacion=p->>'invite' and p->>'next' is not null then
   update campeonato.relampagos set invitacion=null,anotador=p->>'next',vence=now()+interval '16 hours' where id=t.id;
 elsif op in ('issue','revoke') and rol='super' then
   update campeonato.relampagos set anotador=null,
     invitacion=case when op='issue' then p->>'invite' end,
     vence=case when op='issue' then now()+interval '60 minutes' end where id=t.id;
 elsif (p->>'revision')::integer is distinct from t.revision then return 'false'::jsonb;
 elsif op='new' and rol in ('super','organizador') then
   update campeonato.relampagos set activo=false,invitacion=null,anotador=null,vence=null where id=t.id;
   insert into campeonato.relampagos(id,datos) values((p->>'newId')::uuid,p->'data');
 elsif (op='setup' and rol in ('super','organizador')) or (op='score' and rol in ('super','organizador','anotador')) then
   update campeonato.relampagos set datos=p->'data', revision=revision+1 where id=t.id;
 else return 'false'::jsonb;
 end if;
 return 'true'::jsonb;
end $$;
revoke all on function campeonato.relam(text,jsonb) from public,anon,authenticated;
grant execute on function campeonato.relam(text,jsonb) to gestor_torneo;
