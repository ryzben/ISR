-- Migration 08: rebuild the site when the schools table changes (debounced)
-- Run in the Supabase SQL Editor (staging first). Safe to re-run.
-- Checks: supabase-migration-08-checks.sql   Rollback: supabase-migration-08-rollback.sql
--
-- BEFORE running: store the Vercel Deploy Hook URL in Supabase Vault (never in
-- this repo). Dashboard > Project Settings > Vault > Add new secret, name
-- vercel_deploy_hook_url, value = the hook URL. Or, in the SQL Editor (don't
-- save the query):
--   SELECT vault.create_secret('<deploy hook URL>', 'vercel_deploy_hook_url');
--
-- How it works
--   1. A statement-level trigger on public.schools (INSERT, UPDATE, DELETE)
--      only records "a rebuild is wanted" in private.site_rebuild_state.
--      It never calls the network, so saving a school is never slowed down
--      or blocked by Vercel.
--   2. A pg_cron job runs every minute. It calls the Deploy Hook (pg_net, an
--      async HTTP POST) once changes have been quiet for 2 minutes, or 10
--      minutes after the first unsent change if edits keep coming, and never
--      more than once every 5 minutes. Ten edits in a row = one build.
--
-- State and city pages and sitemap.xml are already rendered live from the
-- database (api/seo-page.mjs), so they are current within about a minute even
-- without a rebuild. The rebuild refreshes what the build bakes into static
-- files (scripts/generate-seo-pages.mjs: the directory's crawler/no-JS state
-- list and state count).

-- ============================================================
-- 1. Extensions (both available on the free plan)
-- ============================================================
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- ============================================================
-- 2. State: one row. Lives in "private", which the REST API doesn't expose.
-- ============================================================
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS private.site_rebuild_state (
  id                 boolean PRIMARY KEY DEFAULT true CHECK (id),  -- single row
  first_requested_at timestamptz,          -- first change not yet sent to Vercel
  last_requested_at  timestamptz,          -- most recent change
  last_triggered_at  timestamptz,          -- last time the Deploy Hook was called
  last_request_id    bigint,               -- pg_net request id (see net._http_response)
  trigger_count      integer NOT NULL DEFAULT 0
);
INSERT INTO private.site_rebuild_state (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

-- RLS on every table (project rule). No policies: only the database owner and
-- the functions below (SECURITY DEFINER) can read or write it.
ALTER TABLE private.site_rebuild_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.site_rebuild_state FROM anon, authenticated;

-- ============================================================
-- 3. Trigger: mark that a rebuild is wanted
-- ============================================================
CREATE OR REPLACE FUNCTION private.request_site_rebuild()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE private.site_rebuild_state
  SET first_requested_at = COALESCE(first_requested_at, now()),
      last_requested_at  = now()
  WHERE id;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.request_site_rebuild() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS schools_request_site_rebuild ON public.schools;
CREATE TRIGGER schools_request_site_rebuild
  AFTER INSERT OR UPDATE OR DELETE ON public.schools
  FOR EACH STATEMENT
  EXECUTE FUNCTION private.request_site_rebuild();

-- ============================================================
-- 4. Every minute: call the Deploy Hook if a rebuild is due
-- ============================================================
CREATE OR REPLACE FUNCTION private.flush_site_rebuild()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  quiet_period CONSTANT interval := interval '2 minutes';   -- wait for edits to stop
  max_wait     CONSTANT interval := interval '10 minutes';  -- but not forever
  min_gap      CONSTANT interval := interval '5 minutes';   -- at most one build per 5 min
  s   private.site_rebuild_state;
  url text;
  req bigint;
BEGIN
  SELECT * INTO s FROM private.site_rebuild_state WHERE id FOR UPDATE;
  IF s.first_requested_at IS NULL THEN
    RETURN 'idle';
  END IF;
  IF s.last_requested_at > now() - quiet_period AND s.first_requested_at > now() - max_wait THEN
    RETURN 'waiting for edits to settle';
  END IF;
  IF s.last_triggered_at IS NOT NULL AND s.last_triggered_at > now() - min_gap THEN
    RETURN 'waiting: last build was under 5 minutes ago';
  END IF;

  SELECT decrypted_secret INTO url
  FROM vault.decrypted_secrets
  WHERE name = 'vercel_deploy_hook_url'
  LIMIT 1;
  IF url IS NULL OR url !~ '^https://api\.vercel\.com/' THEN
    RAISE WARNING 'site rebuild: Vault secret vercel_deploy_hook_url is missing or not a Vercel URL';
    RETURN 'no deploy hook configured';
  END IF;

  SELECT net.http_post(url := url, body := '{}'::jsonb) INTO req;

  UPDATE private.site_rebuild_state
  SET first_requested_at = NULL,
      last_requested_at  = NULL,
      last_triggered_at  = now(),
      last_request_id    = req,
      trigger_count      = trigger_count + 1
  WHERE id;
  RETURN 'triggered';
END;
$$;
REVOKE ALL ON FUNCTION private.flush_site_rebuild() FROM PUBLIC, anon, authenticated;

-- Re-running replaces the schedule instead of adding a second job.
SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'isr-site-rebuild';
SELECT cron.schedule('isr-site-rebuild', '* * * * *', 'SELECT private.flush_site_rebuild()');
