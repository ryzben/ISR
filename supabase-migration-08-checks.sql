-- Checks for migration 08. Read-only. Run AFTER supabase-migration-08-auto-rebuild.sql.
-- Expected: every row says PASS. (Never prints the hook URL.)
SELECT 1 AS n, 'pg_net and pg_cron installed' AS test,
  CASE WHEN (SELECT count(*) FROM pg_extension WHERE extname IN ('pg_net', 'pg_cron')) = 2
       THEN 'PASS' ELSE 'FAIL' END AS result
UNION ALL
SELECT 2, 'state table exists with one row, RLS on',
  CASE WHEN (SELECT count(*) FROM private.site_rebuild_state) = 1
        AND (SELECT relrowsecurity FROM pg_class WHERE oid = 'private.site_rebuild_state'::regclass)
       THEN 'PASS' ELSE 'FAIL' END
UNION ALL
SELECT 3, 'trigger on public.schools (insert, update, delete)',
  CASE WHEN EXISTS (SELECT 1 FROM pg_trigger
                    WHERE tgname = 'schools_request_site_rebuild'
                      AND tgrelid = 'public.schools'::regclass AND NOT tgisinternal)
       THEN 'PASS' ELSE 'FAIL' END
UNION ALL
SELECT 4, 'cron job isr-site-rebuild scheduled every minute',
  CASE WHEN EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'isr-site-rebuild' AND schedule = '* * * * *' AND active)
       THEN 'PASS' ELSE 'FAIL' END
UNION ALL
SELECT 5, 'Vault secret vercel_deploy_hook_url present and a Vercel URL',
  CASE WHEN EXISTS (SELECT 1 FROM vault.decrypted_secrets
                    WHERE name = 'vercel_deploy_hook_url' AND decrypted_secret ~ '^https://api\.vercel\.com/')
       THEN 'PASS' ELSE 'FAIL' END
UNION ALL
SELECT 6, 'anon and authenticated cannot call the functions',
  CASE WHEN NOT has_function_privilege('anon', 'private.flush_site_rebuild()', 'EXECUTE')
        AND NOT has_function_privilege('authenticated', 'private.flush_site_rebuild()', 'EXECUTE')
        AND NOT has_function_privilege('anon', 'private.request_site_rebuild()', 'EXECUTE')
       THEN 'PASS' ELSE 'FAIL' END;

-- Status (not a check): what the debouncer is doing and the last hook calls.
--   SELECT * FROM private.site_rebuild_state;
--   SELECT status, return_message, start_time FROM cron.job_run_details
--     WHERE jobid = (SELECT jobid FROM cron.job WHERE jobname = 'isr-site-rebuild')
--     ORDER BY start_time DESC LIMIT 5;
--   SELECT id, status_code, created FROM net._http_response ORDER BY created DESC LIMIT 5;
