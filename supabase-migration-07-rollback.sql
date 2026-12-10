-- Rollback for supabase-migration-07-listing-sources.sql
-- WARNING: deletes every listing's source, source web address, last-checked
-- date and accreditation source. Copy them first if you want them:
--   SELECT id, source, source_url, last_checked, accreditation_source, accreditation_checked
--   FROM public.schools WHERE source IS NOT NULL OR accreditation_source IS NOT NULL;
-- Also redeploy an admin.html without the source fields, or saving a school
-- in /admin will fail with "column ... does not exist".
-- With the columns gone, the site shows accreditation as "Not provided" for
-- every school (it needs accreditation_source), which is the safe default.
ALTER TABLE public.schools DROP CONSTRAINT IF EXISTS schools_source_url_http;
ALTER TABLE public.schools
  DROP COLUMN IF EXISTS source,
  DROP COLUMN IF EXISTS source_url,
  DROP COLUMN IF EXISTS last_checked,
  DROP COLUMN IF EXISTS accreditation_source,
  DROP COLUMN IF EXISTS accreditation_checked;
