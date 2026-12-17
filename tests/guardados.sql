-- Ejecutar en una base local después de las migraciones.
begin;
set local role gestor_torneo;
do $$
declare
 c text;
 p jsonb;
 item jsonb;
 anterior uuid;
 version_anterior integer;
 libro jsonb := '{"__torneo":[["","Prueba","Individual"]],"RESULTADOS":[["12","9"]]}';
begin
 foreach c in array array['primera','segunda','parejas'] loop
   p:=campeonato.panel(c,'admin');
   perform campeonato.publicar(c,p->'active'->>c,libro,(campeonato.borrador(c)->>'revision')::uuid);
 end loop;
 p:=campeonato.panel('primera','admin');
 assert jsonb_array_length(p->'published')=3;
 assert campeonato.panel('segunda','publico')->>'published' is null;
 select value into strict item from jsonb_array_elements(p->'published') where value->>'category'='segunda';
 anterior:=(item->>'id')::uuid;
 version_anterior:=(item->>'revision')::int;
 perform campeonato.cambiar('segunda',p->'active'->>'segunda','new',null,null,libro);
 p:=campeonato.panel('parejas','admin');
 assert jsonb_array_length(p->'published')=3;
 assert (select count(*) from jsonb_array_elements(p->'archives') where value->>'id'=anterior::text)=1;
 begin
   perform campeonato.cambiar('segunda',p->'active'->>'segunda','trashPublished',anterior,version_anterior,null);
   raise exception 'Se aceptó un torneo que ya no está publicado';
 exception when serialization_failure then null;
 end;
 select value into strict item from jsonb_array_elements(p->'published') where value->>'category'='segunda';
 perform campeonato.cambiar('segunda',p->'active'->>'segunda','trashPublished',(item->>'id')::uuid,(item->>'revision')::int,null);
 p:=campeonato.panel('primera','admin');
 assert jsonb_array_length(p->'published')=2;
 assert not (p->'active' ? 'segunda');
 select value into strict item from jsonb_array_elements(p->'archives') where value->>'id'=item->>'id' and (value->>'trash')::boolean;
 perform campeonato.cambiar('segunda',null,'undo',(item->>'id')::uuid,(item->>'revision')::int,null);
 p:=campeonato.panel('segunda','admin');
 select value into strict item from jsonb_array_elements(p->'archives') where value->>'id'=item->>'id' and not (value->>'trash')::boolean;
 perform campeonato.cambiar('segunda',null,'restore',(item->>'id')::uuid,(item->>'revision')::int,null);
 p:=campeonato.panel('segunda','admin');
 assert p->'book'=libro;
 assert p->>'id'=item->>'id';
 assert jsonb_array_length(p->'published')=3;
 assert not exists(select from jsonb_array_elements(p->'archives') where value->>'id'=p->>'id');
end $$;
rollback;
