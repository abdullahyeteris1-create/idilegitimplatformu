-- Restore the pre-change exercise_results ACL for an explicitly approved rollback.
-- This reopens the prior anonymous CRUD exposure; use only when required to
-- restore service and pair it with a controlled follow-up fix.
GRANT ALL PRIVILEGES ON TABLE public.exercise_results TO anon;

DO $verify$
BEGIN
  IF NOT has_table_privilege('anon', 'public.exercise_results', 'SELECT')
    OR NOT has_table_privilege('anon', 'public.exercise_results', 'INSERT')
    OR NOT has_table_privilege('anon', 'public.exercise_results', 'UPDATE')
    OR NOT has_table_privilege('anon', 'public.exercise_results', 'DELETE') THEN
    RAISE EXCEPTION 'anonymous exercise_results rollback did not restore prior CRUD grants';
  END IF;
END
$verify$;
