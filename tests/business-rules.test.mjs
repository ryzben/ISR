// Business-rule tests. Run: node --test "tests/*.test.mjs"   (Node 22+; no install needed)
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = (p) => path.join(ROOT, p);

// The browser data layer reads flags from globalThis, so load them first.
await import(pathToFileURL(at("assets/feature-flags.js")).href);
const browser = await import(pathToFileURL(at("assets/schools-data.js")).href);
const server = await import(pathToFileURL(at("api/_lib/school-page.mjs")).href);

const furqan = { id: "al-furqan-academy", name: "Al-Furqan Academy", city: "Jacksonville", state: "FL", verified: true,
  description: "Founded in 1997. Accredited by Example Board, with 270+ students." };

// ---------- Caching ----------
test("every /assets/ ?v= stamp matches its file's content (stale stamps keep old JS/CSS in browsers)", () => {
  execFileSync(process.execPath, [at("scripts/stamp-assets.mjs"), "--check"], { stdio: "pipe" });
});

// ---------- Feature flags ----------
test("feature flags load from one file and verifiedBadge is off", () => {
  assert.equal(typeof globalThis.ISR_FLAGS, "object");
  assert.equal(Object.isFrozen(globalThis.ISR_FLAGS), true);
  assert.equal(globalThis.ISR_FLAGS.verifiedBadge, false);
  assert.equal(browser.isFlagOn("verifiedBadge"), false);
  assert.equal(browser.isFlagOn("doesNotExist"), false);
});

// ---------- "Verified" badge hidden until the claim flow exists ----------
test("a verified school is not shown as Verified while the flag is off", () => {
  assert.equal(browser.showVerified(furqan), false);
  assert.equal(browser.schoolStatus(furqan), "Unclaimed");
});

test("default directory order ignores the verified flag while the badge is off (A-Z only)", () => {
  const list = [
    { name: "Zeta", verified: true },
    { name: "Alpha", verified: false },
    { name: "Mid", verified: true },
  ];
  assert.deepEqual(browser.sortDefault(list).map((s) => s.name), ["Alpha", "Mid", "Zeta"]);
});

test("server-rendered school page never says Verified while the flag is off", () => {
  const { html } = server.renderSchoolPage(server.normalizeSchool(furqan));
  assert.doesNotMatch(html, /\bVerified\b/);
});

// ---------- Never invent school facts: accreditation needs a source ----------
test("no hard-coded accreditation anywhere in served code", () => {
  const files = [
    "assets/schools-data.js", "assets/homepage-data.js", "api/_lib/school-page.mjs", "api/_lib/data.mjs",
    ...readdirSync(ROOT).filter((f) => f.endsWith(".html")),
  ];
  for (const f of files) {
    assert.doesNotMatch(readFileSync(at(f), "utf8"), /ICNEF, FCIS, CISNA/, f);
  }
});

for (const [label, lib] of [["browser", () => browser], ["server", () => server]]) {
  test(`${label}: accreditation without a source is dropped, not guessed from the description`, () => {
    const s = lib().normalizeSchool({ ...furqan, accreditation: "Cognia" });
    assert.equal(s.accreditation, "");
    const fromDescriptionOnly = lib().normalizeSchool(furqan);
    assert.equal(fromDescriptionOnly.accreditation, "");
  });

  test(`${label}: accreditation with a source is kept`, () => {
    const s = lib().normalizeSchool({ ...furqan, accreditation: "Cognia", accreditation_source: "https://example.org/a" });
    assert.equal(s.accreditation, "Cognia");
    assert.equal(s.accreditation_source, "https://example.org/a");
  });
}

test("unsourced accreditation displays as Not provided (browser text and server page)", () => {
  const s = browser.normalizeSchool(furqan);
  assert.equal(browser.accreditationText(s), "Not provided");
  const { html } = server.renderSchoolPage(server.normalizeSchool(furqan));
  assert.match(html, /<dt>Accreditation<\/dt><dd>Not provided<\/dd>/);
});

