begin;

do $$
declare
  function_row record;
begin
  for function_row in
    select p.oid, p.oid::regprocedure as signature,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') as had_authenticated,
      has_function_privilege('service_role', p.oid, 'EXECUTE') as had_service_role
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and has_function_privilege('anon', p.oid, 'EXECUTE')
  loop
    execute format('revoke execute on function %s from public, anon', function_row.signature);
    if function_row.had_authenticated then
      execute format('grant execute on function %s to authenticated', function_row.signature);
    end if;
    if function_row.had_service_role then
      execute format('grant execute on function %s to service_role', function_row.signature);
    end if;
  end loop;
end $$;

commit;
