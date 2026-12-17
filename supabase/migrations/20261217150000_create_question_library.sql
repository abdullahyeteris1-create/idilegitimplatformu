-- Reproduce the existing production question_library schema for clean local
-- environments. Production already has this table; this migration is additive.
create table if not exists public.question_library (
  id uuid primary key default gen_random_uuid(),
  text_id uuid references public.text_library(id) on delete cascade,
  question text not null,
  options jsonb not null default '[]'::jsonb,
  correct_answer text not null,
  explanation text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.question_library enable row level security;

grant select, insert, update, delete on public.question_library to service_role;
