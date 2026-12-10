// Renders /schools/<slug> on request (vercel.json rewrites the path here).
//
// School pages used to be static files written by scripts/generate-seo-pages.mjs,
// so a school published from /admin had no page until someone regenerated and
// redeployed. Rendering from the database on each (briefly cached) request means
// publish, edit and delete show up within a minute, with no redeploy.
//
// The page served is the full profile (templates/school.html) with every
// detail, the reviews and similar schools already in the HTML, plus server-
// filled SEO tags; the browser only adds photos, votes, Save and Compare.
// "School not found" (404) is shown only when no listing has this slug; a
// failed lookup is a 503 "temporarily unavailable", never a false not-found.
// If the template can't be read, the plain listing page is served instead.
import { fetchSchool, fetchAllSchools, fetchSchoolReviews } from "./_lib/data.mjs";
import { renderSchoolPage, renderProfilePage, renderNotFoundPage } from "./_lib/school-page.mjs";
import { renderProfileBody } from "./_lib/pages.mjs";
import { loadTemplate } from "./_lib/template.mjs";
import { CACHE_FOUND, CACHE_NONE, send } from "./_lib/http.mjs";

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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
      lede: "We couldn't reach the school database. Please try again in a minute.",
      title: "Temporarily unavailable | Islamic School Review",
    }));
  }

  if (!school) return send(res, 404, CACHE_NONE, renderNotFoundPage());

  // Reviews and similar schools are extras: if either fails the profile still renders.
  const [reviews, all] = await Promise.all([
    fetchSchoolReviews(school.id),
    fetchAllSchools(req.headers.host).catch((err) => {
      console.error("school-page: similar schools unavailable:", err);
      return null;
    }),
  ]);

  let html = null;
  try {
    html = renderProfilePage(school, await loadTemplate("school.html"));
    if (html) html = renderProfileBody(html, school, { reviews, all });
    else console.error(`school-page: templates/school.html doesn't look like the profile template; serving plain listing for "${slug}"`);
  } catch (err) {
    console.error(`school-page: profile template unavailable for "${slug}", serving plain listing:`, err);
    html = null;
  }
  res.setHeader("X-School-Page", html ? "profile" : "listing");
  return send(res, 200, CACHE_FOUND, html || renderSchoolPage(school).html);
}
