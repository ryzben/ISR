// Renders /directory (vercel.json rewrite) from templates/directory.html with
// the listings for the URL's filters already in the HTML, so the list, the
// filters and "Browse by state" work without JavaScript.
//
// Three outcomes: listings; "No matching schools" (200, with ways to widen the
// search); or, if the data can't be loaded, "We couldn't load the school list"
// (503, not cached, with a retry and the baked state links).
import { fetchAllSchools, fetchApprovedRatings } from "./_lib/data.mjs";
import { renderDirectory } from "./_lib/pages.mjs";
import { loadTemplate } from "./_lib/template.mjs";
import { CACHE_FOUND, CACHE_NONE, send } from "./_lib/http.mjs";

export default async function handler(req, res) {
  const template = await loadTemplate("directory.html");
  const search = new URL(req.url, "http://x").searchParams;
  let data = null;
  try {
    const [schools, ratings] = await Promise.all([fetchAllSchools(req.headers.host), fetchApprovedRatings()]);
    data = { schools, ratings };
  } catch (err) {
    console.error("directory-page: could not load schools:", err);
  }
  const ok = Boolean(data && data.schools.length);
  return send(res, ok ? 200 : 503, ok ? CACHE_FOUND : CACHE_NONE, renderDirectory(template, data, search));
}
