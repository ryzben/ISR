// Shared HTML templates for the static SEO pages (scripts/generate-seo-pages.mjs)
// and the on-demand school pages (api/school-page.mjs). Keep both callers on
// this one copy so /schools/<slug> looks the same however it is produced.
//
// Self-contained on purpose: assets/schools-data.js is an ES module in a .js
// file with no package.json "type", which only loads on Node versions that
// auto-detect ESM. The three helpers below are copies; keep them in sync with
// assets/schools-data.js.
//
// State names, slugs and state-page data come from assets/us-states.js, the one
// shared list (a plain script, so it loads in Node and in the browser alike).
import usStates from "../../assets/us-states.js";

export function schoolSlug(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function schoolPagePath(id) {
  const schoolId = schoolSlug(id);
  return schoolId ? `schools/${schoolId}` : "directory";
}

// A school's photos as [{url, alt, logo}], cover first (max 3, http(s) only).
// Falls back to the single photo_url for schools whose photos list is empty.
// Keep in sync with the copies in school.html and admin.html.
export function schoolPhotos(school) {
  const isHttp = (u) => /^https?:\/\//i.test(String(u || ""));
  const list = Array.isArray(school?.photos) && school.photos.length
    ? school.photos
    : (school?.photo_url ? [{ url: school.photo_url }] : []);
  return list
    .filter((p) => p && isHttp(p.url))
    .slice(0, 3)
    .map((p, i) => ({
      url: String(p.url),
      alt: String(p.alt || "").trim() || `${school.name || "School"} photo ${i + 1}`,
      logo: p.logo === true,
    }));
}

// Accreditation is shown only when the listing records where it came from
// (accreditation_source). It is never hard-coded or guessed from the description.
// Keep in sync with normalizeSchool in assets/schools-data.js.
export function normalizeSchool(school) {
  const description = String(school.description || "");
  const enrollment = description.match(/\b(?:serves|serving|with)\s+([\d,]+\+?)\s+students?\b/i);
  const accreditation = String(school.accreditation || "").trim();
  const accreditationSource = String(school.accreditation_source || "").trim();

  return {
    ...school,
    enrollment: school.enrollment || (enrollment ? `${enrollment[1]} students` : ""),
    accreditation: accreditation && accreditationSource ? accreditation : "",
    accreditation_source: accreditation && accreditationSource ? accreditationSource : "",
  };
}

export const NOT_PROVIDED = "Not provided";

// "Dec 8, 2026" from a date or timestamp string; "" if missing or invalid.
export function formatDay(value) {
  const day = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const d = new Date(`${day}T12:00:00Z`);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

// A source as HTML: a link when it is a web address, plain text otherwise.
export function sourceHtml(source) {
  const text = String(source || "").trim();
  if (!text) return "";
  if (!/^https?:\/\//i.test(text)) return escapeHtml(text);
  const label = text.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
  return `<a href="${escapeHtml(text)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`;
}

// Accreditation row: the sourced value with its source and check date, or "Not provided".
export function accreditationDetail(school) {
  if (!school.accreditation) return detail("Accreditation", "");
  const checked = formatDay(school.accreditation_checked);
  const note = `Source: ${sourceHtml(school.accreditation_source)}${checked ? `, checked ${escapeHtml(checked)}` : ""}`;
  return `<dt>Accreditation</dt><dd>${escapeHtml(school.accreditation)} <span class="muted small">(${note})</span></dd>`;
}

export const SITE = "https://www.islamicschoolreview.com";
export const MIN_INDEXABLE_WORDS = 60;
// All 50 states + DC, from the shared list in assets/us-states.js.
export const US_STATES = usStates;
export const STATE_NAMES = usStates.names;

// A school's state as a two-letter code ("ma", "Massachusetts" -> "MA"), or ""
// if it isn't one of the 50 states + DC.
export function stateCodeOf(school) {
  return usStates.code(school?.state);
}

// Full state name for display; falls back to the stored value.
function stateNameOf(school) {
  const code = stateCodeOf(school);
  return code ? usStates.name(code) : String(school?.state || "");
}

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

export function contentWordCount(content) {
  const text = content
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:amp|lt|gt|quot|#39);/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (text.match(/[\p{L}\p{N}]+(?:[-'][\p{L}\p{N}]+)*/gu) || []).length;
}

// Styles for the plain listing pages (also used by the profile's <noscript> copy).
const LISTING_CSS = `    .seo-content { max-width: 960px; margin: 0 auto; }
    .seo-list { display: grid; grid-template-columns: repeat(auto-fit,minmax(240px,1fr)); gap: 16px; margin-top: 24px; }
    .seo-card { padding: 20px; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--surface,#fff); }
    .seo-card h2,.seo-card h3 { margin-top: 0; }
    .seo-details { display: grid; grid-template-columns: minmax(140px,1fr) 2fr; gap: 10px 20px; }
    .seo-details dt { font-weight: 600; color: var(--ink-soft); }
    .seo-details dd { margin: 0; overflow-wrap: anywhere; }
    .seo-gallery { display: grid; grid-template-columns: repeat(auto-fill,minmax(200px,1fr)); gap: 12px; margin: 0 0 24px; padding: 0; list-style: none; }
    .seo-gallery img { display: block; width: 100%; aspect-ratio: 4/3; object-fit: cover; border-radius: var(--r-md); border: 1px solid var(--line); background: var(--bg,#f4f6f9); }
    .seo-gallery img.is-logo { object-fit: contain; background: #fff; padding: 12px; }`;

// Pages under /schools/, /states/ and /cities/ use <base href="/">, which makes
// a fragment link such as "Skip to content" (href="#main") point at the
// homepage. This keeps fragment links on the current page.
const FRAGMENT_LINK_FIX = `<script>
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented) return; // e.g. the skip link, handled in site-chrome.js
    var id = a.getAttribute("href").slice(1);
    e.preventDefault();
    if (!id) return;
    var t = document.getElementById(id);
    if (!t) return;
    if (!t.hasAttribute("tabindex")) t.setAttribute("tabindex", "-1");
    t.scrollIntoView();
    t.focus({ preventScroll: true });
    history.replaceState(null, "", "#" + id);
  });
  </script>`;

export function pageTemplate({ title, description, canonical, content, robots: robotsOverride }) {
  const safeTitle = escapeHtml(title);
  const safeDescription = escapeHtml(description);
  const robots = robotsOverride || (contentWordCount(content) >= MIN_INDEXABLE_WORDS
    ? "index,follow"
    : "noindex,follow");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <base href="/" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDescription}" />
  <meta name="robots" content="${robots}" />
  <link rel="canonical" href="${SITE}${canonical}" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <meta name="theme-color" content="#0F5132" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Islamic School Review" />
  <meta property="og:url" content="${SITE}${canonical}" />
  <meta property="og:title" content="${safeTitle}" />
  <meta property="og:description" content="${safeDescription}" />
  <meta property="og:image" content="${SITE}/assets/og-image.svg" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${safeTitle}" />
  <meta name="twitter:description" content="${safeDescription}" />
  <meta name="twitter:image" content="${SITE}/assets/og-image.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600;6..72,700&amp;family=Public+Sans:wght@400;500;600;700&amp;display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="/assets/styles.css?v=bd30c8631e" />
  <style>
${LISTING_CSS}
  </style>
  ${FRAGMENT_LINK_FIX}
</head>
<body>
<script src="/assets/site-chrome.js?v=cbc2273b37"></script>
<main id="main">
  <section class="section section--alt"><div class="container seo-content">
    ${content}
  </div></section>
</main>
<div id="site-footer"></div>
<script src="/assets/main.js?v=f3978bfb40"></script>
</body>
</html>
`;
}

export function schoolCard(school) {
  const schoolPath = `/${schoolPagePath(school.id)}`;
  const location = [school.city, school.state].filter(Boolean).join(", ");
  const details = [
    school.grades ? `<p>Grades: ${escapeHtml(school.grades)}</p>` : "",
    school.description ? `<p>${escapeHtml(school.description)}</p>` : "",
  ].filter(Boolean);
  return `<article class="seo-card">
    <h3><a href="${schoolPath}">${escapeHtml(school.name)}</a></h3>
    <p class="muted">${escapeHtml(location)}</p>
${details.length ? `    ${details.join("\n    ")}\n` : ""}    <a class="btn btn--ghost btn--sm" href="${schoolPath}">View listing</a>
  </article>`;
}

export function detail(label, value) {
  return `<dt>${escapeHtml(label)}</dt><dd>${value ? escapeHtml(value) : NOT_PROVIDED}</dd>`;
}

// Full /schools/<slug> page for one school record.
// Returns { html, canonical, indexable } so the generator can build the sitemap.
export function renderSchoolPage(school) {
  const id = schoolSlug(school.id);
  const location = [school.city, stateNameOf(school)].filter(Boolean).join(", ");
  const canonical = `/schools/${id}`;
  // State and city pages exist only for the 50 states + DC, so only those are linked.
  const stateCode = stateCodeOf(school);
  const cityPath = stateCode && schoolSlug(school.city) ? `/cities/${stateCode}/${schoolSlug(school.city)}` : "";
  const website = /^https?:\/\//i.test(school.website || "")
    ? `<a href="${escapeHtml(school.website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(school.website.replace(/^https?:\/\//i, ""))}</a>`
    : "";
  const email = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(school.email || "")
    ? `<a href="mailto:${escapeHtml(school.email)}">${escapeHtml(school.email)}</a>`
    : "";
  const details = [
    detail("Location", location),
    detail("Grades", school.grades),
    school.programs ? detail("Programs", school.programs) : "",
    detail("Tuition", school.tuition_range),
    detail("Enrollment", school.enrollment),
    accreditationDetail(school),
    school.address ? detail("Address", school.address) : "",
    school.phone ? detail("Phone", school.phone) : "",
    email ? `<dt>Email</dt><dd>${email}</dd>` : "",
    school.website ? `<dt>Website</dt><dd>${website}</dd>` : "",
  ].filter(Boolean).join("\n        ");
  const photos = schoolPhotos(school);
  const gallery = photos.length
    ? `
    <h2>Photos</h2>
    <ul class="seo-gallery">
      ${photos.map((p, i) => `<li><img src="${escapeHtml(p.url)}" alt="${escapeHtml(p.alt)}" loading="${i === 0 ? "eager" : "lazy"}" decoding="async"${p.logo ? ' class="is-logo"' : ""} /></li>`).join("\n      ")}
    </ul>`
    : "";
  const actions = [
    cityPath ? `<a class="btn btn--ghost" href="${cityPath}">More schools in ${escapeHtml(school.city)}</a>` : "",
    `<a class="btn btn--primary" href="/claim?school_id=${encodeURIComponent(school.id)}&amp;school_name=${encodeURIComponent(school.name)}">Request a listing claim</a>`,
  ].filter(Boolean).join("\n      ");
  const content = `<div class="breadcrumbs"><a href="/">Home</a> · <a href="/directory">Directory</a>${stateCode ? ` · <a href="/states/${stateCode}">${escapeHtml(usStates.name(stateCode))}</a>` : ""}  ${cityPath ? ` · <a href="${cityPath}">${escapeHtml(school.city)}</a>` : ""}</div>
    <span class="eyebrow">School listing</span>
    <h1>${escapeHtml(school.name)}</h1>
    <p class="lede">${escapeHtml(location || "Islamic school listing")}. Listing details may change; confirm current information directly with the school.</p>
    <div class="seo-card">
      <h2>Available listing details</h2>
      <dl class="seo-details">
        ${details}
      </dl>
    </div>${gallery}
    <div class="seo-list">
      ${actions}
    </div>`;
  const html = pageTemplate({
    title: `${school.name} in ${location || "the United States"} | Islamic School Review`,
    description: `View available listing details for ${school.name}${location ? ` in ${location}` : ""}. Confirm current information directly with the school.`,
    canonical,
    content,
  });
  return { html, canonical, content, indexable: contentWordCount(content) >= MIN_INDEXABLE_WORDS };
}

// The full /schools/<slug> page: the interactive profile (school.html, with
// parent ratings, reviews, Write a review, Save, Compare and similar schools)
// served at the clean URL, with title, description, canonical, robots, social
// tags and JSON-LD filled in on the server so crawlers see them without JS.
// The plain listing goes in a <noscript> block for visitors and crawlers that
// don't run JavaScript. Robots follows the same 60-word rule as the listing,
// so thin listings stay noindex and out of the sitemap.
//
// `template` is the raw school.html text. Returns null if it doesn't look like
// school.html, so the caller can fall back to renderSchoolPage().
export function renderProfilePage(school, template) {
  if (typeof template !== "string" || !template.includes('id="schoolMain"') || !template.includes('<main id="main">')) {
    return null;
  }
  const listing = renderSchoolPage(school);
  const id = schoolSlug(school.id);
  const location = [school.city, stateNameOf(school)].filter(Boolean).join(", ");
  const url = `${SITE}/schools/${id}`;
  const title = `${school.name} in ${location || "the United States"} | Islamic School Review`;
  const description = school.description
    ? clip(String(school.description).replace(/\s+/g, " ").trim(), 155)
    : `Parent reviews, ratings and listing details for ${school.name}${location ? ` in ${location}` : ""}.`;
  const robots = listing.indexable ? "index,follow" : "noindex,follow";
  const cover = schoolPhotos(school)[0];
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const u = escapeHtml(url);
  const img = escapeHtml(cover ? cover.url : `${SITE}/assets/og-image.svg`);

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "School",
    name: school.name,
    url,
    description: school.description || undefined,
    telephone: school.phone || undefined,
    image: cover ? cover.url : undefined,
    address: {
      "@type": "PostalAddress",
      streetAddress: school.address || undefined,
      addressLocality: school.city || undefined,
      addressRegion: school.state || undefined,
      addressCountry: "US",
    },
    sameAs: /^https?:\/\//i.test(school.website || "") ? [school.website] : undefined,
  }).replace(/</g, "\\u003c");

  const meta = (attr, name, value) => [
    new RegExp(`<meta ${attr}="${name}" content="[^"]*"\\s*/?>`),
    `<meta ${attr}="${name}" content="${value}" />`,
  ];
  const swaps = [
    [/<head>/, `<head>\n  <base href="/" />`],
    [/<title>[\s\S]*?<\/title>/, `<title>${t}</title>\n  <meta name="robots" content="${robots}" />`],
    meta("name", "description", d),
    [/<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${u}" />`],
    meta("property", "og:url", u),
    meta("property", "og:title", t),
    meta("property", "og:description", d),
    meta("property", "og:image", img),
    meta("name", "twitter:title", t),
    meta("name", "twitter:description", d),
    meta("name", "twitter:image", img),
    [/<script id="schoolJsonLd" type="application\/ld\+json">[\s\S]*?<\/script>/, `<script id="schoolJsonLd" type="application/ld+json">${jsonLd}</script>`],
    [/<\/head>/, `  <noscript><style>\n${LISTING_CSS}\n  </style></noscript>\n  ${FRAGMENT_LINK_FIX}\n</head>`],
    [/<main id="main">/, `<main id="main">\n<noscript><section class="section section--alt"><div class="container seo-content">\n${listing.content}\n</div></section></noscript>`],
  ];
  // A function replacement inserts the text literally ("$&", "$'" in school text stay as typed).
  return swaps.reduce((html, [pattern, value]) => html.replace(pattern, () => value), template);
}

// Shortens text to at most `max` characters at a word boundary, adding "…".
function clip(text, max) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, "")}…`;
}

export function renderNotFoundPage({
  heading = "We couldn't find that school",
  lede = "The listing may have been removed or the link may be mistyped.",
} = {}) {
  return pageTemplate({
    title: "School not found | Islamic School Review",
    description: "We could not find this school listing.",
    canonical: "/directory",
    robots: "noindex,follow",
    content: `<span class="eyebrow">School listing</span>
    <h1>${escapeHtml(heading)}</h1>
    <p class="lede">${escapeHtml(lede)}</p>
    <div class="seo-list">
      <a class="btn btn--primary" href="/directory">Browse the directory</a>
      <a class="btn btn--ghost" href="/add-school">List your school</a>
    </div>`,
  });
}

// ---------------------------------------------------------------------------
// State, city and sitemap pages (rendered on request by api/seo-page.mjs)
// ---------------------------------------------------------------------------

export const CORE_SITEMAP_PATHS = [
  "/", "/directory", "/about", "/blog", "/blog-post", "/contact", "/claim",
  "/add-school", "/privacy", "/terms",
];

// Only the 50 states + DC get pages, and only while they have a school: a
// state or city with no school is absent from these maps, so it has no page,
// no link and no sitemap entry. "ma", " MA" and "Massachusetts" all count as MA.
export function groupSchools(schools) {
  const byState = new Map();
  const byCity = new Map();
  for (const school of schools) {
    const state = stateCodeOf(school);
    if (!state) continue;
    if (!byState.has(state)) byState.set(state, []);
    byState.get(state).push(school);
    const city = String(school.city || "").trim();
    const citySlug = schoolSlug(city);
    if (!citySlug) continue;
    const key = `${state}/${citySlug}`;
    if (!byCity.has(key)) byCity.set(key, { state, city, schools: [] });
    byCity.get(key).schools.push(school);
  }
  return { byState, byCity };
}

// Schools whose state isn't one of the 50 states + DC (so they appear on no
// state or city page). The build script reports them.
export function schoolsWithoutStatePage(schools) {
  return schools.filter((school) => !stateCodeOf(school));
}

const byName = (a, b) => String(a.name).localeCompare(String(b.name));

// "Home · Directory · Florida": every item links except the last (the current page).
function renderBreadcrumb(items) {
  const parts = items.map((item, i) => (i === items.length - 1
    ? `<span>${escapeHtml(item.label)}</span>`
    : `<a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a>`));
  return `<div class="breadcrumbs">${parts.join(" · ")}</div>`;
}

// Page data (name, path, title, description, heading, breadcrumb) for every
// state is ready in assets/us-states.js; the page is built only when the state
// has at least one school.
export function renderStatePage(state, groups) {
  const records = groups.byState.get(state);
  const info = usStates.get(state);
  if (!records?.length || !info || info.code !== state) return null;
  const cities = [...groups.byCity.values()].filter((item) => item.state === state)
    .sort((a, b) => a.city.localeCompare(b.city));
  const cityLinks = cities.map((item) => `<li><a href="/cities/${state}/${schoolSlug(item.city)}">${escapeHtml(item.city)}</a></li>`).join("");
  const schoolLinks = records.slice().sort(byName).map(schoolCard).join("");
  const canonical = info.path;
  const content = `${renderBreadcrumb(info.breadcrumb)}
    <span class="eyebrow">Browse by state</span>
    <h1>${escapeHtml(info.heading)}</h1>
    <p class="lede">Browse school listings by city. Listing information may change; confirm current details directly with each school.</p>
    ${cityLinks ? `<h2>Cities</h2><ul class="seo-list">${cityLinks}</ul>` : ""}
    <h2>School listings</h2><div class="seo-list">${schoolLinks}</div>`;
  const html = pageTemplate({
    title: info.title,
    description: info.description,
    canonical,
    content,
  });
  return { html, canonical, indexable: contentWordCount(content) >= MIN_INDEXABLE_WORDS };
}

export function renderCityPage(key, groups) {
  const item = groups.byCity.get(key);
  if (!item?.schools.length) return null;
  const info = usStates.get(item.state);
  const stateName = info.name;
  const canonical = `/cities/${key}`;
  const schoolLinks = item.schools.slice().sort(byName).map(schoolCard).join("");
  const content = `${renderBreadcrumb([...info.breadcrumb, { label: item.city, href: canonical }])}
    <span class="eyebrow">Browse by city</span>
    <h1>Islamic schools in ${escapeHtml(item.city)}, ${escapeHtml(stateName)}</h1>
    <p class="lede">Browse school listings in ${escapeHtml(item.city)}. Listing information may change; confirm current details directly with each school.</p>
    <div class="seo-list">${schoolLinks}</div>`;
  const html = pageTemplate({
    title: `Islamic schools in ${item.city}, ${stateName} | Islamic School Review`,
    description: `Browse Islamic school listings in ${item.city}, ${stateName}, and view available school details.`,
    canonical,
    content,
  });
  return { html, canonical, indexable: contentWordCount(content) >= MIN_INDEXABLE_WORDS };
}

// Every state and city page that exists right now (states and cities with at
// least one school), with whether it is indexable. Used by the sitemap and the
// build script, so both always agree with what /states and /cities serve.
export function listSeoPages(schools) {
  const groups = groupSchools(schools);
  const day = (value) => (value ? String(value).slice(0, 10) : "");
  const newest = (rows) => rows.map((s) => day(s.updated_at || s.created_at)).sort().pop() || "";
  const states = [...groups.byState.keys()].sort().map((state) => {
    const page = renderStatePage(state, groups);
    const rows = groups.byState.get(state);
    return { kind: "state", state, name: usStates.name(state), url: page.canonical, indexable: page.indexable, schools: rows.length, lastmod: newest(rows) };
  });
  const cities = [...groups.byCity.keys()].sort().map((key) => {
    const page = renderCityPage(key, groups);
    const item = groups.byCity.get(key);
    return { kind: "city", state: item.state, city: item.city, url: page.canonical, indexable: page.indexable, schools: item.schools.length, lastmod: newest(item.schools) };
  });
  return { groups, states, cities, newest };
}

// Pages with fewer than MIN_INDEXABLE_WORDS words are noindex and left out.
// lastmod is the newest updated_at of the school(s) on that page; the core
// pages have no reliable date, so they carry none.
export function renderSitemap(schools) {
  const { states, cities, newest } = listSeoPages(schools);
  const entries = CORE_SITEMAP_PATHS.map((url) => ({ url, lastmod: "" }));
  for (const school of schools.slice().sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
    const page = renderSchoolPage(school);
    if (page.indexable) entries.push({ url: page.canonical, lastmod: newest([school]) });
  }
  for (const page of [...states, ...cities]) {
    if (page.indexable) entries.push({ url: page.url, lastmod: page.lastmod });
  }
  const urls = entries.map(({ url, lastmod }) =>
    `  <url><loc>${SITE}${escapeHtml(url)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

// "Browse by state" block baked into directory.html for crawlers and no-JS
// visitors (only states with schools). directory.html also rebuilds this list
// from live data on load.
export function renderStateLinksBlock(schools) {
  const states = [...groupSchools(schools).byState.keys()].sort();
  const links = states
    .map((state) => `<li><a href="/states/${escapeHtml(state)}">${escapeHtml(usStates.name(state))} (${escapeHtml(state)})</a></li>`)
    .join("\n        ");
  return `<!-- GENERATED STATE LINKS:START -->\n    <nav class="directory-state-links" aria-label="Browse schools by state">\n      <h2 class="directory-state-links__title">Browse by state</h2>\n      <ul class="directory-state-links__list">\n        ${links}\n      </ul>\n    </nav>\n    <!-- GENERATED STATE LINKS:END -->`;
}

// The directory intro, baked for crawlers and no-JS visitors; directory.html
// updates the count from live data on load.
export function renderDirectoryIntro(schools) {
  const count = groupSchools(schools).byState.size;
  return `<!-- GENERATED DIRECTORY INTRO:START --><p>Browse Islamic schools across <span data-dir-state-count>${count}</span> U.S. <span data-dir-state-word>${count === 1 ? "state" : "states"}</span>. Filter by state, city, and grade level to find the right fit for your family.</p><!-- GENERATED DIRECTORY INTRO:END -->`;
}
