-- Los borradores solo se consultan desde el panel autenticado.
create table campeonato.borradores (
 categoria text primary key check(categoria in ('primera','segunda','parejas')),
 revision uuid not null default gen_random_uuid(),
 contenido jsonb check(contenido is null or (jsonb_typeof(contenido)='object' and contenido ? 'setup')),
 actualizado timestamptz not null default now()
);
insert into campeonato.borradores(categoria) values ('primera'),('segunda'),('parejas');
alter table campeonato.borradores enable row level security;
revoke all on campeonato.borradores from public,anon,authenticated;
grant select,update(revision,contenido,actualizado) on campeonato.borradores to gestor_torneo;
create policy leer_borrador on campeonato.borradores for select to gestor_torneo using(true);
create policy editar_borrador on campeonato.borradores for update to gestor_torneo using(true) with check(true);

create function campeonato.borrador(c text) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('revision',revision,'data',contenido,
   'filled',(select coalesce(jsonb_agg(categoria),'[]'::jsonb) from campeonato.borradores where contenido is not null))
 from campeonato.borradores where categoria=c
$$;

create function campeonato.editar_borrador(c text,base uuid,nueva uuid,datos jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update campeonato.borradores set revision=nueva,contenido=datos,actualizado=now()
 where categoria=c and revision=base and base<>nueva;
 if found then return true; end if;
 return exists(select from campeonato.borradores where categoria=c and revision=nueva and contenido is not distinct from datos);
end $$;

-- Publicar y retirar el borrador es una operación indivisible.
create function campeonato.publicar(c text,esperado text,datos jsonb,base uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update campeonato.borradores set revision=gen_random_uuid(),contenido=null,actualizado=now()
 where categoria=c and (revision=base or (base is null and contenido is null));
 if not found then raise exception 'version_conflict' using errcode='40001'; end if;
 return campeonato.cambiar(c,esperado,'new',null,null,datos);
end $$;
revoke all on function campeonato.borrador(text),campeonato.editar_borrador(text,uuid,uuid,jsonb),campeonato.publicar(text,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function campeonato.borrador(text),campeonato.editar_borrador(text,uuid,uuid,jsonb),campeonato.publicar(text,text,jsonb,uuid) to gestor_torneo;