test("sourced accreditation displays with its source and check date", () => {
  const row = { ...furqan, accreditation: "Cognia", accreditation_source: "https://www.example.org/directory/",
    accreditation_checked: "2026-12-01" };
  assert.equal(browser.accreditationText(browser.normalizeSchool(row)),
    "Cognia (source: example.org/directory, checked Dec 1, 2026)");
  const { html } = server.renderSchoolPage(server.normalizeSchool(row));
  assert.match(html, /Cognia <span class="muted small">\(Source: <a href="https:\/\/www\.example\.org\/directory\/"[^>]*>example\.org\/directory<\/a>, checked Dec 1, 2026\)<\/span>/);
});

test("missing listing details say Not provided", () => {
  const { html } = server.renderSchoolPage(server.normalizeSchool({ id: "x", name: "X School", city: "Tampa", state: "FL" }));
  assert.match(html, /<dt>Tuition<\/dt><dd>Not provided<\/dd>/);
  assert.doesNotMatch(html, /Not listed/);
});

test("source text is escaped (no HTML injection through the source field)", () => {
  const row = { ...furqan, accreditation: "Cognia", accreditation_source: "<img src=x onerror=alert(1)>" };
  const { html } = server.renderSchoolPage(server.normalizeSchool(row));
  assert.doesNotMatch(html, /<img src=x/);
});

// ---------- Internal files stay out of the deployment ----------
test(".vercelignore keeps SQL, docs, prototypes, archives, scripts and tests out of the deployment", () => {
  const lines = readFileSync(at(".vercelignore"), "utf8").split(/\r?\n/).map((l) => l.trim());
  for (const pattern of ["/supabase-*.sql", "/user-auth-setup.sql", "/*.docx", "/*.md", "/prototype/",
    "/islamicschoolreview-deploy/", "/islamicschoolreview-deploy.zip", "/zivygJL4", "/scripts/*", "/tests/"]) {
    assert.ok(lines.includes(pattern), `missing ${pattern}`);
  }
  // The build step (vercel.json buildCommand) needs its script uploaded; it is
  // the only re-included file. "/scripts/*" (not "/scripts/") makes that work.
  const buildCommand = JSON.parse(readFileSync(at("vercel.json"), "utf8")).buildCommand || "";
  assert.ok(buildCommand.includes("scripts/generate-seo-pages.mjs"));
  assert.ok(lines.includes("!/scripts/generate-seo-pages.mjs"), "build script must stay uploaded");
  assert.deepEqual(lines.filter((l) => l.startsWith("!")), ["!/scripts/generate-seo-pages.mjs"]);
  // Files the live site needs must not be ignored.
  for (const needed of ["/api/", "/assets/", "/data/", "/templates/", "/islamic-school-visit-checklist.pdf"]) {
    assert.ok(!lines.includes(needed), `${needed} must stay deployed`);
  }
});

// CLAUDE.md holds private working notes, so it is kept out of git (.gitignore)
// and only exists on the owner's machine. Where it is missing (a fresh clone,
// CI) this check is skipped rather than failed.
test("there is exactly one CLAUDE.md, at the repo root, and git never tracks it", (t) => {
  if (!existsSync(at("CLAUDE.md"))) {
    t.skip("CLAUDE.md is not present (it is private and gitignored); nothing to check here");
    return;
  }
  const git = (...args) => execFileSync("git", args, { cwd: ROOT }).toString().split(/\r?\n/).filter(Boolean);
  // The root copy is ignored, so any CLAUDE.md git still sees (tracked or
  // untracked) is a stray second copy.
  assert.deepEqual(git("ls-files", "--cached", "--others", "--exclude-standard", "*CLAUDE.md").filter((f) => existsSync(at(f))), []);
  assert.deepEqual(git("check-ignore", "CLAUDE.md"), ["CLAUDE.md"], "CLAUDE.md must be in .gitignore");
});
