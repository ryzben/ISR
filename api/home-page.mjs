// Renders "/" (vercel.json rewrite) from templates/home.html with live counts,
// state links and school profiles already in the HTML. If the data can't be
// loaded, the page is still served: counts are hidden, never shown as dashes.
import { fetchAllSchools, fetchApprovedRatings } from "./_lib/data.mjs";
import { renderHome } from "./_lib/pages.mjs";
import { loadTemplate } from "./_lib/template.mjs";
import { CACHE_FOUND, CACHE_NONE, send } from "./_lib/http.mjs";

export default async function handler(req, res) {
  const template = await loadTemplate("home.html");
  let data = null;
  try {
    const [schools, ratings] = await Promise.all([fetchAllSchools(req.headers.host), fetchApprovedRatings()]);
    data = { schools, ratings };
  } catch (err) {
    console.error("home-page: could not load schools:", err);
  }
  const ok = Boolean(data && data.schools.length);
  return send(res, 200, ok ? CACHE_FOUND : CACHE_NONE, renderHome(template, data));
}
