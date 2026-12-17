create table public.courses (id integer);
create table public.daily_assignment_items (id integer);
create table public.daily_assignments (id integer);
create table public.exercise_results (id integer);
create table public.lessons (id integer);
create table public.measurements (id integer);
create table public.question_library (id integer);
create table public.reading_tests (id integer);
create table public.reports (id integer);
create table public.schedules (id integer);
create table public.students (id integer);
create table public.text_library (id integer);

grant all privileges on all tables in schema public to anon, public, service_role;

grant select (id), insert (id), update (id), references (id)
  on table public.courses, public.daily_assignment_items, public.daily_assignments,
    public.exercise_results, public.lessons, public.measurements, public.question_library,
    public.reading_tests, public.reports, public.schedules, public.students, public.text_library
  to anon;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['text_library','question_library','reading_tests','daily_assignments','lessons','schedules','students','exercise_results'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('create policy anon_fixture_policy on public.%I for all to anon using (true) with check (true)', table_name);
    execute format('create policy public_fixture_policy on public.%I for all to public using (true) with check (true)', table_name);
  end loop;
end $$;

create function public.synthetic_rpc() returns integer language sql as $$ select 1 $$;
grant execute on function public.synthetic_rpc() to service_role;

alter default privileges in schema public grant all on tables to anon, public;
alter default privileges in schema public grant execute on functions to anon, public;
