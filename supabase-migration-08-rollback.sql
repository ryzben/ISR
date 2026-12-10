-- Rollback for supabase-migration-08-auto-rebuild.sql
-- Stops automatic rebuilds. Changes no school data. Pages stay live (they are
-- rendered on request); only the build-time directory list stops refreshing
-- on its own. Leaves pg_net, pg_cron and the Vault secret in place; delete the
-- secret in Dashboard > Project Settings > Vault if you no longer need it.
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'isr-site-rebuild';
DROP TRIGGER IF EXISTS schools_request_site_rebuild ON public.schools;
DROP FUNCTION IF EXISTS private.flush_site_rebuild();
DROP FUNCTION IF EXISTS private.request_site_rebuild();
DROP TABLE IF EXISTS private.site_rebuild_state;
