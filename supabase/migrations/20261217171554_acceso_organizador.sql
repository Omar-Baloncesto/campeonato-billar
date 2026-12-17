-- La cuenta principal conserva su clave inicial hasta que su titular la cambie.
-- La semilla aleatoria del organizador requiere además el secreto del servidor.
create table campeonato.control_acceso (
  unico boolean primary key default true check (unico),
  principal text,
  semilla uuid default gen_random_uuid(),
  equipo text,
  solicitado text,
  codigo text,
  vence timestamptz,
  aprobado timestamptz,
  ultimo_ingreso timestamptz
);
insert into campeonato.control_acceso default values;
create table campeonato.sesiones (
  huella text primary key,
  rol text not null check(rol in ('super','organizador')),
  equipo text,
  vence timestamptz not null
);
create table campeonato.intentos (
  origen text primary key,
  cantidad int not null,
  vence timestamptz not null
);
alter table campeonato.control_acceso enable row level security;
alter table campeonato.sesiones enable row level security;
alter table campeonato.intentos enable row level security;
revoke all on campeonato.control_acceso,campeonato.sesiones,campeonato.intentos from public,anon,authenticated;
grant select,update on campeonato.control_acceso to gestor_torneo;
grant select,insert,delete on campeonato.sesiones to gestor_torneo;
grant select,insert,update,delete on campeonato.intentos to gestor_torneo;
create policy acceso_privado on campeonato.control_acceso to gestor_torneo using(true) with check(true);
create policy sesiones_privadas on campeonato.sesiones to gestor_torneo using(true) with check(true);
create policy intentos_privados on campeonato.intentos to gestor_torneo using(true) with check(true);

-- Solo lo llama el servidor. Las claves y cookies en claro nunca viajan a la base.
create function campeonato.acceso(op text, p jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare a campeonato.control_acceso%rowtype; rol_actual text; n int;
begin
 if op='limite' then
   delete from campeonato.intentos where vence<=now();
   insert into campeonato.intentos as i values(p->>'origen',1,now()+interval '5 minutes')
     on conflict(origen) do update set cantidad=i.cantidad+1 returning cantidad into n;
   return to_jsonb(n<=24);
 end if;
 if op='salir' then
   delete from campeonato.sesiones where huella=p->>'token';
   return 'true'::jsonb;
 end if;
 if op in ('iniciar','revocar','generar','aprobar','principal') then
   select * into strict a from campeonato.control_acceso for update;
 elsif op='escribir' then
   select * into strict a from campeonato.control_acceso for share;
 else
   select * into strict a from campeonato.control_acceso;
 end if;
 if op='credenciales' then
   return jsonb_build_object('owner',a.principal,'seed',a.semilla);
 end if;
 if op='iniciar' then
   if p->>'owner' is distinct from a.principal then return 'false'::jsonb; end if;
   if p->>'rol'='organizador' then
     if a.semilla is null or a.semilla::text is distinct from p->>'seed' or p->>'equipo' is null then
       return 'false'::jsonb;
     end if;
     if a.equipo is null then
       if a.vence>now() and a.solicitado is distinct from p->>'equipo' then
         return '"ocupado"'::jsonb;
       end if;
       update campeonato.control_acceso set solicitado=p->>'equipo',codigo=p->>'codigo',vence=now()+interval '10 minutes';
       return '"pendiente"'::jsonb;
     end if;
     if a.equipo is distinct from p->>'equipo' then return '"otro"'::jsonb; end if;
     delete from campeonato.sesiones where rol='organizador';
     update campeonato.control_acceso set ultimo_ingreso=now();
   elsif p->>'rol' is distinct from 'super' then return 'false'::jsonb;
   end if;
   delete from campeonato.sesiones where vence<=now() or huella=p->>'token';
   insert into campeonato.sesiones values(p->>'nuevo',p->>'rol',case when p->>'rol'='organizador' then p->>'equipo' end,now()+interval '6 hours');
   return 'true'::jsonb;
 end if;
 select s.rol into rol_actual from campeonato.sesiones s
 where s.huella=p->>'token' and s.vence>now() and
   (s.rol='super' or (a.semilla is not null and s.equipo=a.equipo and s.equipo=p->>'equipo'));
 if op='sesion' then return coalesce(to_jsonb(rol_actual),'false'::jsonb); end if;
 if rol_actual is null then return 'false'::jsonb; end if;
 -- Revalidación bajo bloqueo en la misma transacción que guarda el resultado.
 if op='escribir' then
   if p->>'tipo'='editar_borrador' then
     return to_jsonb(campeonato.editar_borrador(p->>'c',(p->>'base')::uuid,(p->>'nueva')::uuid,nullif(p->'datos','null'::jsonb)));
   elsif p->>'tipo'='publicar' then
     return to_jsonb(campeonato.publicar(p->>'c',p->>'esperado',p->'datos',(p->>'base')::uuid));
   elsif p->>'tipo'='cambiar' and (rol_actual='super' or p->>'accion' in ('edit','archive')) then
     return to_jsonb(campeonato.cambiar(p->>'c',p->>'esperado',p->>'accion',(p->>'destino')::uuid,(p->>'version_destino')::int,p->'datos'));
   end if;
   return 'false'::jsonb;
 end if;
 if rol_actual<>'super' then return 'false'::jsonb; end if;
 if op='estado' then
   return jsonb_build_object('enabled',a.semilla is not null,'approved',a.aprobado,'last',a.ultimo_ingreso,
     'pending',case when a.vence>now() then a.vence end);
 end if;
 if a.principal is distinct from p->>'owner' then return 'false'::jsonb; end if;
 if op in ('revocar','generar') then
   update campeonato.control_acceso set semilla=case when op='generar' then gen_random_uuid() end,
     equipo=null,solicitado=null,codigo=null,vence=null,aprobado=null,ultimo_ingreso=null;
   delete from campeonato.sesiones where rol='organizador';
 elsif op='aprobar' then
   update campeonato.control_acceso set equipo=solicitado,aprobado=now(),solicitado=null,codigo=null,vence=null
    where codigo=p->>'codigo' and vence>now() and equipo is null and semilla is not null;
   if not found then return 'false'::jsonb; end if;
 elsif op='principal' and p->>'clave' is not null then
   update campeonato.control_acceso set principal=p->>'clave';
   delete from campeonato.sesiones where rol='super' and huella<>p->>'token';
 else return 'false'::jsonb;
 end if;
 return 'true'::jsonb;
end $$;
revoke all on function campeonato.acceso(text,jsonb) from public,anon,authenticated;
grant execute on function campeonato.acceso(text,jsonb) to gestor_torneo;
