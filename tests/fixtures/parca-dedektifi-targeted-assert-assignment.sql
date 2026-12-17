set role service_role;
do $$
declare
  assigned_program_id uuid;
  assigned_task_count integer;
  parca_task_count integer;
begin
  assigned_program_id := public.assign_education_program_template_v1(
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'Synthetic assignment', null, null, 'synthetic-teacher'
  );
  select count(*)::integer into assigned_task_count
  from public.student_education_program_tasks
  where program_id = assigned_program_id;
  select count(*)::integer into parca_task_count
  from public.student_education_program_tasks
  where program_id = assigned_program_id and exercise_slug = 'parca-dedektifi';
  if assigned_task_count <> 5 or parca_task_count <> 1 then
    raise exception 'expected five total tasks including one Parça Dedektifi, found total %, Parça %', assigned_task_count, parca_task_count;
  end if;
end;
$$;
reset role;

do $$
begin
  if has_function_privilege('anon', 'public.assign_education_program_template_v1(uuid,uuid,text,text,text,text)', 'execute') then raise exception 'anon must not execute assignment RPC'; end if;
  if has_function_privilege('authenticated', 'public.assign_education_program_template_v1(uuid,uuid,text,text,text,text)', 'execute') then raise exception 'authenticated must not execute assignment RPC'; end if;
  if not has_function_privilege('service_role', 'public.assign_education_program_template_v1(uuid,uuid,text,text,text,text)', 'execute') then raise exception 'service_role must retain assignment RPC execution'; end if;
end;
$$;
