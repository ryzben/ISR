-- Checks for migration 07. Read-only. Run AFTER supabase-migration-07-listing-sources.sql.
-- Expected: every row says PASS.
SELECT 1 AS n, 'five new columns exist with the right types' AS test,
  CASE WHEN (SELECT count(*) FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'schools'
               AND (column_name, data_type) IN (('source','text'), ('source_url','text'), ('last_checked','date'),
                                                ('accreditation_source','text'), ('accreditation_checked','date'))) = 5
       THEN 'PASS' ELSE 'FAIL' END AS result
UNION ALL
SELECT 2, 'source_url must be http(s) (constraint present)',
  CASE WHEN EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schools_source_url_http')
       THEN 'PASS' ELSE 'FAIL' END
UNION ALL
SELECT 3, 'the 12 submission-sourced listings have a source and last_checked',
  CASE WHEN (SELECT count(*) FROM public.schools
             WHERE source LIKE 'School submission via /add-school (%' AND last_checked IS NOT NULL) = 12
       THEN 'PASS' ELSE 'FAIL' END
UNION ALL
SELECT 4, 'no other listing was given a source (the rest stay flagged)',
  CASE WHEN NOT EXISTS (SELECT 1 FROM public.schools
                        WHERE source IS NOT NULL AND source NOT LIKE 'School submission via /add-school (%')
       THEN 'PASS' ELSE 'FAIL' END
UNION ALL
SELECT 5, 'no accreditation is shown without a source (accreditation set but accreditation_source empty)',
  CASE WHEN NOT EXISTS (SELECT 1 FROM public.schools
                        WHERE coalesce(accreditation,'') <> '' AND coalesce(accreditation_source,'') = '')
       THEN 'PASS'
       ELSE 'WARN: these rows hide their accreditation until a source is added' END
UNION ALL
SELECT 6, 'RLS still on for schools',
  CASE WHEN (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.schools'::regclass)
       THEN 'PASS' ELSE 'FAIL' END
ORDER BY 1;

-- Owner review list: listings with no source (flagged). Not a check; run to see them.
-- SELECT id, name, city, state, website, created_at::date AS added
-- FROM public.schools WHERE source IS NULL ORDER BY state, city, name;
