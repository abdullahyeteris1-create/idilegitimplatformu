begin;

-- Legacy all-at-once migration. Do not use when following supabase/security-rollout;
-- applying it bypasses the staged dependency gates documented there.

-- Remove implicit Data API access for anonymous clients across the exposed schema.
revoke all privileges on all tables in schema public from anon;
revoke all privileges on all sequences in schema public from anon;
revoke all privileges on all tables in schema public from public;
revoke all privileges on all sequences in schema public from public;

-- Table-level REVOKE does not remove column-level grants. Remove those too.
do $$
declare
  column_row record;
begin
  for column_row in
    select distinct table_schema, table_name, column_name
    from information_schema.column_privileges
    where table_schema = 'public'
      and grantee in ('anon', 'PUBLIC')
  loop
    execute format('revoke all privileges (%I) on table %I.%I from anon, public',
      column_row.column_name, column_row.table_schema, column_row.table_name);
  end loop;
end $$;

-- Remove policies that explicitly grant anon or PUBLIC access. Server routes use
-- the service role after checking the platform's signed session cookies.
do $$
declare
  policy_row record;
begin
  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and ('anon' = any(roles) or 'public' = any(roles))
  loop
    execute format('drop policy if exists %I on %I.%I', policy_row.policyname, policy_row.schemaname, policy_row.tablename);
  end loop;
end $$;

-- Remove anonymous RPC execution inherited from PUBLIC while preserving the
-- authenticated/service-role grants that existed before this migration.
do $$
declare
  function_row record;
begin
  for function_row in
    select p.oid, p.oid::regprocedure as signature,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') as had_authenticated,
           has_function_privilege('service_role', p.oid, 'EXECUTE') as had_service_role
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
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

-- Explicitly keep RLS enabled for public base tables; no auth.uid() policy is
-- introduced because this application authenticates with signed HTTP-only cookies.
do $$
declare
  table_row record;
begin
  for table_row in
    select c.relname
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  loop
    execute format('alter table public.%I enable row level security', table_row.relname);
  end loop;
end $$;

-- Future objects created by the migration owner do not inherit anonymous grants.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges in schema public revoke all on tables from public;
alter default privileges in schema public revoke all on sequences from public;
alter default privileges in schema public revoke execute on functions from public;

commit;
