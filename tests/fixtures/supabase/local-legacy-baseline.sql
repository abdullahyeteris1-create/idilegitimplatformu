-- LOCAL TEST ONLY. Minimal legacy tables required because the repository begins
-- tracking migrations after `students`, `exercise_results`, and `text_library`
-- already existed in the hosted project. Never apply this fixture remotely.
create extension if not exists pgcrypto;

create table public.students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  username text not null unique,
  password text,
  class_name text,
  is_active boolean not null default true,
  parent_name text,
  phone text,
  parent_email text,
  notes text,
  created_at timestamptz not null default now()
);

create table public.exercise_results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  student_name text,
  username text,
  exercise_type text,
  exercise_title text,
  correct_count integer,
  wrong_count integer,
  score numeric,
  success_rate numeric,
  details jsonb not null default '{}'::jsonb,
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.text_library (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Local test fixture',
  content text not null default '',
  category text not null default 'Test'
);

alter table public.students enable row level security;
alter table public.exercise_results enable row level security;
create policy local_anon_students_all on public.students for all to anon using (true) with check (true);
create policy local_anon_results_all on public.exercise_results for all to anon using (true) with check (true);
grant select, insert, update, delete on public.students, public.exercise_results to anon;

grant select, insert, update, delete on public.students, public.exercise_results to authenticated;

insert into public.students (id, name, username, password, class_name, is_active)
values
  ('10000000-0000-4000-8000-000000000001', 'Yerel Test Öğrencisi Bir', 'local-student-one', 'TestPass-01!', 'Yerel Sınıf', true),
  ('10000000-0000-4000-8000-000000000002', 'Yerel Test Öğrencisi İki', 'local-student-two', 'TestPass-02!', 'Yerel Sınıf', true);
