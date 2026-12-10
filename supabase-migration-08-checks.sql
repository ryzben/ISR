-- Checks for migration 08. Read-only. Run AFTER supabase-migration-08-tuition-school-year.sql.
-- Expected: every row says PASS.
SELECT 1 AS n, 'tuition_school_year exists as text' AS test,
  CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'schools'
                      AND column_name = 'tuition_school_year' AND data_type = 'text')
       THEN 'PASS' ELSE 'FAIL' END AS result
UNION ALL
SELECT 2, 'format constraint present',
  CASE WHEN EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schools_tuition_school_year_format')
       THEN 'PASS' ELSE 'FAIL' END
UNION ALL
SELECT 3, 'RLS still on for schools',
  CASE WHEN (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.schools'::regclass)
       THEN 'PASS' ELSE 'FAIL' END;
