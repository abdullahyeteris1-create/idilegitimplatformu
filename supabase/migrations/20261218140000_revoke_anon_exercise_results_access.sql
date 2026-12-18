-- Deny direct anonymous access to student exercise results.
-- Current application reads/writes use authenticated server routes and the
-- service-role server client. Do not apply until legacy open tabs are drained.
REVOKE ALL PRIVILEGES ON TABLE public.exercise_results FROM anon;

DO $verify$
BEGIN
  IF has_table_privilege('anon', 'public.exercise_results', 'SELECT')
    OR has_table_privilege('anon', 'public.exercise_results', 'INSERT')
    OR has_table_privilege('anon', 'public.exercise_results', 'UPDATE')
    OR has_table_privilege('anon', 'public.exercise_results', 'DELETE') THEN
    RAISE EXCEPTION 'anonymous exercise_results privileges remain';
  END IF;

  IF NOT has_table_privilege('service_role', 'public.exercise_results', 'SELECT')
    OR NOT has_table_privilege('service_role', 'public.exercise_results', 'INSERT')
    OR NOT has_table_privilege('service_role', 'public.exercise_results', 'UPDATE')
    OR NOT has_table_privilege('service_role', 'public.exercise_results', 'DELETE') THEN
    RAISE EXCEPTION 'service_role exercise_results access changed unexpectedly';
  END IF;
END
$verify$;
