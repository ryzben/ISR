// Renders /states/<ST>, /cities/<ST>/<city-slug> and /sitemap.xml on request
// (vercel.json rewrites those paths here), so a newly published school shows
// up in its state and city lists and in the sitemap without a redeploy.
//
// Every one of the 50 states + DC has its page data ready (assets/us-states.js),
// but a state or city page exists only while it has at least one school.
// Anything else gets the site's normal 404 page.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fetchAllSchools } from "./_lib/data.mjs";
import {
  US_STATES, groupSchools, renderStatePage, renderCityPage, renderSitemap, renderNotFoundPage,
} from "./_lib/school-page.mjs";
import { CACHE_NONE, CACHE_FOUND, send } from "./_lib/http.mjs";

const STATE_PATTERN = /^[A-Za-z]{2}$/;
const STATE_SLUG_PATTERN = /^[A-Za-z]+(?:-[A-Za-z]+)*$/; // e.g. "massachusetts", "new-york"
const CITY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// 404.html ships inside this function (vercel.json "includeFiles"). Read once
// per instance; if it can't be read, a plain not-found page is used instead.
let notFoundPromise = null;
function loadNotFoundHtml() {
  notFoundPromise ??= readFile(path.join(process.cwd(), "404.html"), "utf8")
    .catch((err) => {
      console.error("seo-page: 404.html unavailable, using the built-in not-found page:", err);
      notFoundPromise = null;
      return null;
    });
  return notFoundPromise;
}

async function notFound(res, what) {
  const html = (await loadNotFoundHtml()) || renderNotFoundPage({
    heading: `We couldn't find that ${what}`,
    lede: "There are no school listings here yet, or the link may be mistyped.",
  });
  return send(res, 404, CACHE_NONE, html);
}

function redirect(res, location) {
  res.statusCode = 301;
  res.setHeader("Location", location);
  res.setHeader("Cache-Control", "public, max-age=3600");
  return res.end();
}

export default async function handler(req, res) {
  const params = new URL(req.url, "http://x").searchParams;
  const kind = params.get("kind");
  const state = String(params.get("state") || "");
  const city = String(params.get("city") || "");

  if (!["state", "city", "sitemap"].includes(kind)) return notFound(res, "page");
  if (kind !== "sitemap") {
    const validState = STATE_PATTERN.test(state) || (STATE_SLUG_PATTERN.test(state) && state.length <= 30);
    if (!validState) return notFound(res, kind);
    if (kind === "city" && (!CITY_PATTERN.test(city) || city.length > 120)) return notFound(res, "city");
  }

  // The canonical state URL uses the upper-case code. "ma", "Massachusetts" or
  // "massachusetts" go there with a 301; codes that aren't a US state are 404.
  let code = "";
  if (kind !== "sitemap") {
    code = US_STATES.code(state);
    if (!code) return notFound(res, kind);
  }

  let schools;
  try {
    schools = await fetchAllSchools(req.headers.host);
  } catch (err) {
    console.error(`seo-page: could not load schools for ${kind}:`, err);
    if (kind === "sitemap") return send(res, 503, CACHE_NONE, "Sitemap temporarily unavailable\n", "text/plain; charset=utf-8");
    return send(res, 503, CACHE_NONE, renderNotFoundPage({
      heading: "This page is temporarily unavailable",
      lede: "Please try again in a minute.",
    }));
  }

  if (kind === "sitemap") {
    return send(res, 200, CACHE_FOUND, renderSitemap(schools), "application/xml; charset=utf-8");
  }

  const groups = groupSchools(schools);
  const page = kind === "state"
    ? renderStatePage(code, groups)
    : renderCityPage(`${code}/${city}`, groups);
  // No school in this state/city: no page.
  if (!page) return notFound(res, kind);
  if (state !== code) return redirect(res, page.canonical);
  return send(res, 200, CACHE_FOUND, page.html);
}
