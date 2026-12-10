# IslamicSchoolReview.com

A directory and review platform for Islamic schools across the United States. Helps Muslim families find, compare, and evaluate Islamic schools by state, city, and grade level.

**Live site:** [www.islamicschoolreview.com](https://www.islamicschoolreview.com)
**GitHub:** [ryzben/isr](https://github.com/ryzben/isr) — Vercel auto-deploys on every push to `master` AND `main`

---

## Current state (as of November 2026)

- **35 schools** across FL, TX, CA, NY, NJ, IA
- Reviews are live and real end-to-end — school pages, the directory, and the homepage all pull actual Supabase review data (no more "coming soon" placeholders anywhere reviews should show)
- Claim Your School form at `/claim`
- Jobs board waitlist at `/jobs`
- Admin dashboard fully functional (publish, edit, delete, approve submissions)
- Auth working (signup, signin, forgot password, account page) — see **Pending** below for the one real gap (email delivery)
- Homepage search uses dynamic state/city dropdowns from Supabase
- Homepage hero uses the classroom-reading photo, with the search form and popular searches beneath the intro row
- Shared header uses **Schools** for the directory link, **Find a School** as the primary action, and **List Your School** as a secondary link
- About page team section includes approved bios for Dr. Abdellah Benaoussar (Founder), Dr. Houda Rabah (VP Customer Satisfaction), and Rayane Yahya (IT Director)
- Footer has a dedicated **For Schools** section with listing and claim links
- Account page (`/account`) now has working password change, TOTP two-factor setup, a JSON data export, and inline review editing
- Newsletter sign-up (footer + homepage + blog sidebar) is wired to Formspree and actually captures emails
- Homepage prayer times widget pulls live data from the Aladhan API
- Compare tray on `/directory` works — "+ Compare" on a result card now actually adds it to the floating compare bar

### Pending before full launch
- [ ] Set up Resend SMTP (see Auth section below) — Supabase's default mailer is capped at ~2 emails/hour, so signup confirmation and password-reset emails are unreliable. Confirmed via DNS on 2026-06-21 that Resend has not been set up yet (no `resend._domainkey` TXT record, SPF only includes Hostinger).
- [ ] Customize email templates in Supabase → Auth → Email Templates
- [ ] Test the new TOTP two-factor enrollment flow on `/account` end-to-end with a real account + authenticator app (built this session but not yet verified live — see June 2026 work below)

---

## Work done — 30 November 2026: full profile at /schools/<slug>

`/schools/<slug>` (the page people land on from search and the directory) was a short listing; ratings, reviews, Write a review, Save, Compare and similar schools were only on `/school?id=…`.

- `api/school-page.mjs` now serves the full profile (`school.html`) at `/schools/<slug>`, with the title, description, canonical, robots, social tags (cover photo as `og:image`) and JSON-LD filled in on the server
- `school.html` is read from the function's own files (`includeFiles` in `vercel.json`), not fetched over HTTP. If it can't be read, the plain listing is served so the URL never breaks. The `X-School-Page` response header says which one was served (`profile` or `listing`)
- The plain listing is kept inside `<noscript>` for visitors and crawlers without JavaScript
- Robots keeps the 60-word rule: thin listings stay `noindex` and out of the sitemap
- Fix: on pages under `/schools/`, `/states/` and `/cities/`, the "Skip to content" link went to the homepage (`<base href="/">` turned `#main` into `/#main`). Fragment links now stay on the page
- `/school?id=<slug>` still works and points its canonical at `/schools/<slug>`
- The "Skip to content" link is now handled in `assets/site-chrome.js` (focuses and scrolls to `#main`), so it works on every page with or without `<base>`. `site-chrome.js?v=` bumped to `20261130`
- Write a review returns to the page the visitor came from: the profile passes `next=<current path>`; after submitting, `write-review` goes to `next` if it is a path on this site, otherwise `/schools/<id>`, with a "will appear once approved" message (it used to go to `/confirmation`)
- The "Open interactive profile" button was removed from the plain listing (now only the `<noscript>` / fallback copy)

---

## Work done — 24 November 2026: school photo gallery

Schools can now have up to 3 photos (submissions already allowed 3, but only the first was kept).

- New column `schools.photos` (jsonb list of `{url, alt, logo}`, max 3). The first photo is the cover. `photo_url` stays and always mirrors the cover's URL, so cards and older code keep working
- `/admin` Edit form: a photo manager replaces the single Photo URL field. Add, remove, reorder (↑ ↓), Make cover, alt text per photo, and a "Logo / graphic" tick that shows the whole image on white instead of cropping it
- Publish from Pending copies all submitted photos (web addresses only); cover = photo 1
- `/schools/<slug>` shows a "Photos" gallery (alt text; first image loads eagerly, the rest are lazy). The interactive profile (`school.html`) shows thumbnails under the hero when there are 2 or more photos. Directory cards show a logo cover uncropped
- Logo covers are never cropped: /schools pages, school.html hero and related-school cards, directory cards and the compare page all show a logo whole on white. Homepage featured cards are hard-coded (no database photos); they have an `is-logo` class ready if a logo is ever used there
- Schools with no `photos` fall back to `photo_url`, so nothing changes for them until edited
- Backfill: Arqams Academy gets its 3 submission photos, logo as cover

**Deploy order:** run `supabase-migration-06-school-photos.sql`, then `supabase-migration-06-checks.sql` (all PASS), then push. Saving from `/admin` fails until the column exists. Rollback: `supabase-migration-06-rollback.sql` (drops the column and its photos; `photo_url` is untouched).

---

## Work done — 24 November 2026: new schools 404'd

**Bug:** schools published from `/admin` (Arqams Academy, Al Tahoor Quran Institute) showed in `/directory` but `/schools/<slug>` returned 404. School pages were static files written by `scripts/generate-seo-pages.mjs` and committed, so a school added after the last generate-and-deploy had no file. (This is a plain static site with no build step, so the fix is a Vercel function rather than Next.js revalidation.)

**Fix:**
- `/schools/<slug>` is now rendered on request by `api/school-page.mjs` (rewrite in `vercel.json`), from the same template as before. Existing pages render byte-for-byte the same as the old static files. The 35 static `schools/*.html` files were removed; `/schools/<slug>.html` 301-redirects to the clean URL
- Unknown slugs return a real, uncached 404. Found pages are edge-cached for 60 s, so publish/edit/delete show within a minute. No revalidate endpoint is needed
- `/admin`: the hard-coded password (visible in page source) is gone. The dashboard opens only for a signed-in `admin` account
- **Security:** migration 05 blocks any signed-in user from setting their own `user_profiles.user_type` to `admin` (previously one API call did it and unlocked every admin RLS policy). It also stops `/account`'s role picker from demoting the admin
- **Security:** the Pending inbox now HTML-escapes submission fields. Before, a crafted public submission could run script in the admin's session
- Admin Edit form: new **Programs** and **Public contact email** fields; Publish now copies Programs from the submission and reports if marking the submission as published fails

- State pages, city pages and `sitemap.xml` are on demand too (`api/seo-page.mjs`); the 6 static state pages, 26 city pages and the static sitemap were removed. Before removal, 33 of 35 rendered pages were byte-identical to the static ones; the 2 Georgia pages now say "Georgia" instead of "GA" (state names now cover all 50 states + DC)
- Data: cleared the placeholder address "1234 Queens Blvd…" and phone "(718) 555-0123" on Muslim Center School (now blank). Its page is now under 60 words, so it is `noindex` and out of the sitemap until real details are added

**Deploy order:** run `supabase-migration-05-admin-hardening.sql` first, then push (the admin page writes the new `programs` column). Rollback: `supabase-migration-05-rollback.sql`.

---

## Work done — June 2026 session

**Site audit fixes** (fake/stale content, broken links, data accuracy):
- Replaced fabricated About-page stats (2,400+ schools, 18,000 reviews, etc.) with real numbers
- Fixed the live school/state count everywhere it was hardcoded (was stuck at 33, corrected to 35 schools / 6 states across about.html, index.html, directory.html's JSON-LD and noscript fallback)
- Found and fixed real data corruption in Supabase: ~10 schools had wrong city/state (e.g. a NJ school tagged as being in CA) from a bad original import; ran a corrected `supabase-fix-schools.sql` and removed two leftover duplicate rows that turned out to be seed/test data (giveaway: identical-microsecond timestamps and `555-` fake phone numbers)
- Normalized canonical/`og:url` tags to drop `.html` (matches `vercel.json`'s `cleanUrls`)
- Added a static `<noscript>` fallback to `/directory` for crawlers and no-JS visitors
- Removed a stray "Example" badge job listing from the homepage jobs feed
- Removed footer links to directory views that can't actually be filtered yet (e.g. "Top-rated schools")
- Fixed dead `href="#"` links and fabricated per-user account details (fake "Last changed 58 days ago", fake "2 devices signed in") across about.html, blog.html, and account.html
- Connected the homepage prayer-times widget to the real Aladhan API instead of static placeholder times

**Reviews were already live but mislabeled "coming soon" almost everywhere except the school page itself** — fixed:
- Homepage's 3 featured-school rating blocks and the entire `/directory` result list now show real per-school average ratings and review counts (new `assets/featured-ratings.js`)
- Rewrote the homepage's "Reviews — coming soon" section, since reviews have been open since launch
- blog-post.html's related-schools block was showing 3 entirely fabricated schools with fake star ratings — replaced with real schools and honest "No reviews yet" wording

**Built real functionality instead of fake placeholders**, per a "everything listed on the site should work" pass:
- Newsletter forms (footer, homepage hero, blog sidebar) now POST to the existing Formspree endpoint via AJAX with inline success state — previously all of them did nothing
- `/account` settings: real password change (`supabase.auth.updateUser`), real TOTP 2FA enrollment (`supabase.auth.mfa`), real "download my data" JSON export, and real inline review editing (the owner-scoped RLS policy already existed — it just had no UI). Removed the "Active sessions" row entirely since listing sessions requires the Supabase Admin API, which isn't available client-side
- blog-post.html's fake "Checklist PDF — coming soon" button now opens a real print-friendly checklist via the browser's print-to-PDF

**Two real bugs found only by running the site in a browser (Playwright), not by reading the code:**
- `/account` was completely broken — `const supabase = window.supabase.createClient(...)` collided with the global `window.supabase` the SDK itself sets, throwing a `SyntaxError` that silently killed the entire inline script block. Profile loading, favorites, reviews, sign-out — none of it ever ran. Renamed the local client to `sb` throughout.
- `/directory`'s compare tray had working CSS/JS but the actual `#compareTray` markup and `.compare-btn` elements were never added to the page, throwing a `pageerror` on every load. Added the missing tray markup and a working "+ Compare" button on each result card.

---

## Tech stack

| Layer | Tool |
|---|---|
| Hosting | Vercel (auto-deploy from GitHub `master` + `main`) |
| Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth (email/password) |
| Storage | Supabase Storage (`school-photos` bucket) |
| Forms | Formspree (school submissions + claim requests) |
| Fonts | Google Fonts (Inter + Fraunces) |

No build step — plain HTML, CSS, and vanilla JS.

---

## Project structure

```
islamicschoolreview/
├── index.html                    # Homepage — dynamic state/city search from Supabase
├── directory.html                # School directory with state/city/grade filters
├── school.html                   # School detail page — reviews, photos, claim button
├── add-school.html               # Public submission form → Formspree + Supabase inbox
├── admin.html                    # Admin dashboard (sign in with an admin account)
├── api/
│   ├── school-page.mjs           # Renders /schools/<slug> on request from Supabase
│   ├── seo-page.mjs              # Renders /states/<ST>, /cities/<ST>/<city>, /sitemap.xml on request
│   └── _lib/                     # Shared templates (school-page.mjs), Supabase reads (data.mjs), headers (http.mjs)
├── scripts/generate-seo-pages.mjs # Build step (vercel.json buildCommand): lists state/city pages, bakes directory.html's state list
├── assets/us-states.js           # The one list of 50 states + DC: code, name, slug, state-page data
├── claim.html                    # Claim Your School form → Formspree + verified badge
├── jobs.html                     # Jobs board waitlist page (full launch Q3 2026)
├── signin.html                   # Sign in + forgot password (Supabase recover endpoint)
├── signup.html                   # Create account
├── account.html                  # User dashboard (saved schools, reviews, settings)
├── write-review.html             # Review form — requires sign-in, saves to Supabase
├── about.html                    # About page — team, editorial policy
├── blog.html                     # Resources / guides
├── contact.html
├── privacy.html / terms.html
├── assets/
│   ├── styles.css                # Global design system
│   ├── main.js                   # Nav, mobile menu, shared UI
│   ├── schools-data.js           # Data layer — fetches from Supabase REST API
│   └── images/schools/           # Curated school photos served from Vercel
│       ├── al-furqan-academy/    # AFA1.jpg, AFA2.jpg, AFA3.jpg
│       └── my-academy/           # MYA1.jpg, MYA2.jpg, MYA3.jpg
├── vercel.json                   # Clean URLs, redirects, security headers, caching
├── _redirects                    # Non-www → www (keeps Formspree domain valid)
│
│── SQL files (run in Supabase SQL Editor in this order):
├── supabase-schema.sql           # Core schema — run once on new project
├── user-auth-setup.sql           # RLS for user_profiles, favorites, reviews
├── supabase-submissions.sql      # school_submissions table + RLS
├── supabase-admin-policies.sql   # UPDATE + DELETE + INSERT policies for schools
├── supabase-add-lighthouse.sql   # Adds The Lighthouse Schools + INSERT policy fix
├── supabase-fix-schools.sql      # Fixes wrong city/state data for the original 33 schools — run June 2026
├── supabase-sample-reviews.sql   # Sample parent reviews for AFA + MY Academy
├── supabase-lighthouse-reviews.sql # Sample parent reviews for The Lighthouse Schools
├── supabase-migration-01 … 04    # Review moderation, votes, favorites, launch lockdown
├── supabase-migration-05-admin-hardening.sql # Blocks self-promotion to admin; adds schools.programs
└── supabase-migration-06-school-photos.sql   # schools.photos (up to 3, first = cover); backfills Arqams Academy
```

---

## Database schema (Supabase)

### `schools`
| Column | Type | Notes |
|---|---|---|
| id | text (PK) | URL slug e.g. `al-furqan-academy` |
| name | text | |
| city | text | |
| state | text | 2-letter code |
| address | text | |
| phone | text | |
| website | text | |
| grades | text | e.g. `PreK-12` |
| tuition_range | text | |
| description | text | |
| photo_url | text | Cover image URL. Mirrors `photos[0].url` when photos are set |
| photos | jsonb | Up to 3 `{url, alt, logo}` objects; first is the cover; default `[]` (migration 06) |
| accreditation | text | |
| enrollment | text | |
| verified | boolean | Shows verified badge in directory |
| programs | text | Comma-separated, e.g. `PreK / VPK, Islamic Studies` (migration 05) |
| email | text | **Public** contact email shown on the listing. Never copy a submitter's private email here without their OK |
| status | text | Unused: every row is `pending` by default. A row existing in `schools` is what makes it live |

### `school_submissions`
Stores public submissions from `add-school.html` for admin review in Pending tab.

| Column | Type | Notes |
|---|---|---|
| id | uuid (PK) | Auto-generated |
| school_name, city, state | text | Required |
| phone, website, description | text | Optional |
| contact_name, contact_email | text | Submitter's info |
| programs | text | Comma-separated |
| photo_url_1/2/3 | text | Supabase Storage public URLs |
| status | text | `pending` / `published` / `rejected` |
| created_at | timestamptz | |

### `reviews`
| Column | Type | Notes |
|---|---|---|
| id | uuid (PK) | |
| school_id | text (FK → schools) | |
| user_id | uuid | Supabase Auth user UUID |
| user_name, user_email | text | |
| rating | integer | 1–5 |
| title, content | text | |
| verified_parent | boolean | |
| created_at | timestamptz | |

### `user_profiles` / `user_favorites`
User-specific data protected by RLS — each user can only read/write their own rows.

---

## Key flows

### School submission (`add-school.html`)
1. Visitor fills the form + selects up to 3 photos
2. Photos upload to Supabase Storage `school-photos/submissions/…`
3. Form POSTs to Formspree → admin email with all details + photo URLs
4. Submission also saved to `school_submissions` (status = `pending`)
5. Admin opens `/admin` → Pending tab → one-click approve/reject

### Claim a listing (`claim.html`)
- Linked from "Claim this listing →" on every unverified school page
- Pre-fills school name from URL params (`?school_id=&school_name=`)
- Submits to Formspree → admin manually verifies + sets `verified = true` in Supabase

### Admin dashboard (`admin.html`)
- Access: sign in at `/signin` with an account whose `user_profiles.user_type = 'admin'`, then open `/admin`. There is no shared password any more. The page check is only for the UI; the database enforces admin-only access through `is_admin()` RLS policies
- To make someone admin, run in the Supabase SQL Editor: `UPDATE user_profiles SET user_type = 'admin' WHERE email = '…';` (the API refuses this since migration 05)
- **Add School** — manual publish directly to Supabase (includes Programs, a public contact email and up to 3 photos with alt text, reorder and cover choice)
- **All Schools** — list with Edit (PATCH) and Delete buttons
- **Pending** — submissions inbox, red badge count, one-click approve (copies name, city, state, phone, website, description, programs and all submitted photos, cover = photo 1; the submitter's contact email stays private)
- Changes show on `/schools/<slug>` within about a minute, with no redeploy (see "School pages" below)

### School, state, city pages and sitemap (all on demand)
- `vercel.json` rewrites these paths to two serverless functions that read Supabase and render with the shared templates in `api/_lib/school-page.mjs`:
  - `/schools/:slug` → `api/school-page.mjs`
  - `/states/:state`, `/cities/:state/:city`, `/sitemap.xml` → `api/seo-page.mjs`
- There are no static copies of these any more (a static file at the same path would win over the rewrite, so don't add one back). Old `.html` URLs 301 to the clean ones; lower-case state codes 301 to upper-case
- Found: `200`, edge-cached 60 s (`s-maxage=60, stale-while-revalidate=60`). Unknown or malformed: real `404`, `no-store`, so a URL that 404'd before publishing works the moment the school is published
- If Supabase is down they fall back to `/data/schools.json`, then a `503`
- Pages under 60 words get `noindex` and are left out of the sitemap (unchanged rule). Sitemap `lastmod` = newest `updated_at` of the school(s) on the page
- Publishing never needs a redeploy. State and city pages exist **only while they have at least one school**: a state or city with none has no page (normal `404.html`), no link, no directory entry and no sitemap entry. `/states/massachusetts` and `/states/ma` 301 to `/states/MA`
- State names, slugs and page data (title, meta, breadcrumb) for all 50 states + DC live in `assets/us-states.js`. Every page uses it (server templates, directory, profile, homepage). Don't add another state list anywhere
- `node scripts/generate-seo-pages.mjs` runs on every Vercel build (`buildCommand` in `vercel.json`). It reads every school from Supabase, prints the state/city pages that exist (index/noindex) and the sitemap size, and bakes the "Browse by state" list and state count into `directory.html` for crawlers and no-JS visitors. `--check` prints without writing. If Supabase is unreachable on Vercel the build continues with the committed copy

### Automatic rebuild when schools change (migration 08)
A change to `schools` (insert, update, delete) triggers a Vercel build, debounced: the hook is called once edits have been quiet for 2 minutes (or 10 minutes after the first change if edits keep coming), and at most once every 5 minutes. The trigger only marks "rebuild wanted"; a `pg_cron` job makes the call with `pg_net`, so saving a school is never slowed by Vercel. A plain Dashboard "Database Webhook" would fire once per row with no debouncing, which is why this is SQL.

Setup (owner, once):
1. **Vercel**: Project → Settings → Git → Deploy Hooks → create a hook named `supabase-schools` for branch `main`. Copy the URL. It is a secret: anyone with it can trigger builds. Never commit it.
2. **Supabase (staging first, then production)**: Project Settings → Vault → Add new secret, name `vercel_deploy_hook_url`, value = the hook URL.
3. SQL Editor: run `supabase-migration-08-auto-rebuild.sql`, then `supabase-migration-08-checks.sql` (every row PASS).
4. Test: edit any school in /admin; within about 3 minutes a new deployment appears in Vercel → Deployments. Status: `SELECT * FROM private.site_rebuild_state;`
5. To stop it: `supabase-migration-08-rollback.sql`. To rotate the URL: delete the hook in Vercel, create a new one, update the Vault secret.

### Reviews (`school.html` + `write-review.html`)
- Each school detail page loads reviews from Supabase and shows avg rating
- "Be the first to review" CTA shown if no reviews exist
- Writing a review requires sign-in (`isr_session`)
- Reviews INSERT policy: `auth.jwt() ->> 'sub' IS NOT NULL`

### Auth flow
- `signup.html` → `supabase.co/auth/v1/signup` → user gets confirmation email
- `signin.html` → `supabase.co/auth/v1/token` → stores as `isr_session` in localStorage
- `account.html` → reads `isr_session`, calls `supabase.auth.setSession()` before SDK queries
- **Forgot password** → `supabase.co/auth/v1/recover` → Supabase sends reset email

---

## Git / deployment

Two branches matter:
- `master` — all active development, push here
- `main` — Vercel production branch

**Always push to both:**
```
git push origin master
git push origin master:main
```

The branches have unrelated histories (force-pushed to sync). Always push to both or production won't update.

---

## Supabase Storage

**Bucket:** `school-photos` (public)
**INSERT policy:** anon allowed with `bucket_id = 'school-photos'`
**Upload path:** `submissions/{timestamp}_{index}.{ext}`

Note: direct file uploads from scripts require the service_role key (not anon). For curated school photos, commit them to `assets/images/schools/{school-id}/` and reference via absolute URL.

---

## Email (critical for production)

Supabase free tier = **~2 emails/hour**. This breaks signup confirmation and password reset.

**Fix: set up Resend (free, 3,000 emails/month)**
1. Create account at resend.com
2. Verify domain `islamicschoolreview.com` (add DNS TXT records)
3. Supabase → Project Settings → Auth → SMTP Settings:
   - Host: `smtp.resend.com` · Port: `465`
   - Username: `resend` · Password: your Resend API key
   - Sender: `noreply@islamicschoolreview.com`
4. Supabase → Auth → Email Templates → customize confirmation + reset emails

---

## First-time setup (new environment)

Run these SQL files in Supabase SQL Editor **in order:**

```
1. supabase-schema.sql
2. user-auth-setup.sql
3. supabase-submissions.sql
4. supabase-admin-policies.sql
5. supabase-add-lighthouse.sql      ← also restores INSERT policy if missing
6. supabase-fix-schools.sql         ← fixes city/state data
7. supabase-sample-reviews.sql      ← sample reviews for AFA + MY Academy
8. supabase-lighthouse-reviews.sql  ← sample reviews for Lighthouse
```

Then:
- Create Supabase Storage bucket `school-photos` (public) with anon INSERT policy
- Connect `ryzben/isr` repo to Vercel, root directory = `islamicschoolreview/`
- Set Vercel production branch to `master` (Project Settings → Git)
- Add Formspree form ID to `add-school.html` and `claim.html`
- Set up Resend SMTP (see Email section above)

---

## Schools currently listed

| State | Count | Notes |
|---|---|---|
| Florida | 13 | AFA + MY Academy have real photos and sample reviews |
| Texas | 11 | City/state data corrected (June 2026) |
| New York | 4 | Includes Muslim Center School (added since launch) |
| California | 3 | |
| New Jersey | 3 | |
| Iowa | 1 | The Lighthouse Schools — boarding school, Clinton IA |
| **Total** | **35** | |
