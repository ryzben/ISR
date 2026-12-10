// Parent journey audit: the homepage, directory and profile arrive with real
// content in the first response (no dashes, "Loading…" or false "School not
// found"), counts come from one place, and wording stays true.
// Run: node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { core, renderHome, renderDirectory, renderProfileBody, fill } from "../api/_lib/pages.mjs";
import { normalizeSchool, renderProfilePage } from "../api/_lib/school-page.mjs";
import schoolPage from "../api/school-page.mjs";
import directoryPage from "../api/directory-page.mjs";
import homePage from "../api/home-page.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(path.join(ROOT, f), "utf8");
const T = { home: read("templates/home.html"), dir: read("templates/directory.html"), school: read("templates/school.html") };

const SCHOOLS = [
  { id: "al-furqan-academy", name: "Al-Furqan Academy", city: "Jacksonville", state: "FL", grades: "PreK–12", tuition_range: "$9,300/yr", website: "https://alfurqanacademy.org", phone: "(904) 645-0810", address: "2333 St Johns Bluff Rd S, Jacksonville, FL", description: "A school.", created_at: "2026-01-01" },
  { id: "my-academy", name: "MY Academy", city: "Jacksonville", state: "FL", grades: "PreK–8", created_at: "2026-02-01" },
  { id: "universal-academy-of-florida", name: "Universal Academy of Florida", city: "Tampa", state: "FL", created_at: "2026-03-01" },
  { id: "ibn-seena-academy", name: "Ibn Seena Academy", city: "Orlando", state: "FL", created_at: "2026-03-01" },
  { id: "harmony-academy", name: "Harmony Academy", city: "Cambridge", state: "MA", created_at: "2026-04-01",
    tuition_range: "$12,000", tuition_school_year: "2025-26", source: "School website", source_url: "https://example.org/about", last_checked: "2026-11-30" },
  { id: "abroad", name: "Abroad School", city: "Toronto", state: "ON" },
].map(normalizeSchool);
const RATINGS = [{ school_id: "al-furqan-academy", rating: 5 }, { school_id: "al-furqan-academy", rating: 4 }];

// Visible text only: no scripts, styles or comments.
const visible = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<!--[\s\S]*?-->/g, "");
const PLACEHOLDERS = [/>\s*—\s*</, /Loading/, /School not found/, /Be the first to review/];
function assertNoPlaceholders(html, label) {
  for (const p of PLACEHOLDERS) assert.doesNotMatch(visible(html), p, `${label}: ${p}`);
}

// ---------- One source for counts ----------
test("school and state counts come from one shared definition", () => {
  const st = core.stats(SCHOOLS);
  assert.equal(st.schools, 6);
  assert.deepEqual(st.states, ["FL", "MA"]); // "ON" is not a US state
  const home = renderHome(T.home, { schools: SCHOOLS, ratings: RATINGS });
  const dir = renderDirectory(T.dir, { schools: SCHOOLS, ratings: RATINGS }, new URLSearchParams());
  assert.match(home, /<span data-school-count>6<\/span> schools listed across <span data-state-count>2<\/span> states/);
  assert.match(dir, /<span data-dir-state-count><!--ssr:stateCount-->2<!--\/ssr:stateCount--><\/span>/);
});

// ---------- Homepage ----------
test("homepage: counts, state links and school profiles are in the HTML", () => {
  const html = renderHome(T.home, { schools: SCHOOLS, ratings: RATINGS });
  assertNoPlaceholders(html, "home");
  assert.match(html, /<body[^>]*data-ssr="ok"/);
  assert.match(html, /<a href="\/states\/FL">Florida \(FL\)<\/a>/);
  assert.match(html, /data-school-summary="al-furqan-academy">Jacksonville · FL · PreK–12</);
  assert.match(html, /data-school-tuition="al-furqan-academy">\$9,300\/yr</);
  assert.match(html, /data-school-tuition="ibn-seena-academy">Not provided</);
  assert.match(html, /<div class="rating-block__count">2 published reviews<\/div>/);
  assert.match(html, /<div class="rating-block__count">No published reviews yet<\/div>/);
  assert.match(html, /<option value="FL">Florida<\/option>/);
});

