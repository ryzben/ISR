-- Rollback for migration 08. Removes the column and any school years entered.
-- The site keeps working: profiles then say "school year not provided".
ALTER TABLE public.schools DROP CONSTRAINT IF EXISTS schools_tuition_school_year_format;
ALTER TABLE public.schools DROP COLUMN IF EXISTS tuition_school_year;
