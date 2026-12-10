# Changelog

## Unreleased — Verified badge behind a flag, accreditation sources (`feat/verified-accreditation`, not deployed)

- Verified badge, "Verified first" sort and similar-school ordering only while the `verifiedBadge` flag is on (off until the claim flow exists).
- Accreditation shown only with `accreditation_source`; otherwise "Not provided". No guessing from descriptions, no hard-coded values.
- /admin: accreditation source and checked date, listing source fields. Needs migration 07 before deploy.
- `scripts/stamp-assets.mjs` (content-hash `?v=`), `scripts/check-public-files.mjs`, `.vercelignore` (build script re-included), business-rule tests.

## 2026-12-09 — Automatic state and city pages (`fix/auto-state-city-pages`)

### Added
- `assets/us-states.js`: the one list of all 50 states + DC (code, full name, slug, and state-page title, meta description and breadcrumb). Used by the server templates, the build script, the directory, the school profile and the homepage.
- Build step: `vercel.json` `buildCommand` runs `scripts/generate-seo-pages.mjs` on every deploy. It reads every school from Supabase, lists the state and city pages that exist, and bakes a fallback copy of the directory's "Browse by state" list and state count. No hard-coded state or city lists.
- Directory: the "Browse by state" list and the state count load live from the data on every page load (like the state dropdown), so no rebuild is ever needed for a new state.
- `/states/massachusetts` and `/states/ma` redirect (301) to `/states/MA`.
- `tests/state-city-pages.test.mjs`.

### Fixed
- The school profile breadcrumb showed "MA" instead of "Massachusetts" (the profile page had a 6-state name list). Profile titles and social titles now use the full state name, matching the server-rendered title.
- Directory: the intro named only 6 states. The baked "Browse by state" list missed MA, NV, VA and WY. Search text only recognized 5 states ("Cambridge, MA" now selects Massachusetts).
- Homepage: state names for MA, NV and WY showed as codes.
- "Similar schools": when no other school is in the same state, the rail now shows the most recent listings, headed "Other schools on ISR", instead of "No similar schools listed yet."
- A state or city with no schools (e.g. `/states/OH`) now shows the site's normal 404 page.

### Unchanged
- State, city and school pages and `sitemap.xml` are still rendered live from Supabase. Existing pages (Florida, Texas and all others) render byte-for-byte the same, and the 60-word noindex rule is the same. No visual design changes.
