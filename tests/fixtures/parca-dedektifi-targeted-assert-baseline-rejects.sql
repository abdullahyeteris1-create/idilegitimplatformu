set role service_role;
do $$
begin
  perform public.assign_education_program_template_v1(
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'Synthetic assignment', null, null, 'synthetic-teacher'
  );
  raise exception 'unexpected baseline acceptance';
exception
  when sqlstate 'P0001' then
    if sqlerrm <> 'STUDENT_EDUCATION_TEMPLATE_INVALID' then raise; end if;
end;
$$;
reset role;
