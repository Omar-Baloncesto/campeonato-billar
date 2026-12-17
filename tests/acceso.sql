-- Datos ficticios en una transacción local, sin cambiar los torneos.
begin;
set local role gestor_torneo;
do $$
declare
 admin jsonb:=jsonb_build_object('token',gen_random_uuid());
 invitado jsonb:=jsonb_build_object('token',gen_random_uuid(),'equipo',gen_random_uuid());
 otro jsonb:=jsonb_build_object('token',gen_random_uuid(),'equipo',gen_random_uuid());
 config jsonb;
 intento jsonb;
begin
 config:=campeonato.acceso('credenciales','{}');
 assert campeonato.acceso('iniciar',config||jsonb_build_object('rol','super','nuevo',admin->>'token'))='true';
 assert campeonato.acceso('sesion',admin)='"super"';
 assert campeonato.acceso('generar',admin||config)='true';
 config:=campeonato.acceso('credenciales','{}');
 intento:=config||jsonb_build_object('rol','organizador','equipo',invitado->>'equipo',
     'nuevo',invitado->>'token','codigo','uno');
 assert campeonato.acceso('iniciar',intento)='"pendiente"';
 assert campeonato.acceso('sesion',invitado)='false';
 assert campeonato.acceso('aprobar',admin||config||'{"codigo":"otro"}')='false';
 assert campeonato.acceso('aprobar',admin||config||'{"codigo":"uno"}')='true';
 assert campeonato.acceso('iniciar',intento)='true';
 assert campeonato.acceso('sesion',invitado)='"organizador"';
 assert campeonato.acceso('sesion',invitado||jsonb_build_object('equipo',otro->>'equipo'))='false';
 assert campeonato.acceso('iniciar',intento||otro)='"otro"';
 assert campeonato.acceso('estado',invitado)='false';
 assert campeonato.acceso('principal',invitado||config||'{"clave":"ficticia"}')='false';
 assert campeonato.acceso('escribir',invitado||'{"tipo":"cambiar","accion":"trashPublished"}')='false';
 assert campeonato.acceso('revocar',admin||config)='true';
 assert campeonato.acceso('sesion',invitado)='false';
 assert campeonato.acceso('escribir',invitado||'{"tipo":"publicar"}')='false';
 assert campeonato.acceso('iniciar',intento)='false';
 assert campeonato.acceso('sesion',admin)='"super"';
 assert campeonato.acceso('salir',admin)='true';
 assert campeonato.acceso('sesion',admin)='false';
end $$;
rollback;
