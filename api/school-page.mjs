// Renders /schools/<slug> on request (vercel.json rewrites the path here).
//
// School pages used to be static files written by scripts/generate-seo-pages.mjs,
// so a school published from /admin had no page until someone regenerated and
// redeployed. Rendering from the database on each (briefly cached) request means
// publish, edit and delete show up within a minute, with no redeploy.
//
// The page served is the full interactive profile (school.html: parent ratings,
// reviews, Write a review, Save, Compare, similar schools) with server-filled
// SEO tags. If school.html can't be read, the plain listing page is served
// instead so the URL never breaks.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fetchSchool } from "./_lib/data.mjs";
import { renderSchoolPage, renderProfilePage, renderNotFoundPage } from "./_lib/school-page.mjs";
import { CACHE_FOUND, CACHE_NONE, send } from "./_lib/http.mjs";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// school.html ships inside this function (vercel.json "includeFiles"), so it is
// read from disk: always the same deployment's copy, and no HTTP request that a
// preview's Vercel sign-in wall could intercept. Read once per instance.
let templatePromise = null;
function loadProfileTemplate() {
  templatePromise ??= readFile(path.join(process.cwd(), "school.html"), "utf8")
    .catch((err) => { templatePromise = null; throw err; });
  return templatePromise;
}

export default async function handler(req, res) {
  const slug = String(new URL(req.url, "http://x").searchParams.get("slug") || "");

  if (!SLUG_PATTERN.test(slug) || slug.length > 120) {
    return send(res, 404, CACHE_NONE, renderNotFoundPage());
  }

  let school;
  try {
    school = await fetchSchool(slug, req.headers.host);
  } catch (err) {
    console.error(`school-page: lookup failed for "${slug}":`, err);
    return send(res, 503, CACHE_NONE, renderNotFoundPage({
      heading: "This listing is temporarily unavailable",
      lede: "Please try again in a minute.",
    }));
  }

  if (!school) return send(res, 404, CACHE_NONE, renderNotFoundPage());
  let html = null;
  try {
    html = renderProfilePage(school, await loadProfileTemplate());
    if (!html) console.error(`school-page: school.html doesn't look like the profile template; serving plain listing for "${slug}"`);
  } catch (err) {
    console.error(`school-page: profile template unavailable for "${slug}", serving plain listing:`, err);
  }
  res.setHeader("X-School-Page", html ? "profile" : "listing");
  return send(res, 200, CACHE_FOUND, html || renderSchoolPage(school).html);
}
