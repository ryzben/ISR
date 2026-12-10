// Build step for state and city pages. Runs on every Vercel build
// (vercel.json "buildCommand") and by hand:
//   node scripts/generate-seo-pages.mjs           bake fallback state links into templates/, print the page list
//   node scripts/generate-seo-pages.mjs --check   print only, change nothing
//
// It reads every school from Supabase and works out which state and city pages
// exist: a state or city has a page only while it has at least one school. No
// state or city list is hard-coded; names come from assets/us-states.js.
//
// The pages themselves, and /sitemap.xml, are rendered on request by
// api/seo-page.mjs from the same data and the same code (listSeoPages), so they
// are always current, even between builds. The directory also loads its
// "Browse by state" links and state count live on the server. This script
// only bakes a fallback copy of the state list into templates/home.html and
// templates/directory.html (shown if live data fails) and reports the pages.
// Nothing depends on a rebuild; there are no automatic deploys on data changes.
//
// Builds never fail because Supabase is unreachable: the templates then keep
// their committed copy.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fetchAllSchools } from "../api/_lib/data.mjs";
import { listSeoPages, renderSitemap, schoolsWithoutStatePage } from "../api/_lib/school-page.mjs";
import { core, fill } from "../api/_lib/pages.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECK_ONLY = process.argv.includes("--check");
const ON_VERCEL = Boolean(process.env.VERCEL);

function giveUp(message) {
  if (ON_VERCEL) {
    console.warn(`generate-seo-pages: ${message} Keeping the committed templates; the build continues.`);
    process.exit(0);
  }
  throw new Error(message);
}

let schools;
try {
  schools = await fetchAllSchools();
} catch (err) {
  giveUp(`could not load schools (${err.message}).`);
}
if (!schools?.length) giveUp("no school records were returned.");

const { states, cities } = listSeoPages(schools);

// Report: the pages that exist after this build.
const mark = (page) => (page.indexable ? "index" : "noindex");
console.log(`${schools.length} schools -> ${states.length} state pages, ${cities.length} city pages`);
for (const s of states) console.log(`  ${s.url.padEnd(14)} ${s.name} (${s.schools}) [${mark(s)}]`);
for (const c of cities) console.log(`  ${c.url.padEnd(36)} ${c.city}, ${c.state} (${c.schools}) [${mark(c)}]`);
for (const school of schoolsWithoutStatePage(schools)) {
  console.warn(`  WARNING: "${school.id}" has state "${school.state ?? ""}", which is not one of the 50 states + DC; it is on no state or city page.`);
}
const sitemapUrls = (renderSitemap(schools).match(/<url>/g) || []).length;
console.log(`sitemap.xml: ${sitemapUrls} URLs (served live by api/seo-page.mjs)`);

if (CHECK_ONLY) process.exit(0);

// Bake the "Browse by state" list into the page templates. The pages are
// rendered live on every request (api/home-page.mjs, api/directory-page.mjs);
// this copy is only what they show if the database can't be reached then.
for (const name of ["home.html", "directory.html"]) {
  const file = path.join(ROOT, "templates", name);
  const html = await readFile(file, "utf8");
  if (!/<!--ssr:stateLinks-->[\s\S]*?<!--\/ssr:stateLinks-->/.test(html)) giveUp(`templates/${name} is missing its stateLinks slot; not updated.`);
  await writeFile(file, fill(html, "stateLinks", core.stateLinksList(schools)), "utf8");
}
console.log(`Baked ${states.length} state links into templates/home.html and templates/directory.html.`);
