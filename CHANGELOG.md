# Changelog

## 2026-12-09 — Homepage hero: School Finder story steps (`feat/hero-story-steps`)

### Changed (homepage hero panel only)
- One shared 10-second loop drives all panel motion. The map pin hops along the building tops and lands on the school house at about 4.0s with a small bounce. The house glows for about 2s, and the pin fades out from 9.0 to 9.6s. The pin path is computed from the layout so it never covers the row 01 label.
- The school house now carries a "SCHOOL" label above the door.
- A light runs down the dashed line, stopping at the center of rows 01–05 at 4.1, 5.2, 6.3, 7.4 and 8.5s (evenly spaced, then a hold on row 05 until the reset). A gold check pops in on each of rows 01–04 as the light reaches it. The active row is lightly highlighted and its label turns gold. Chips "6–8", "Quran" and "Hifz" turn gold in turn. The row 05 check pulses once. Everything resets at the end of the loop.
- Step labels: "01 · Find schools near you", "02 · Choose the grade level", "03 · Pick your programs", "04 · Hear from parents", "05 · Your school, found" (one line each). The panel's screen-reader label lists the same steps.
- Desktop: the hero's two columns are now 1fr / 1.22fr with a 40px gap (the headline stays on 3 lines at 1280–1440px). Tablet and mobile layouts are unchanged.
- Row labels are brighter when idle (90% cream instead of 70%): contrast is at least 6.6:1 on every row, 5.6:1 under a row highlight (WCAG AA needs 4.5:1). The gold active color (at least 4.7:1) is unchanged.
- Reduced motion: no motion or glow. The pin sits on the school, all checks and the selected chips are shown, the light is hidden, and labels keep their normal color.

### Unchanged
- Hero headline, intro text, search, popular links and colors.
## Unreleased — Parent journey audit fixes (`fix/audit-parent-journey`, not deployed)

### Fixed
- Homepage spacing: two sections on the same background no longer stack both paddings. The gap after "Browse schools by state" goes from 224px to 112px of padding (80px on tablet and phone), and the newsletter → partners gap from 184px to 112px. Boundaries where the background color changes keep their padding on each side.
- Homepage: the visit checklist card fills the container width on desktop and tablet instead of stopping at 760px. Phone layout unchanged.
- The homepage, directory and school profiles arrive with real content in the first response. Before, they were static shells filled in by JavaScript after a Supabase request, so crawlers, visitors without JavaScript and slow phones saw "—", "Loading schools…" and "Loading reviews…". A slow or failed request also showed a false "School not found" (an 8-second watchdog and network errors both used the not-found screen).
  - `/` and `/directory` are now rendered by `api/home-page.mjs` and `api/directory-page.mjs` from `templates/home.html` and `templates/directory.html`. Profiles (`api/school-page.mjs`, `templates/school.html`) now render the whole body: details, contact, reviews and similar schools.
  - The browser only adds interactivity (filters, photos, votes, Save, Compare) and uses the data embedded in the page, with no second request.
- "School not found" (404) appears only when no listing has that address. If the database is unreachable the profile says "temporarily unavailable" (503, not cached).
- Directory has three distinct states:
  - listings;
  - "No matching schools", with Clear all filters, See all in the state, and other states with listings;
  - "We couldn't load the school list" (503), with Try again and Browse by state.
- If counts can't load they are hidden, never shown as dashes. "Browse by state" falls back to a list baked at build time.
- The directory search, filters and Browse by state work without JavaScript. The search box now has `name="q"`.
- `?city=jacksonville` (any casing) selects Jacksonville and lists only Jacksonville schools.
- Unknown reviews (load failure) are no longer shown as "No published reviews yet". Zero approved reviews reads "No published reviews yet" everywhere (was "Be the first to review").
- Homepage school cards show accreditation only when it has a source.

### Changed
- One shared module, `assets/school-core.js`, provides:
  - counts, filtering, status wording and tuition text;
  - directory cards, profile sections and review markup.

  The server and the browser both use it, so counts and wording always match.
- Homepage below the hero, in order:
  1. Browse schools by state (map pins link to state pages, plus a state list)
  2. A few school profiles (eyebrow renamed from "Featured schools"; not paid placement)
  3. Islamic school visit checklist
  4. For school administrators (`#for-schools`): Add a school, Claim a listing, Suggest a correction; requests are reviewed manually

  Then the stats band, reviews, newsletter and organizations. The latter are now labeled "Listed for reference only; none is a partner of this site."
- Removed from the homepage: prayer times, the jobs waitlist section, the "Coming soon" articles, and the audience cards (which included the jobs card). The hero (wording, search, School Finder animation) is byte-for-byte unchanged.
- Navigation: "List Your School" became "Add or claim a school" (→ `/#for-schools`), desktop and mobile. The footer "For Schools" column now lists Add a school, Claim a listing and Suggest a correction.
- Profile:
  - A plain-language status note under the badge ("This listing has not been claimed by a school representative.").
  - A "Suggest a correction" button in the side card.
  - Website and phone shown as buttons and in the header line, or "Not provided".
  - Contact rows always show Address, Phone, Website and Email ("Not provided" when missing).
  - A new "About this listing" section with three separate blocks: Listing ownership, Where this information comes from (source and last checked, from migration 07's columns), and Accreditation.
- Tuition shows the school year when `tuition_school_year` is set ("Annual tuition, 2025-26 school year"), "Annual tuition (school year not provided)" when it isn't, and "Tuition not provided" when there is no tuition.
- `/school?id=x` redirects to `/schools/x`. `/school`, `/school.html` and `/templates/*` redirect to the right page.

### Wording
- Reviews, one true statement on the homepage, About, Terms, write-review, contact FAQ and the parent guide: "Anyone with an account can submit a review. Our team reads each one before it is published and removes content that breaks our review guidelines. We don't verify reviewers' identities, and no one can pay to publish, remove or change a review."
- Removed the guide's false claims that schools can pay for premium listings and better placement, and that "every review is verified independently". The contact FAQ "Do premium listings affect ratings?" was answered truthfully.
- The checklist is the "Islamic school visit checklist" everywhere, with 24 items. The "12 questions" and "10-point" counts are gone.
- "Download the checklist" now links to the checklist card. The card downloads a real PDF, `/islamic-school-visit-checklist.pdf` (2 pages, built from the guide by `scripts/build-checklist-pdf.mjs`), instead of printing the web page.
- The guide's "Up next" (all "Coming soon") was removed.
- Footer and About: "Islamic School Review is operated by RFALA LLC."

### Added (not run)
- `supabase-migration-08-tuition-school-year.sql` (+ checks, rollback): adds `schools.tuition_school_year`. **Not run.** The site works without it.

### Tests
- `tests/server-render.test.mjs` (21 tests) covers:
  - first-response content;
  - shared counts;
  - the three directory states;
  - no-JS search;
  - 404 vs 503;
  - review unknown vs zero;
  - profile blocks;
  - wording;
  - checklist count and PDF;
  - RFALA line;
  - nav.

### Not done (needs a decision)
- Measurement (searches with no results, profile opens from search, website/phone clicks): the site has no analytics. Website and phone links carry `data-track` attributes, ready for whichever tool is chosen.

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
