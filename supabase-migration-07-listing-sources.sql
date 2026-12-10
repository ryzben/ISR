-- Migration 07: where each listing's details came from, and when they were checked
-- Run in the Supabase SQL Editor AFTER migration 06. Safe to re-run.
-- Run on STAGING first, then production.
-- Run it BEFORE deploying the admin.html that saves the source fields
-- (saving a school in /admin fails with "column ... does not exist" until then).
-- Checks: supabase-migration-07-checks.sql (every row should say PASS)
-- Rollback: supabase-migration-07-rollback.sql
--
-- Rule: every school fact has a source and a last-checked date; unknown shows
-- "Not provided". A listing with source IS NULL is flagged for owner review.
--
--   source                 where the listing details came from, in words
--                          ("School website", "School submission via /add-school (2026-12-07)")
--   source_url             web address of that source, if it has one
--   last_checked           date the listing was last checked against its source
--   accreditation_source   where the accreditation came from (web address or note).
--                          Accreditation is shown on the site ONLY when this is set.
--   accreditation_checked  date the accreditation was last checked
--
-- RLS: no policy changes. schools stays publicly readable and admin-writable
-- (migrations 04 and 05); the new columns follow the table's policies.

-- ============================================================
-- 1. Columns
-- ============================================================
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS source                text,
  ADD COLUMN IF NOT EXISTS source_url            text,
  ADD COLUMN IF NOT EXISTS last_checked          date,
  ADD COLUMN IF NOT EXISTS accreditation_source  text,
  ADD COLUMN IF NOT EXISTS accreditation_checked date;

ALTER TABLE public.schools DROP CONSTRAINT IF EXISTS schools_source_url_http;
ALTER TABLE public.schools ADD CONSTRAINT schools_source_url_http
  CHECK (source_url IS NULL OR source_url ~* '^https?://');

COMMENT ON COLUMN public.schools.source IS 'Where the listing details came from. NULL = unsourced, flagged for owner review.';
COMMENT ON COLUMN public.schools.source_url IS 'Web address of the listing source, if any.';
COMMENT ON COLUMN public.schools.last_checked IS 'Date the listing was last checked against its source.';
COMMENT ON COLUMN public.schools.accreditation_source IS 'Source of the accreditation. Accreditation is shown only when this is set.';
COMMENT ON COLUMN public.schools.accreditation_checked IS 'Date the accreditation was last checked.';

-- ============================================================
-- 2. Backfill: only listings whose source is clear
--    These 12 schools were published from a school_submissions row
--    (status = 'published') sent through /add-school. The source is that
--    submission; last_checked is the day the admin published it.
--    Two of them (minhaj-al-quran-academy, noorwood-academy) were sent from a
--    gmail.com address, not the school's domain; that is noted in source.
--    Only rows with no source yet are touched, so re-running changes nothing.
--    The other 35 listings have no recorded source and stay NULL (flagged).
-- ============================================================
WITH sourced(id, contact_note) AS (
  VALUES
    ('riwaq-al-ilm',                              ''),
    ('arqams-academy',                            ''),
    ('al-tahoor-quran-institute',                 ''),
    ('rappahannock-islamic-school-of-excellence', ''),
    ('bright-horizons-academy',                   ''),
    ('dini-ilm',                                  ''),
    ('minhaj-al-quran-academy',                   '; sent from a non-school email address'),
    ('rahiq-academy',                             ''),
    ('hamd-institute',                            ''),
    ('omar-haikal-islamic-academy',               ''),
    ('mohammed-schools-of-atlanta',               ''),
    ('noorwood-academy',                          '; sent from a non-school email address')
),
submission AS (
  SELECT s.id, max(ss.created_at)::date AS sent_on
  FROM public.schools s
  JOIN public.school_submissions ss
    ON ss.status = 'published'
   AND (lower(ss.school_name) = lower(s.name)
        -- or the same website (some were published under a cleaned-up name)
        OR (coalesce(ss.website, '') <> '' AND coalesce(s.website, '') <> ''
            AND lower(regexp_replace(ss.website, '^https?://(www\.)?|/$', '', 'g'))
              = lower(regexp_replace(s.website,  '^https?://(www\.)?|/$', '', 'g'))))
  GROUP BY s.id
)
UPDATE public.schools sc
SET source       = 'School submission via /add-school (' || sub.sent_on || ')' || src.contact_note,
    last_checked = sc.created_at::date
FROM sourced src
JOIN submission sub ON sub.id = src.id
WHERE sc.id = src.id
  AND sc.source IS NULL;