test("homepage: if data fails, numbers are hidden (not dashes) and state links still work", () => {
  const baked = fill(T.home, "stateLinks", '<li><a href="/states/FL">Florida (FL)</a></li>');
  const html = renderHome(baked, null);
  assert.match(html, /<p class="hero__count" hidden>/);
  for (const m of html.matchAll(/<[a-z]+\b[^>]*\bdata-count-line\b[^>]*>/g)) assert.match(m[0], /\bhidden\b/);
  assert.match(html, /<a href="\/states\/FL">Florida \(FL\)<\/a>/);
});

test("homepage: hero wording and order below the hero", () => {
  const html = renderHome(T.home, { schools: SCHOOLS, ratings: RATINGS });
  assert.match(html, /<h1>Find an Islamic school where your child can <span>thrive\.<\/span><\/h1>/);
  assert.match(html, /<a href="directory\?city=Jacksonville">Jacksonville<\/a>/);
  assert.match(html, /class="isr-story"/);
  const order = ["browse-by-state", "School profiles", "visit-checklist", "for-schools"].map((m) => html.indexOf(m));
  assert.ok(order.every((i) => i > 0), String(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  for (const gone of [/class="prayer-widget"/, /Join the waitlist/, /Coming soon/, /prayer-times\.js/]) assert.doesNotMatch(html, gone);
  const admin = html.slice(html.indexOf('id="for-schools"'));
  for (const option of ["Add a school", "Claim a listing", "Suggest a correction", "reviewed manually"]) assert.ok(admin.includes(option), option);
});

// ---------- Directory ----------
test("directory: Jacksonville shortcut lists only Jacksonville schools, without JavaScript", () => {
  for (const q of ["city=Jacksonville", "city=jacksonville", "q=Jacksonville%2C+FL"]) {
    const html = renderDirectory(T.dir, { schools: SCHOOLS, ratings: RATINGS }, new URLSearchParams(q));
    assertNoPlaceholders(html, q);
    const cities = [...html.matchAll(/class="result"[^>]*data-city="([^"]*)"/g)].map((m) => m[1]);
    assert.deepEqual(cities, ["Jacksonville", "Jacksonville"], q);
    assert.match(html, /<option value="Jacksonville" selected>/, q);
  }
});

test("directory: three distinct states (results, no matches, load failure)", () => {
  const ok = renderDirectory(T.dir, { schools: SCHOOLS, ratings: RATINGS }, new URLSearchParams());
  assert.doesNotMatch(ok, /data-directory-state=/);
  const empty = renderDirectory(T.dir, { schools: SCHOOLS, ratings: RATINGS }, new URLSearchParams("state=FL&q=zzzz"));
  assert.match(empty, /data-directory-state="empty"/);
  assert.match(empty, /Clear all filters/);
  assert.match(empty, /See all 4 in Florida/);
  assert.match(empty, /href="\/directory\?state=MA">Massachusetts</);
  const failed = renderDirectory(T.dir, null, new URLSearchParams());
  assert.match(failed, /data-directory-state="error"/);
  assert.match(failed, /We couldn't load the school list/);
  assert.match(failed, /data-retry/);
  assert.match(failed, /href="#browse-by-state"/);
  assert.doesNotMatch(visible(failed), /No matching schools/);
});

test("directory: the search form works without JavaScript", () => {
  assert.match(T.dir, /<form id="dirSearch"[^>]*action="directory"[^>]*method="get"/);
  assert.match(T.dir, /<input id="searchInput" name="q"/);
  const html = renderDirectory(T.dir, { schools: SCHOOLS, ratings: RATINGS }, new URLSearchParams("q=Harmony"));
  assert.match(html, /<input id="searchInput"[^>]*value="Harmony"/);
  assert.equal([...html.matchAll(/class="result"/g)].length, 1);
});

test("directory: unknown reviews are never shown as \"No published reviews yet\"", () => {
  const html = renderDirectory(T.dir, { schools: SCHOOLS, ratings: null }, new URLSearchParams());
  assert.doesNotMatch(visible(html), /No published reviews yet/);
  const known = renderDirectory(T.dir, { schools: SCHOOLS, ratings: [] }, new URLSearchParams());
  assert.match(visible(known), /No published reviews yet/);
});

// ---------- Profile ----------
function profile(school, opts) {
  return renderProfileBody(renderProfilePage(school, T.school), school, opts);
}

test("profile: details, website and phone are in the HTML; unknowns say Not provided", () => {
  const html = profile(SCHOOLS[0], { reviews: [], all: SCHOOLS });
  assertNoPlaceholders(html, "profile");
  assert.match(html, /<a id="schoolWebsiteLink" href="https:\/\/alfurqanacademy\.org"[^>]*>Visit school website<\/a>/);
  assert.match(html, /<a id="schoolPhoneLink" href="tel:9046450810"/);
  assert.match(html, /id="schoolCorrectionLink" href="contact\?school_name=Al-Furqan/);
  assert.match(html, /This listing has not been claimed by a school representative\./);
  assert.match(html, /<span>Email<\/span><span>Not provided<\/span>/);
  assert.match(html, /No published reviews yet/);
  assert.match(html, /Source:<\/strong> Not provided/);
  assert.match(html, /Annual tuition \(school year not provided\)/);
});

test("profile: source, last checked and tuition school year when known", () => {
  const html = profile(SCHOOLS[4], { reviews: [], all: SCHOOLS });
  assert.match(html, /<a href="https:\/\/example\.org\/about"[^>]*>School website<\/a>/);
  assert.match(html, /Last checked:<\/strong> Nov 30, 2026/);
  assert.match(html, /Annual tuition, 2025-26 school year/);
  const none = profile(SCHOOLS[1], { reviews: [], all: SCHOOLS });
  assert.match(none, /<div class="tuition" id="schoolTuition">Tuition not provided<\/div>/);
  assert.match(none, /<p class="small muted" id="schoolWebsiteLink"[^>]*>Website: Not provided<\/p>/);
});

test("profile: ownership, sources and accreditation are separate blocks", () => {
  const html = profile(SCHOOLS[0], { reviews: [], all: SCHOOLS });
  const info = html.match(/<section id="listing-info">[\s\S]*?<\/section>/)[0];
  for (const h of ["Listing ownership", "Where this information comes from", "Accreditation"]) assert.ok(info.includes(`<h3>${h}</h3>`), h);
  assert.equal((info.match(/class="listing-info__block"/g) || []).length, 3);
});

test("profile: reviews that failed to load are not reported as zero", () => {
  const html = profile(SCHOOLS[0], { reviews: null, all: SCHOOLS });
  assert.doesNotMatch(visible(html), /No published reviews yet/);
  assert.match(html, /Reviews couldn't be loaded right now\./);
  const two = profile(SCHOOLS[0], { reviews: [{ id: "r1", rating: 5, title: "Good", content: "x", created_at: "2026-10-01" }, { id: "r2", rating: 4, created_at: "2026-09-01" }], all: SCHOOLS });
  assert.match(two, /4\.5 · 2 published reviews/);
});

test("profile template has no loading skeleton, watchdog or client-side not-found", () => {
  assert.doesNotMatch(T.school, /schoolSkeleton|schoolNotFound|watchdog|showNotFound/);
  assert.doesNotMatch(T.school, /<article id="schoolMain" hidden/);
});

// ---------- Handlers: "School not found" only when the listing doesn't exist ----------
function stubFetch(fn) {
  const real = globalThis.fetch;
  globalThis.fetch = fn;
  return () => { globalThis.fetch = real; };
}
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
function fakeRes() {
  return { statusCode: 200, headers: {}, body: "", setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b = "") { this.body = String(b); } };
}
async function call(handler, url, fetchImpl) {
  const restore = stubFetch(fetchImpl);
  const cwd = process.cwd();
  process.chdir(ROOT); // templates are read from the deployment root, as on Vercel
  const res = fakeRes();
  try { await handler({ url, headers: { host: "localhost" } }, res); } finally { process.chdir(cwd); restore(); }
  return res;
}
const supabase = (url) => String(url).includes("/reviews?") ? json([]) : json(String(url).includes("id=eq.") ? SCHOOLS.filter((s) => String(url).includes(`id=eq.${s.id}&`)) : SCHOOLS);

test("profile handler: 200 with content, 404 only for a missing listing, 503 when the database is down", async () => {
  const ok = await call(schoolPage, "/api/school-page?slug=al-furqan-academy", supabase);
  assert.equal(ok.statusCode, 200);
  assert.match(ok.body, /<h1 id="schoolName"><!--ssr:name-->Al-Furqan Academy<!--\/ssr:name--><\/h1>/);
  const missing = await call(schoolPage, "/api/school-page?slug=no-such-school", supabase);
  assert.equal(missing.statusCode, 404);
  const down = await call(schoolPage, "/api/school-page?slug=al-furqan-academy", async () => { throw new Error("network down"); });
  assert.equal(down.statusCode, 503);
  assert.doesNotMatch(down.body, /couldn't find that school|School not found/i);
  assert.equal(down.headers["cache-control"], "no-store");
});

test("directory and home handlers: 200 with data; directory 503 and home 200 (numbers hidden) without", async () => {
  const dir = await call(directoryPage, "/api/directory-page?city=Jacksonville", supabase);
  assert.equal(dir.statusCode, 200);
  assert.match(dir.body, /2 schools <span>Jacksonville<\/span>/);
  const dirDown = await call(directoryPage, "/api/directory-page", async () => { throw new Error("down"); });
  assert.equal(dirDown.statusCode, 503);
  assert.match(dirDown.body, /We couldn't load the school list/);
  const home = await call(homePage, "/api/home-page", supabase);
  assert.equal(home.statusCode, 200);
  assert.match(home.body, /data-ssr="ok"/);
  const homeDown = await call(homePage, "/api/home-page", async () => { throw new Error("down"); });
  assert.equal(homeDown.statusCode, 200);
  assert.match(homeDown.body, /<p class="hero__count" hidden>/);
});

// ---------- Wording ----------
const PAGES = ["about.html", "terms.html", "write-review.html", "blog-post.html", "blog.html", "contact.html", "templates/home.html"];

test("no paid-placement or independent-verification claims", () => {
  for (const f of PAGES) {
    const html = read(f);
    assert.doesNotMatch(html, /premium (directory )?listings?|can pay for premium|gives them better placement|verified independently|independently verified/i, f);
  }
});

test("review wording is the same true statement on home, about, terms and the guide", () => {
  for (const f of ["templates/home.html", "about.html", "terms.html", "blog-post.html"]) {
    const html = read(f);
    assert.match(html, /Anyone with an account can submit a review/, f);
    assert.match(html, /no one can pay to publish, remove or change a review/i, f);
  }
});

test("one checklist name and one item count everywhere; the PDF exists", () => {
  const guide = read("blog-post.html");
  const items = (guide.match(/<li>☐/g) || []).length;
  assert.equal(items, 24);
  for (const f of ["templates/home.html", "blog-post.html", "blog.html"]) {
    const html = read(f);
    assert.match(html, /Islamic school visit checklist/, f);
    assert.doesNotMatch(html, /12 questions|10-point/, f);
    for (const m of html.matchAll(/(\d+)[ -](?:items?|questions)\b/g)) assert.equal(Number(m[1]), items, `${f}: ${m[0]}`);
  }
  assert.match(guide, /href="islamic-school-visit-checklist\.pdf"[^>]*download/);
  assert.match(guide, /<a href="#visit-checklist">Download the checklist<\/a>/);
  const pdf = readFileSync(path.join(ROOT, "islamic-school-visit-checklist.pdf"));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
});

test("operator disclosure on the footer and About page", () => {
  assert.match(read("assets/site-chrome.js"), /Islamic School Review is operated by RFALA LLC\./);
  assert.match(read("about.html"), /Islamic School Review is operated by RFALA LLC\./);
});

test("navigation offers \"Add or claim a school\"", () => {
  assert.match(read("assets/site-chrome.js"), /<a href="\/#for-schools" class="nav-link">Add or claim a school<\/a>/);
});

test("migration 08 (tuition school year) is written with checks and rollback", () => {
  for (const f of ["supabase-migration-08-tuition-school-year.sql", "supabase-migration-08-checks.sql", "supabase-migration-08-rollback.sql"]) {
    assert.ok(existsSync(path.join(ROOT, f)), f);
  }
  assert.match(read("supabase-migration-08-tuition-school-year.sql"), /ADD COLUMN IF NOT EXISTS tuition_school_year text/);
});
