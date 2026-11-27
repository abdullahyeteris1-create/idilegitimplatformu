do $verify$
declare
  arena_tables constant text[] := array[
    'arena_rooms', 'arena_room_members', 'arena_matches', 'arena_match_results'
  ];
  arena_functions constant text[] := array[
    'arena_join_v1(text,uuid,text)', 'arena_ready_v1(uuid,uuid,boolean)',
    'arena_start_v1(uuid,text)', 'arena_manage_v1(uuid,text,text,uuid)',
    'arena_finalize_v1(uuid,text,jsonb)'
  ];
  object_name text;
  object_oid oid;
  browser_role text;
  privilege_name text;
begin
  foreach object_name in array arena_tables loop
    object_oid := to_regclass('public.' || object_name);
    if not exists (
      select from pg_class where oid = object_oid and relkind = 'r'
        and relrowsecurity and relforcerowsecurity
    ) or exists (select from pg_policy where polrelid = object_oid) then
      raise exception 'Unexpected Arena table or RLS configuration: %', object_name;
    end if;

    foreach browser_role in array array['anon', 'authenticated'] loop
      foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
        if has_table_privilege(browser_role, object_oid, privilege_name) then
          raise exception 'Unexpected browser table privilege: % % %', object_name, browser_role, privilege_name;
        end if;
      end loop;
    end loop;

    foreach privilege_name in array array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN'] loop
      if has_table_privilege('service_role', object_oid, privilege_name)
         <> (privilege_name in ('SELECT','INSERT','UPDATE')) then
        raise exception 'Unexpected service role table privilege: % %', object_name, privilege_name;
      end if;
    end loop;
  end loop;

  foreach object_name in array arena_functions loop
    object_oid := to_regprocedure('public.' || object_name);
    if not exists (
      select from pg_proc where oid = object_oid and not prosecdef
        and proconfig @> array['search_path=pg_catalog, public']
    ) or has_function_privilege('anon', object_oid, 'EXECUTE')
      or has_function_privilege('authenticated', object_oid, 'EXECUTE')
      or not has_function_privilege('service_role', object_oid, 'EXECUTE') then
      raise exception 'Unexpected Arena function or RPC privileges: %', object_name;
    end if;
  end loop;

  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and left(proname, 6) = 'arena_') <> 5
     or (select count(*) from pg_class where relnamespace = 'public'::regnamespace
         and relkind = 'r' and left(relname, 6) = 'arena_') <> 4
     or (select count(*) from pg_index where indisvalid and indisready and indrelid in (
         'public.arena_rooms'::regclass, 'public.arena_room_members'::regclass,
         'public.arena_matches'::regclass, 'public.arena_match_results'::regclass)) <> 12
     or (select count(*) from pg_constraint where contype = 'f' and convalidated
         and confdeltype = 'c' and confrelid = 'public.students'::regclass
         and conrelid in ('public.arena_room_members'::regclass, 'public.arena_match_results'::regclass)) <> 2 then
    raise exception 'Unexpected Arena object, index or student FK counts';
  end if;

  if not exists (
    select from pg_temp.arena_9a_baseline
    where memory_rpc = md5(pg_get_functiondef('public.start_memory_race_game_v1(uuid,text,integer,jsonb)'::regprocedure))
      and migration_history = (
        select md5(string_agg(to_jsonb(m)::text, E'\n' order by version))
        from supabase_migrations.schema_migrations m
      )
  ) then
    raise exception 'Hafıza Yarışı function or migration history changed';
  end if;
end;
$verify$;

select 'Arena catalogue, ACL, student FKs and Hafıza Yarışı verified' as result;
