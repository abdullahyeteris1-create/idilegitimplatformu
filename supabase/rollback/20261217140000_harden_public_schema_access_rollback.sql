-- Security-preserving rollback companion.
-- Do not restore broad anonymous access to students, exercise_results, or other
-- personal records. Retain revokes and RLS. This only restores the historical
-- read path for published content if a rolled-back application needs it.
begin;

do $$
begin
  if to_regclass('public.text_library') is not null then
    execute 'grant select on public.text_library to anon';
    execute 'drop policy if exists active_text_library_anon_read on public.text_library';
    execute 'create policy active_text_library_anon_read on public.text_library for select to anon using (coalesce((to_jsonb(text_library)->>''is_active'')::boolean, true))';
  end if;
  if to_regclass('public.question_library') is not null then
    execute 'grant select on public.question_library to anon';
    execute 'drop policy if exists active_question_library_anon_read on public.question_library';
    execute 'create policy active_question_library_anon_read on public.question_library for select to anon using (coalesce((to_jsonb(question_library)->>''is_active'')::boolean, true))';
  end if;
end $$;

commit;
