// Server rendering for the homepage, the directory and the school profile.
//
// Each page is a template in templates/ with <!--ssr:name-->…<!--/ssr:name-->
// slots. The functions here fill them from live data using assets/school-core.js,
// the same code the browser uses, so crawlers, visitors without JavaScript and
// the first paint all see real counts, listings and profile details: never a
// dash, "Loading…" or a false "School not found".
//
// When the data can't be loaded the pages say so honestly: count lines are
// hidden (the number, not the page), the directory shows its load-failure state
// with a retry, and "Browse by state" keeps the state list baked in at build time.
import "../../assets/feature-flags.js";
import core from "../../assets/school-core.js";

export { core };
const SITE = "https://www.islamicschoolreview.com";

// Replaces every <!--ssr:name-->…<!--/ssr:name--> slot. The markers stay, so a
// slot can be found again (tests, re-renders). Function replacers keep "$&" etc. literal.
export function fill(html, name, content) {
  const re = new RegExp(`<!--ssr:${name}-->[\\s\\S]*?<!--/ssr:${name}-->`, "g");
  return html.replace(re, () => `<!--ssr:${name}-->${content}<!--/ssr:${name}-->`);
}

export function fillAll(html, parts) {
  return Object.entries(parts).reduce((out, [name, content]) => fill(out, name, content), html);
}

// Sets href on the element with this id (the id must come before href in the tag).
export function setHref(html, id, href) {
  const re = new RegExp(`(id="${id}"[^>]*?\\bhref=")[^"]*(")`);
  return html.replace(re, (_, a, b) => `${a}${core.esc(href)}${b}`);
}

