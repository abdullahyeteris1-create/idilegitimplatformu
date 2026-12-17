delete from public.student_education_program_tasks;
delete from public.student_education_program_days;
delete from public.student_education_programs;

set role service_role;
do $$
begin
  perform public.assign_education_program_template_v1(
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'Synthetic assignment', null, null, 'synthetic-teacher'
  );
  raise exception 'unexpected rollback acceptance';
exception
  when sqlstate 'P0001' then
    if sqlerrm <> 'STUDENT_EDUCATION_TEMPLATE_INVALID' then raise; end if;
end;
$$;
reset role;

do $$
begin
  if has_function_privilege('anon', 'public.assign_education_program_template_v1(uuid,uuid,text,text,text,text)', 'execute') then raise exception 'rollback opened anon RPC access'; end if;
  if has_function_privilege('authenticated', 'public.assign_education_program_template_v1(uuid,uuid,text,text,text,text)', 'execute') then raise exception 'rollback opened authenticated RPC access'; end if;
  if not has_function_privilege('service_role', 'public.assign_education_program_template_v1(uuid,uuid,text,text,text,text)', 'execute') then raise exception 'rollback removed service_role RPC access'; end if;
end;
$$;
