// Homepage data. The server (api/home-page.mjs) already rendered the counts,
// state links, map pins, school profiles and hero search options, and marks
// <body data-ssr="ok">. Then this file only keeps the hero's City list in step
// with the chosen State. If the server couldn't load data (data-ssr="failed"),
// it tries once here with the same shared code (assets/school-core.js).
import { getSchools, getReviewRatings } from "./schools-data.js?v=dec9593ff9";

const CORE = globalThis.ISR_CORE;

function wireHeroCities(citiesByState, allCities) {
  const stateSelect = document.getElementById("hero-state");
  const citySelect = document.getElementById("hero-city");
  if (!stateSelect || !citySelect) return;
  function updateCities() {
    const cities = stateSelect.value ? (citiesByState[stateSelect.value] || []) : allCities;
    const keep = citySelect.value;
    citySelect.replaceChildren(new Option("Any city", ""), ...cities.map((city) => new Option(city, city)));
    if (cities.includes(keep)) citySelect.value = keep;
  }
  stateSelect.addEventListener("change", updateCities);
}

function setAll(selector, value) {
  document.querySelectorAll(selector).forEach((el) => { el.textContent = value; });
}

function fillCard(school, ratings) {
  const card = document.querySelector(`[data-school-card="${CSS.escape(school.id)}"]`);
  if (!card) return;
  const set = (attr, text) => {
    const el = card.querySelector(`[${attr}="${CSS.escape(school.id)}"]`);
    if (el) el.textContent = text;
  };
  set("data-school-status", CORE.status(school));
  set("data-school-grades", school.grades || "");
  set("data-school-summary", [school.city, school.state, school.grades, school.enrollment].filter(Boolean).join(" · ") || CORE.NOT_PROVIDED);
  const t = CORE.tuition(school);
  set("data-school-tuition", t.known ? t.value : CORE.NOT_PROVIDED);
  const tags = String(school.accreditation || "").split(/[,;]+/).map((v) => v.trim()).filter(Boolean);
  const slot = card.querySelector(`[data-school-accreditation="${CSS.escape(school.id)}"]`);
  if (slot) {
    slot.replaceWith(...tags.map((v) => Object.assign(document.createElement("span"), { className: "school-card__tag", textContent: v })));
    if (!tags.length) card.querySelector(".school-card__tags").hidden = true;
  }
  const block = card.querySelector(".rating-block");
  if (block && ratings) {
    const r = CORE.reviewSummary(ratings[school.id] || []);
    const num = block.querySelector(".rating-block__num");
    const stars = block.querySelector(".rating-block__stars");
    num.hidden = stars.hidden = !r.count;
    num.textContent = r.count ? r.avg.toFixed(1) : "";
    stars.textContent = r.count ? CORE.stars(r.avg) : "";
    block.querySelector(".rating-block__count").textContent = r.text;
    block.dataset.ssr = "1";
  }
}

async function loadInBrowser() {
  const schools = await getSchools();
  if (!schools.length) throw new Error("No schools returned");
  const ratingsList = await getReviewRatings(); // {} when unavailable
  const st = CORE.stats(schools);
  const fmt = new Intl.NumberFormat();
  setAll("[data-school-count]", fmt.format(st.schools));
  setAll("[data-state-count]", fmt.format(st.stateCount));
  setAll("[data-state-codes]", st.states.map(CORE.stateName).join(" · "));
  document.querySelectorAll(".hero__count, [data-count-line]").forEach((el) => { el.hidden = false; });
  const links = document.querySelector(".home-state-links__list");
  if (links) links.innerHTML = CORE.stateLinksList(schools);
  schools.forEach((s) => fillCard(s, ratingsList));

  const stateSelect = document.getElementById("hero-state");
  if (stateSelect) {
    stateSelect.replaceChildren(new Option("Any state", ""), ...st.states.map((code) => new Option(CORE.stateName(code), code)));
  }
  const byState = Object.fromEntries(st.states.map((code) => [code, CORE.uniqueCities(schools, code)]));
  const all = CORE.uniqueCities(schools);
  const citySelect = document.getElementById("hero-city");
  if (citySelect) citySelect.replaceChildren(new Option("Any city", ""), ...all.map((c) => new Option(c, c)));
  wireHeroCities(byState, all);
  document.body.dataset.ssr = "ok";
}

if (document.body.dataset.ssr === "ok") {
  let byState = {};
  try { byState = JSON.parse(document.getElementById("heroCities")?.textContent || "{}") || {}; } catch { byState = {}; }
  const all = [...new Set(Object.values(byState).flat())].sort((a, b) => a.localeCompare(b));
  wireHeroCities(byState, all);
} else {
  try {
    await loadInBrowser();
  } catch (error) {
    // Counts stay hidden (never dashes); "Browse by state" keeps its baked list.
    console.error("Could not load homepage school data:", error);
  }
}
