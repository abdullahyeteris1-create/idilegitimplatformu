begin;

revoke all privileges on table
  public.courses,
  public.daily_assignment_items,
  public.daily_assignments,
  public.lessons,
  public.measurements,
  public.reports,
  public.schedules
from anon, public;

do $$
declare
  column_row record;
  policy_row record;
begin
  for column_row in
    select distinct table_schema, table_name, column_name
    from information_schema.column_privileges
    where table_schema = 'public'
      and table_name = any(array['courses', 'daily_assignment_items', 'daily_assignments', 'lessons', 'measurements', 'reports', 'schedules'])
      and grantee in ('anon', 'PUBLIC')
  loop
    execute format('revoke all privileges (%I) on table %I.%I from anon, public',
      column_row.column_name, column_row.table_schema, column_row.table_name);
  end loop;

  for policy_row in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = any(array['courses', 'daily_assignment_items', 'daily_assignments', 'lessons', 'measurements', 'reports', 'schedules'])
      and ('anon' = any(roles) or 'public' = any(roles))
  loop
    execute format('drop policy if exists %I on %I.%I', policy_row.policyname, policy_row.schemaname, policy_row.tablename);
  end loop;
end $$;

alter table public.courses enable row level security;
alter table public.daily_assignment_items enable row level security;
alter table public.daily_assignments enable row level security;
alter table public.lessons enable row level security;
alter table public.measurements enable row level security;
alter table public.reports enable row level security;
alter table public.schedules enable row level security;

commit;