// JSON safe inside <script type="application/json">.
export function jsonForScript(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

export function setDataScript(html, id, value) {
  const re = new RegExp(`(<script type="application/json" id="${id}">)[\\s\\S]*?(</script>)`);
  return html.replace(re, (_, a, b) => `${a}${jsonForScript(value)}${b}`);
}

// Just the fields the directory and homepage scripts need (keeps pages light).
export function slimSchool(s) {
  const cover = Array.isArray(s.photos) && s.photos[0] ? [{ url: s.photos[0].url, logo: s.photos[0].logo === true }] : [];
  return {
    id: s.id, name: s.name, city: s.city || "", state: s.state || "", grades: s.grades || "",
    website: s.website || "", tuition_range: s.tuition_range || "", tuition_school_year: s.tuition_school_year || "",
    description: s.description || "", photo_url: s.photo_url || "", photos: cover,
    claimed: !!s.claimed, verified: !!s.verified,
  };
}

// Hides every element marked data-count-line (used when counts can't load).
export function hideCountLines(html) {
  return html.replace(/(<[a-z]+\b[^>]*\bdata-count-line\b)/g, "$1 hidden");
}

const fmt = (n) => new Intl.NumberFormat("en-US").format(n);

// ---------------------------------------------------------------------------
// Homepage
// ---------------------------------------------------------------------------

// Fills the plain-text content of every element carrying this data attribute
// (e.g. <span data-school-count>—</span>).
function fillAttrText(html, attr, value) {
  const re = new RegExp(`(<([a-z0-9]+)\\b[^>]*\\b${attr}\\b[^>]*>)[^<]*(</\\2>)`, "gi");
  return html.replace(re, (_, open, _tag, close) => `${open}${value}${close}`);
}

// Fills the text of the element with data-attr="id".
function fillKeyed(html, attr, id, value) {
  const re = new RegExp(`(<([a-z0-9]+)\\b[^>]*\\b${attr}="${id}"[^>]*>)[^<]*(</\\2>)`, "i");
  return html.replace(re, (_, open, _tag, close) => `${open}${value}${close}`);
}

function ratingBlock(id, list) {
  const r = core.reviewSummary(list || []);
  const num = r.count ? `<span class="rating-block__num">${r.avg.toFixed(1)}</span>` : `<span class="rating-block__num" hidden></span>`;
  const stars = r.count ? `<div class="rating-block__stars">${core.stars(r.avg)}</div>` : `<div class="rating-block__stars" hidden></div>`;
  return { num, stars, count: `<div class="rating-block__count">${core.esc(r.text)}</div>` };
}

function fillFeaturedCard(html, s, ratings) {
  const id = s.id;
  html = fillKeyed(html, "data-school-status", id, core.esc(core.status(s)));
  html = fillKeyed(html, "data-school-grades", id, core.esc(s.grades || ""));
  html = fillKeyed(html, "data-school-summary", id,
    core.esc([s.city, s.state, s.grades, s.enrollment].filter(Boolean).join(" · ") || core.NOT_PROVIDED));
  const t = core.tuition(s);
  html = fillKeyed(html, "data-school-tuition", id, core.esc(t.known ? t.value : core.NOT_PROVIDED));
  // Accreditation tags only when sourced (normalizeSchool blanks unsourced values).
  const tags = String(s.accreditation || "").split(/[,;]+/).map((v) => v.trim()).filter(Boolean);
  html = html.replace(new RegExp(`<span data-school-accreditation="${id}"></span>`),
    () => tags.map((v) => `<span class="school-card__tag">${core.esc(v)}</span>`).join(""));
  if (!tags.length) {
    html = html.replace(new RegExp(`(<a [^>]*data-school-card="${id}"[\\s\\S]*?<div class="school-card__tags")>`), (_, a) => `${a} hidden>`);
  }
  if (ratings) {
    const block = new RegExp(`(<div class="rating-block" data-school-id="${id}")>([\\s\\S]*?)(<div class="rating-block__tuition">)`);
    const rb = ratingBlock(id, ratings[id]);
    html = html.replace(block, (_, open, _inner, tail) => `${open} data-ssr="1">
            ${rb.num}
            <div class="rating-block__body">
              ${rb.stars}
              ${rb.count}
            </div>
            ${tail}`);
  }
  return html;
}

// Pins on the homepage map, one per state with listings (positions are
// approximate on the stylized outline).
const PIN_POSITIONS = {
  AL: [66, 62], AK: [12, 80], AZ: [24, 60], AR: [55, 58], CA: [12, 52], CO: [33, 46], CT: [86, 35], DE: [82, 44],
  DC: [79, 46], FL: [72, 72], GA: [70, 62], HI: [22, 84], ID: [22, 30], IL: [59, 44], IN: [63, 44], IA: [52, 38],
  KS: [45, 50], KY: [65, 50], LA: [55, 68], ME: [90, 24], MD: [80, 45], MA: [87, 32], MI: [63, 34], MN: [51, 28],
  MS: [60, 64], MO: [54, 49], MT: [30, 26], NE: [44, 40], NV: [17, 44], NH: [87, 28], NJ: [83, 40], NM: [31, 60],
  NY: [80, 32], NC: [76, 54], ND: [43, 26], OH: [68, 42], OK: [46, 58], OR: [13, 30], PA: [77, 38], RI: [88, 34],
  SC: [74, 58], SD: [43, 33], TN: [64, 55], TX: [42, 68], UT: [25, 46], VT: [85, 26], VA: [77, 49], WA: [15, 20],
  WV: [72, 46], WI: [57, 31], WY: [31, 35],
};

export function renderHomePins(schools) {
  return core.stateLinks(schools).map((s) => {
    const [left, top] = PIN_POSITIONS[s.code] || [50, 50];
    return `<a class="map-pin" href="${s.href}" style="left: ${left}%; top: ${top}%;" title="${core.esc(s.name)}: ${s.count} school${s.count === 1 ? "" : "s"}" aria-label="${core.esc(s.name)}: ${s.count} school${s.count === 1 ? "" : "s"}">${s.count}</a>`;
  }).join("\n      ");
}

// data: { schools, ratings } on success, or null when schools couldn't load.
export function renderHome(template, data) {
  let html = template;
  if (!data || !Array.isArray(data.schools) || !data.schools.length) {
    // Hide the numbers, keep the page. The baked "Browse by state" list stays.
    html = html.replace(/<p class="hero__count"/, '<p class="hero__count" hidden');
    html = html.replace(/<body([^>]*)>/, '<body$1 data-ssr="failed">');
    return hideCountLines(html);
  }
  const { schools } = data;
  const ratings = data.ratings ? core.ratingsBySchool(data.ratings) : null;
  const st = core.stats(schools);

  html = fillAttrText(html, "data-school-count", fmt(st.schools));
  html = fillAttrText(html, "data-state-count", fmt(st.stateCount));
  html = fillAttrText(html, "data-state-codes", core.esc(st.states.map(core.stateName).join(" · ")));
  html = fill(html, "stateLinks", core.stateLinksList(schools));
  html = fill(html, "mapPins", renderHomePins(schools));

  // Hero search options (values only; the hero's wording and layout are untouched).
  const stateOptions = st.states.map((code) => `<option value="${code}">${core.esc(core.stateName(code))}</option>`).join("");
  html = html.replace(/(<select id="hero-state"[^>]*>\s*<option value="">Any state<\/option>)/, (m) => m + stateOptions);
  const cityOptions = core.uniqueCities(schools).map((c) => `<option value="${core.esc(c)}">${core.esc(c)}</option>`).join("");
  html = html.replace(/(<select id="hero-city"[^>]*>\s*<option value="">Any city<\/option>)/, (m) => m + cityOptions);
  const citiesByState = {};
  for (const code of st.states) citiesByState[code] = core.uniqueCities(schools, code);
  html = setDataScript(html, "heroCities", citiesByState);

  // Featured profiles: fill the ones that exist, drop any that no longer do.
  const byId = new Map(schools.map((s) => [s.id, s]));
  const ids = [...html.matchAll(/data-school-card="([^"]+)"/g)].map((m) => m[1]);
  for (const id of ids) {
    const s = byId.get(id);
    if (s) html = fillFeaturedCard(html, s, ratings);
    // A card holds no nested link, so its first </a> closes it.
    else html = html.replace(new RegExp(`<a [^>]*data-school-card="${id}"[\\s\\S]*?</a>`), "");
  }
  return html.replace(/<body([^>]*)>/, '<body$1 data-ssr="ok">');
}

// ---------------------------------------------------------------------------
// Directory
// ---------------------------------------------------------------------------

// data: { schools, ratings } or null (load failure). search: URLSearchParams.
export function renderDirectory(template, data, search) {
  let html = template;
  const ok = data && Array.isArray(data.schools) && data.schools.length > 0;
  const get = (k) => search.get(k);
  const schools = ok ? data.schools : [];
  const c = core.parseCriteria(get, core.uniqueCities(schools));
  html = html.replace(/(<input id="searchInput"[^>]*?)\s*\/>/, (_, a) => `${a} value="${core.esc(c.q)}" />`);

  if (!ok) {
    html = fill(html, "resultsCount", "School list unavailable");
    html = fill(html, "results", core.directoryError());
    html = html.replace(/<body([^>]*)>/, '<body$1 data-ssr="failed">');
    return html;
  }

  // null ratings = reviews couldn't load: cards then show no review line at all.
  const ratings = data.ratings ? core.ratingsBySchool(data.ratings) : null;
  const st = core.stats(schools);
  const sortMode = get("sort") === "state" ? "state" : "default";
  const list = core.sortBy(core.filter(schools, c), sortMode);

  // Intro, state links, form, count and results.
  html = fill(html, "stateCount", String(st.stateCount));
  html = fill(html, "stateWord", st.stateCount === 1 ? "state" : "states");
  html = fill(html, "stateLinks", core.stateLinksList(schools));
  const allStates = [...new Set(schools.map((s) => s.state).filter(Boolean))].sort();
  html = fill(html, "stateOptions", `<option value="">All states</option>` + allStates
    .map((s) => `<option value="${core.esc(s)}"${s === c.state ? " selected" : ""}>${core.esc(core.stateName(s) || s)}</option>`).join(""));
  html = fill(html, "cityOptions", `<option value="">Any city</option>` + core.uniqueCities(schools, c.state || undefined)
    .map((x) => `<option value="${core.esc(x)}"${x === c.city ? " selected" : ""}>${core.esc(x)}</option>`).join(""));
  html = html.replace(new RegExp(`(<option value="${c.grade || "__none__"}")>`), (_, a) => `${a} selected>`);
  if (sortMode === "state") html = html.replace(/(<option value="state")>/, (_, a) => `${a} selected>`);

  html = fill(html, "resultsCount", core.directoryCount(list.length, c));
  html = fill(html, "results", list.length
    ? list.map((s) => core.directoryCard(s, ratings ? ratings[s.id] || [] : null)).join("")
    : core.directoryEmpty(c, schools));
  const scope = c.state ? [core.stateName(c.state), c.city].filter(Boolean).join(" · ") : (c.city || "All states");
  html = fill(html, "crumbScope", core.esc(scope));
  if (c.state) {
    html = html.replace(/<title>[^<]*<\/title>/, () => `<title>Islamic schools in ${core.esc(core.stateName(c.state))} — Islamic School Review</title>`);
  }
  html = setDataScript(html, "directoryData", { schools: schools.map(slimSchool), ratings });
  return html.replace(/<body([^>]*)>/, '<body$1 data-ssr="ok">');
}

// ---------------------------------------------------------------------------
// Profile body (head tags are filled by renderProfilePage in school-page.mjs)
// ---------------------------------------------------------------------------

// reviews: approved reviews for this school, or null if they couldn't load.
// all: every school (for "Similar schools"), or null.
export function renderProfileBody(html, school, { reviews = null, all = null } = {}) {
  const parts = core.profileParts(school, { site: SITE, reviews });
  html = fillAll(html, parts);
  const links = core.profileLinks(school, SITE);
  for (const id of ["schoolCorrectionLink", "schoolOutOfDateLink", "schoolEditLink"]) html = setHref(html, id, links.contact);
  for (const id of ["schoolReviewLink", "writeReviewBtn"]) html = setHref(html, id, links.review);
  if (parts.gradeBars) html = html.replace(/(<div class="report-card" id="schoolGradeBars") hidden>/, (_, a) => `${a}>`);
  if (all) {
    const sim = core.similar(school, all);
    html = fill(html, "similarHeading", core.esc(sim.heading));
    html = fill(html, "similar", sim.schools.map(core.similarCard).join("") || `<p class="muted">No other schools listed yet.</p>`);
  } else {
    html = html.replace(/<section id="similar">[\s\S]*?<\/section>/, "");
  }
  return setDataScript(html, "schoolData", {
    id: school.id, name: school.name, city: school.city || "", state: school.state || "",
    photos: school.photos || [], photo_url: school.photo_url || "",
  });
}
