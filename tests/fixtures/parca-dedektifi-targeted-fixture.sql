-- Synthetic-only minimum schema for assign_education_program_template_v1.
-- No production identifiers or customer data are used.
create table public.students (
  id uuid primary key,
  is_active boolean not null default true,
  status text not null default 'active'
);

create table public.education_program_templates (
  id uuid primary key,
  name text not null,
  is_active boolean not null,
  status text not null,
  day_count smallint not null,
  version integer not null
);

create table public.education_program_template_days (
  id uuid primary key,
  template_id uuid not null references public.education_program_templates(id),
  day_number integer not null,
  title text not null,
  description text
);

create table public.education_program_template_tasks (
  id uuid primary key,
  template_day_id uuid not null references public.education_program_template_days(id),
  order_number integer not null,
  exercise_slug text not null,
  exercise_title text not null,
  result_exercise_type text not null,
  starting_level integer not null,
  duration_seconds integer not null,
  settings_schema_version integer not null,
  settings jsonb not null
);

create table public.student_education_programs (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null,
  source_template_id uuid not null,
  source_template_version integer not null,
  source_template_name text not null,
  visible_name text not null,
  student_message text,
  admin_note text,
  status text not null,
  current_day_number smallint not null,
  completed_days smallint not null,
  total_days smallint not null,
  assigned_by text
);

create table public.student_education_program_days (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null,
  day_number integer not null,
  title text not null,
  description text,
  status text not null,
  available_at timestamptz
);

create table public.student_education_program_tasks (
  id uuid primary key default gen_random_uuid(),
  program_id uuid not null,
  program_day_id uuid not null,
  student_id uuid not null,
  day_number integer not null,
  order_number integer not null,
  exercise_slug text not null,
  exercise_title text not null,
  result_exercise_type text not null,
  starting_level integer not null,
  duration_seconds integer not null,
  settings_schema_version integer not null,
  settings jsonb not null,
  status text not null
);

insert into public.students (id) values ('10000000-0000-4000-8000-000000000001');
insert into public.education_program_templates (id, name, is_active, status, day_count, version)
values ('20000000-0000-4000-8000-000000000001', 'Synthetic test', true, 'published', 1, 1);
insert into public.education_program_template_days (id, template_id, day_number, title)
values ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 1, 'Synthetic day');

insert into public.education_program_template_tasks
  (id, template_day_id, order_number, exercise_slug, exercise_title, result_exercise_type, starting_level, duration_seconds, settings_schema_version, settings)
values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 1, 'parca-dedektifi', 'Parça Dedektifi', 'parca-dedektifi', 1, 300, 1, '{}'::jsonb),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 2, 'tatli-dukkani', 'Tatlı Dükkanı', 'tatli-dukkani', 1, 300, 1, '{}'::jsonb),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 3, 'kayip-nesne', 'Kayıp Nesne', 'kayip-nesne', 1, 300, 1, '{}'::jsonb),
  ('40000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', 4, 'kelime-yarisi', 'Kelime Yarışı', 'kelime-yarisi', 1, 300, 1, '{}'::jsonb),
  ('40000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', 5, 'blok-okuma', 'Blok Okuma', 'blok-okuma', 1, 300, 1, '{}'::jsonb);
