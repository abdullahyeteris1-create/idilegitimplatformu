set local lock_timeout = '5s';
set local statement_timeout = '60s';
set local search_path = pg_catalog, public;

create temporary table arena_9a_baseline on commit drop as
select
  md5(pg_get_functiondef('public.start_memory_race_game_v1(uuid,text,integer,jsonb)'::regprocedure)) as memory_rpc,
  (select md5(string_agg(to_jsonb(m)::text, E'\n' order by version))
   from supabase_migrations.schema_migrations m) as migration_history;

do $verify$
begin
  if exists (select from supabase_migrations.schema_migrations where version = '20261126173247')
     or exists (select from pg_class where relnamespace = 'public'::regnamespace and left(relname, 6) = 'arena_')
     or exists (select from pg_proc where pronamespace = 'public'::regnamespace and left(proname, 6) = 'arena_') then
    raise exception 'Arena version or objects already exist';
  end if;

  if not exists (
    select from pg_constraint
    where conrelid = 'public.students'::regclass and contype = 'p'
      and pg_get_constraintdef(oid) = 'PRIMARY KEY (id)'
  ) or not exists (
    select from pg_attribute
    where attrelid = 'public.students'::regclass and attname = 'id'
      and atttypid = 'uuid'::regtype and not attisdropped
  ) or not has_schema_privilege('service_role', 'public', 'USAGE')
    or not has_table_privilege('service_role', 'public.students', 'SELECT')
    or not exists (select from pg_roles where rolname = 'service_role' and rolbypassrls) then
    raise exception 'Arena student schema or service role prerequisite failed';
  end if;

  if to_regclass('public.memory_race_games') is null
     or pg_get_functiondef('public.start_memory_race_game_v1(uuid,text,integer,jsonb)'::regprocedure)
        !~ 'v_player_count[[:space:]]*>[[:space:]]*7' then
    raise exception 'Hafıza Yarışı 7-player prerequisite failed';
  end if;
end;
$verify$;
