// State and city pages: every state is ready, but only states and cities
// with at least one school get a page, a link or a sitemap entry.
// Run: node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import usStates from "../assets/us-states.js";
import {
  groupSchools, listSeoPages, renderCityPage, renderSitemap, renderStateLinksBlock,
  renderStatePage, renderSchoolPage, renderProfilePage, STATE_NAMES,
} from "../api/_lib/school-page.mjs";
import handler from "../api/seo-page.mjs";

const description = "A full-time Islamic school offering a rigorous academic program alongside Quran, Arabic and Islamic studies for students from kindergarten through eighth grade, with small class sizes and experienced teachers.";
const SCHOOLS = [
  { id: "harmony-academy", name: "Harmony Academy", city: "Cambridge", state: "MA", grades: "K-8", description, created_at: "2026-12-10T10:00:00Z" },
  { id: "al-furqan-academy", name: "Al-Furqan Academy", city: "Jacksonville", state: "FL", grades: "PK-12", description, created_at: "2026-05-01T10:00:00Z" },
  { id: "my-academy", name: "MY Academy", city: "Jacksonville", state: "FL", grades: "PK-8", description, created_at: "2026-05-01T10:00:00Z" },
  { id: "the-iman-academy", name: "The Iman Academy", city: "Houston", state: "TX", grades: "PK-12", description, created_at: "2026-05-01T10:00:00Z" },
  { id: "lowercase-state", name: "Lowercase State School", city: "Austin", state: "tx", grades: "K-5", description },
  { id: "abroad", name: "Abroad School", city: "Toronto", state: "ON", description },
];

test("the shared list has all 50 states + DC, each with page data", () => {
  assert.equal(usStates.list.length, 51);
  assert.equal(new Set(usStates.list.map((s) => s.code)).size, 51);
  for (const s of usStates.list) {
    assert.match(s.code, /^[A-Z]{2}$/);
    assert.match(s.slug, /^[a-z]+(-[a-z]+)*$/);
    assert.equal(s.path, `/states/${s.code}`);
    assert.equal(s.title, `Islamic schools in ${s.name} | Islamic School Review`);
    assert.ok(s.description.includes(s.name));
    assert.deepEqual(s.breadcrumb.map((b) => b.label), ["Home", "Directory", s.name]);
  }
  assert.equal(usStates.name("MA"), "Massachusetts");
  assert.equal(usStates.code("massachusetts"), "MA");
  assert.equal(usStates.code("new-york"), "NY");
  assert.equal(usStates.code("District of Columbia"), "DC");
  assert.equal(usStates.code("ON"), "");
  assert.equal(STATE_NAMES.MA, "Massachusetts");
});

test("Massachusetts and Cambridge pages exist and list Harmony Academy", () => {
  const groups = groupSchools(SCHOOLS);
  const state = renderStatePage("MA", groups);
  assert.ok(state);
  assert.match(state.html, /<title>Islamic schools in Massachusetts \| Islamic School Review<\/title>/);
  assert.match(state.html, /Home<\/a> · <a href="\/directory">Directory<\/a> · <span>Massachusetts<\/span>/);
  assert.match(state.html, /href="\/schools\/harmony-academy"/);
  assert.match(state.html, /href="\/cities\/MA\/cambridge"/);

  const city = renderCityPage("MA/cambridge", groups);
  assert.ok(city);
  assert.match(city.html, /<a href="\/states\/MA">Massachusetts<\/a> · <span>Cambridge<\/span>/);
  assert.match(city.html, /Islamic schools in Cambridge, Massachusetts/);
  assert.match(city.html, /href="\/schools\/harmony-academy"/);
});

test("school breadcrumb and title use the full state name", () => {
  const page = renderSchoolPage(SCHOOLS[0]);
  assert.match(page.html, /<a href="\/states\/MA">Massachusetts<\/a>/);
  assert.match(page.html, /<title>Harmony Academy in Cambridge, Massachusetts \| Islamic School Review<\/title>/);
  const template = '<html><head><title>x</title></head><body><main id="main"><div id="schoolMain"></div></main></body></html>';
  assert.match(renderProfilePage(SCHOOLS[0], template), /Harmony Academy in Cambridge, Massachusetts/);
});

test("states and cities with no school have no page", () => {
  const groups = groupSchools(SCHOOLS);
  assert.equal(renderStatePage("OH", groups), null);
  assert.equal(renderCityPage("OH/columbus", groups), null);
  assert.equal(renderCityPage("MA/boston", groups), null);
  assert.equal(renderStatePage("ON", groups), null); // not a US state
  // "tx" counts as Texas, so Austin is on the Texas page.
  assert.ok(renderCityPage("TX/austin", groups));
  assert.deepEqual([...groups.byState.keys()].sort(), ["FL", "MA", "TX"]);
});

test("sitemap and directory links list only states with schools", () => {
  const { states } = listSeoPages(SCHOOLS);
  assert.deepEqual(states.map((s) => s.url), ["/states/FL", "/states/MA", "/states/TX"]);
  const sitemap = renderSitemap(SCHOOLS);
  assert.match(sitemap, /\/states\/MA</);
  assert.match(sitemap, /\/cities\/MA\/cambridge</);
  assert.doesNotMatch(sitemap, /\/states\/(OH|ON)</);
  const block = renderStateLinksBlock(SCHOOLS);
  assert.match(block, /Massachusetts \(MA\)/);
  assert.doesNotMatch(block, /Ohio|ON\)/);
});

test("thin pages stay noindex and out of the sitemap", () => {
  const thin = [{ id: "tiny", name: "Tiny", city: "Clinton", state: "IA" }];
  const { states, cities } = listSeoPages(thin);
  assert.equal(states[0].indexable, false);
  assert.equal(cities[0].indexable, false);
  assert.match(renderStatePage("IA", groupSchools(thin)).html, /noindex,follow/);
  assert.doesNotMatch(renderSitemap(thin), /\/states\/IA/);
});

// The request handler, with Supabase stubbed.
async function request(query) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify(SCHOOLS), { status: 200, headers: { "content-type": "application/json" } });
  const res = { statusCode: 200, headers: {}, body: "", setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(b = "") { this.body = String(b); } };
  try {
    await handler({ url: `/api/seo-page?${query}`, headers: { host: "localhost" } }, res);
  } finally {
    globalThis.fetch = realFetch;
  }
  return res;
}

test("handler: pages with schools are 200, everything else 404", async () => {
  assert.equal((await request("kind=state&state=MA")).statusCode, 200);
  assert.equal((await request("kind=city&state=MA&city=cambridge")).statusCode, 200);
  assert.equal((await request("kind=state&state=OH")).statusCode, 404);
  assert.equal((await request("kind=state&state=ohio")).statusCode, 404);
  assert.equal((await request("kind=city&state=OH&city=columbus")).statusCode, 404);
  assert.equal((await request("kind=state&state=ZZ")).statusCode, 404);
  const notFound = await request("kind=state&state=OH");
  assert.equal(notFound.headers["cache-control"], "no-store");
});

test("handler: names, slugs and lower-case codes redirect to the code URL", async () => {
  for (const state of ["ma", "massachusetts", "Massachusetts"]) {
    const res = await request(`kind=state&state=${state}`);
    assert.equal(res.statusCode, 301, state);
    assert.equal(res.headers.location, "/states/MA");
  }
  const city = await request("kind=city&state=ma&city=cambridge");
  assert.equal(city.statusCode, 301);
  assert.equal(city.headers.location, "/cities/MA/cambridge");
});
