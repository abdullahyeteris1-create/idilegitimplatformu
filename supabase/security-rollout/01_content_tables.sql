begin;

revoke all privileges on table public.text_library, public.question_library, public.reading_tests from anon, public;

do $$
declare
  column_row record;
  policy_row record;
begin
  for column_row in
    select distinct table_schema, table_name, column_name
    from information_schema.column_privileges
    where table_schema = 'public'
      and table_name = any(array['text_library', 'question_library', 'reading_tests'])
      and grantee in ('anon', 'PUBLIC')
  loop
    execute format('revoke all privileges (%I) on table %I.%I from anon, public',
      column_row.column_name, column_row.table_schema, column_row.table_name);
  end loop;

  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = any(array['text_library', 'question_library', 'reading_tests'])
      and ('anon' = any(roles) or 'public' = any(roles))
  loop
    execute format('drop policy if exists %I on %I.%I', policy_row.policyname, policy_row.schemaname, policy_row.tablename);
  end loop;
end $$;

alter table public.text_library enable row level security;
alter table public.question_library enable row level security;
alter table public.reading_tests enable row level security;

commit;
