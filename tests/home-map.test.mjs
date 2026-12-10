// Homepage state map (real US outline, one pin per listed state) and the
// checklist band's desktop padding.
// Run: node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderHome } from "../api/_lib/pages.mjs";
import { renderHomeMap, mapStates, spreadPins } from "../api/_lib/us-map.mjs";
import { STATES } from "../api/_lib/us-map-data.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOME = readFileSync(path.join(ROOT, "templates/home.html"), "utf8");

const link = (code, count = 1) => ({ code, name: STATES[code].name, count, href: `/states/${code}` });
const LIVE = [["CA", 3], ["FL", 15], ["GA", 2], ["IA", 1], ["MA", 1], ["NJ", 3], ["NV", 1], ["NY", 4], ["TX", 15], ["VA", 1], ["WY", 2]].map(([c, n]) => link(c, n));
const pinsOf = (html) => [...html.matchAll(/<a class="map-pin" href="\/states\/([A-Z]{2})" style="([^"]*)"/g)].map(([, code, style]) => {
  const v = (k) => Number((style.match(new RegExp(`(?:^|;)${k}:(-?[\\d.]+)`)) || [0, 0])[1]);
  return { code, left: v("left"), top: v("top"), nx: v("--nx"), ny: v("--ny"), dx: v("--dx"), dy: v("--dy") };
});
const ar = (html) => Number(html.match(/--ar:([\d.]+)/)[1]);

test("map: real state shapes for all 50 states and DC, each with a pin spot", () => {
  assert.equal(Object.keys(STATES).length, 51);
  for (const [code, s] of Object.entries(STATES)) {
    assert.ok(s.polys.length > 0, code);
    assert.ok(s.pin.every(Number.isFinite), code);
  }
});

test("map: Alaska and Hawaii are drawn only when a school is listed there", () => {
  assert.equal(mapStates(new Set()).length, 49);
  assert.ok(!mapStates(new Set()).includes("AK") && !mapStates(new Set()).includes("HI"));
  const without = renderHomeMap(LIVE);
  const withAK = renderHomeMap([...LIVE, link("AK")]);
  assert.doesNotMatch(without, /states\/(AK|HI)"/);
  assert.match(withAK, /href="\/states\/AK"/);
  assert.ok(ar(withAK) > ar(without), "the frame widens to fit the Alaska inset");
});

test("map: one pin per listed state, inside the map frame, with the count and an accessible name", () => {
  const html = renderHomeMap(LIVE);
  const pins = pinsOf(html);
  assert.deepEqual(pins.map((p) => p.code), LIVE.map((l) => l.code));
  for (const p of pins) {
    assert.ok(p.left > 0 && p.left < 100 && p.top > 0 && p.top < 100, p.code);
  }
  assert.match(html, /aria-label="Texas: 15 schools">15<\/a>/);
  assert.match(html, /aria-label="Iowa: 1 school">1<\/a>/);
  assert.match(html, /<svg [^>]*aria-hidden="true"/);
});

test("map: pins are spread so none overlap on phones (24px) or desktop (32px)", () => {
  const sets = { live: LIVE, northeast: ["NY", "NJ", "PA", "CT", "MA", "RI", "NH", "VT", "ME", "MD", "DE", "DC", "VA"].map((c) => link(c)) };
  for (const [name, links] of Object.entries(sets)) {
    const html = renderHomeMap(links); const pins = pinsOf(html); const r = ar(html);
    for (const [w, gap, ox, oy] of [[240, 25.9, "nx", "ny"], [531, 34.9, "dx", "dy"]]) {
      const at = pins.map((p) => [(p.left / 100) * w + p[ox], (p.top / 100) * (w / r) + p[oy]]);
      for (let a = 0; a < at.length; a++) for (let b = a + 1; b < at.length; b++) {
        const d = Math.hypot(at[a][0] - at[b][0], at[a][1] - at[b][1]);
        assert.ok(d >= gap, `${name} @${w}px: ${pins[a].code}/${pins[b].code} ${d.toFixed(1)}px apart`);
      }
    }
  }
  // Pins that already have room are not moved.
  assert.deepEqual(spreadPins([[10, 10], [90, 90]], 240, 150, 26), [[0, 0], [0, 0]]);
});

test("homepage: the map slot is filled by the server; the template's fallback is the bare outline", () => {
  const slot = HOME.match(/<!--ssr:mapStage-->([\s\S]*?)<!--\/ssr:mapStage-->/);
  assert.ok(slot, "mapStage slot");
  assert.equal(slot[1], renderHomeMap([]), "template fallback is in sync with us-map-data.mjs");
  assert.doesNotMatch(HOME, /C100,110 190,80/, "the hand-drawn blob is gone");
  const schools = [{ id: 1, slug: "a", name: "A", city: "Austin", state: "TX" }, { id: 2, slug: "b", name: "B", city: "Miami", state: "FL" }];
  const html = renderHome(HOME, { schools, ratings: [] });
  assert.deepEqual(pinsOf(html).map((p) => p.code).sort(), ["FL", "TX"]);
});

test("homepage: the checklist band has half the section padding on desktop", () => {
  assert.match(HOME, /@media \(min-width: 1101px\) \{ \.section\.section--checklist \{ padding: 56px 0; \} \}/);
  assert.match(HOME, /\.section \{ padding: 112px 0; \}/);
});
