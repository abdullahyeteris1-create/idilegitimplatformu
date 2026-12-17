do $$
declare
  target_table text;
begin
  foreach target_table in array array['text_library','question_library','reading_tests'] loop
    if has_table_privilege('anon', format('public.%I', target_table), 'select') then raise exception 'anon SELECT remained on %', target_table; end if;
    if has_table_privilege('public', format('public.%I', target_table), 'select') then raise exception 'PUBLIC SELECT remained on %', target_table; end if;
    if exists (select 1 from pg_policies where schemaname='public' and tablename=target_table and ('anon'=any(roles) or 'public'=any(roles))) then raise exception 'anon/PUBLIC policy remained on %', target_table; end if;
    if not has_table_privilege('service_role', format('public.%I', target_table), 'select') then raise exception 'service_role SELECT lost on %', target_table; end if;
    if exists (select 1 from information_schema.column_privileges cp where cp.table_schema='public' and cp.table_name=target_table and cp.grantee in ('anon','PUBLIC')) then raise exception 'anon/PUBLIC column grant remained on %', target_table; end if;
  end loop;
  foreach target_table in array array['courses','daily_assignment_items','daily_assignments','lessons','measurements','reports','schedules'] loop
    if has_table_privilege('anon', format('public.%I', target_table), 'select') then raise exception 'anon SELECT remained on %', target_table; end if;
    if has_table_privilege('public', format('public.%I', target_table), 'select') then raise exception 'PUBLIC SELECT remained on %', target_table; end if;
    if exists (select 1 from pg_policies where schemaname='public' and tablename=target_table and ('anon'=any(roles) or 'public'=any(roles))) then raise exception 'anon/PUBLIC policy remained on %', target_table; end if;
    if not has_table_privilege('service_role', format('public.%I', target_table), 'select') then raise exception 'service_role SELECT lost on %', target_table; end if;
    if exists (select 1 from information_schema.column_privileges cp where cp.table_schema='public' and cp.table_name=target_table and cp.grantee in ('anon','PUBLIC')) then raise exception 'anon/PUBLIC column grant remained on %', target_table; end if;
  end loop;
  foreach target_table in array array['students','exercise_results'] loop
    if has_table_privilege('anon', format('public.%I', target_table), 'select') then raise exception 'anon SELECT remained on %', target_table; end if;
    if has_table_privilege('public', format('public.%I', target_table), 'select') then raise exception 'PUBLIC SELECT remained on %', target_table; end if;
    if exists (select 1 from pg_policies where schemaname='public' and tablename=target_table and ('anon'=any(roles) or 'public'=any(roles))) then raise exception 'anon/PUBLIC policy remained on %', target_table; end if;
    if not has_table_privilege('service_role', format('public.%I', target_table), 'select') then raise exception 'service_role SELECT lost on %', target_table; end if;
    if exists (select 1 from information_schema.column_privileges cp where cp.table_schema='public' and cp.table_name=target_table and cp.grantee in ('anon','PUBLIC')) then raise exception 'anon/PUBLIC column grant remained on %', target_table; end if;
  end loop;
  if has_function_privilege('anon', 'public.synthetic_rpc()', 'execute') then raise exception 'anon function execute remained'; end if;
  if has_function_privilege('public', 'public.synthetic_rpc()', 'execute') then raise exception 'PUBLIC function execute remained'; end if;
  if not has_function_privilege('authenticated', 'public.synthetic_rpc()', 'execute') then raise exception 'authenticated function execute was not preserved'; end if;
  if not has_function_privilege('service_role', 'public.synthetic_rpc()', 'execute') then raise exception 'service_role function execute was not preserved'; end if;
  create table public.future_default_test (id integer);
  if has_table_privilege('anon', 'public.future_default_test', 'select') then raise exception 'anon future table default remained'; end if;
  if has_table_privilege('public', 'public.future_default_test', 'select') then raise exception 'PUBLIC future table default remained'; end if;
end $$;
