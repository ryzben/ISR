-- Migration 08: the school year a listing's tuition applies to
-- NOT RUN. Run only with the owner's OK, in the Supabase SQL Editor, AFTER
-- migration 07. Safe to re-run. Run on STAGING first, then production.
-- Checks: supabase-migration-08-checks.sql (every row should say PASS)
-- Rollback: supabase-migration-08-rollback.sql
--
-- Profiles show tuition as "Annual tuition, 2025–26 school year" when this is
-- set, and "Annual tuition (school year not provided)" when it is empty. The
-- site already reads the column if present, so nothing needs deploying first.
-- No existing listing is changed: every row starts empty ("not provided").
-- There is no admin field for it yet; set it in the table editor or by SQL,
-- only from a dated source (the school's own tuition page or document).

ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS tuition_school_year text;

-- "2025-26" or "2025–26" style only, so the label always reads correctly.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'schools_tuition_school_year_format') THEN
    ALTER TABLE public.schools
      ADD CONSTRAINT schools_tuition_school_year_format
      CHECK (tuition_school_year IS NULL OR tuition_school_year ~ '^20[0-9]{2}[-–]([0-9]{2}|20[0-9]{2})$');
  END IF;
END $$;

COMMENT ON COLUMN public.schools.tuition_school_year IS
  'School year the tuition_range applies to, e.g. 2025-26. Empty = not provided.';
