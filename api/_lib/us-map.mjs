// Homepage state map: a simplified US outline (real state shapes, from
// us-map-data.mjs) with one pin per state that has listed schools.
// Alaska and Hawaii are drawn only when a school is listed there.
import { ARCS, STATES } from "./us-map-data.mjs";

const INSETS = new Set(["AK", "HI"]);
// Pin spacing: minimum center distance (px) at the smallest stage each layout
// uses. Phones: 24px pins on a ~240px-wide map (320px screen). Desktop and
// tablet: 32px pins on the 531px-wide map.
const SPACING = { phone: { width: 240, gap: 26 }, desktop: { width: 531, gap: 35 } };

const pts = (i) => (i >= 0 ? ARCS[i] : ARCS[~i].slice().reverse());
const key = ([x, y]) => x + "," + y;
const n = (v) => Math.round(v * 10) / 10;
const line = (p) => "M" + p.map(([x, y]) => n(x) + "," + n(y)).join("L");

// The states drawn: the lower 48 (and DC), plus AK/HI when listed.
export function mapStates(listed) {
  return Object.keys(STATES).filter((c) => !INSETS.has(c) || listed.has(c));
}

function geometry(codes) {
  const uses = new Map(); // arc -> times used, and its direction when used once
  for (const c of codes) for (const poly of STATES[c].polys) for (const ring of poly) for (const i of ring) {
    const k = i >= 0 ? i : ~i; const u = uses.get(k);
    uses.set(k, u ? { n: u.n + 1, i } : { n: 1, i });
  }
  // Outline: arcs used once, chained end to start into closed rings.
  const edges = [...uses.values()].filter((u) => u.n === 1).map((u) => pts(u.i));
  const byStart = new Map();
  edges.forEach((e, j) => { const k = key(e[0]); (byStart.get(k) || byStart.set(k, []).get(k)).push(j); });
  const done = new Uint8Array(edges.length); const rings = [];
  for (let s = 0; s < edges.length; s++) {
    if (done[s]) continue;
    let ring = [], j = s;
    while (j !== undefined && !done[j]) {
      done[j] = 1; ring = ring.concat(ring.length ? edges[j].slice(1) : edges[j]);
      j = (byStart.get(key(edges[j][edges[j].length - 1])) || []).find((x) => !done[x]);
    }
    rings.push(ring);
  }
  const outline = rings.map((r) => line(r) + "Z").join("");
  const borders = [...uses].filter(([, u]) => u.n > 1).map(([k]) => line(ARCS[k])).join("");
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const pad = 6;
  return { outline, borders, box: [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad] };
}

const cache = new Map();
function cachedGeometry(codes) {
  const k = codes.join(" ");
  if (!cache.has(k)) cache.set(k, geometry(codes));
  return cache.get(k);
}

function statePath(code) {
  return STATES[code].polys.map((poly) => poly.map((ring) => line(ring.flatMap((i, j) => (j ? pts(i).slice(1) : pts(i)))) + "Z").join("")).join("");
}

// Push pins apart until no two centers are closer than `gap` px on a stage
// `width` px wide. Returns per-pin offsets in px.
export function spreadPins(points, width, height, gap) {
  const p = points.map(([x, y]) => [(x / 100) * width, (y / 100) * height]);
  const start = p.map((q) => q.slice());
  for (let it = 0; it < 300; it++) {
    let moved = false;
    for (let a = 0; a < p.length; a++) for (let b = a + 1; b < p.length; b++) {
      let dx = p[b][0] - p[a][0], dy = p[b][1] - p[a][1], d = Math.hypot(dx, dy);
      if (d >= gap - 0.01) continue;
      if (d < 1e-6) { dx = 0; dy = 1; d = 1; }
      const push = (gap - d) / 2 + 0.05;
      p[a][0] -= (dx / d) * push; p[a][1] -= (dy / d) * push;
      p[b][0] += (dx / d) * push; p[b][1] += (dy / d) * push;
      moved = true;
    }
    if (!moved) break;
  }
  return p.map((q, i) => [Math.round((q[0] - start[i][0]) * 2) / 2, Math.round((q[1] - start[i][1]) * 2) / 2]);
}

// links: [{ code, name, count, href }] (one per state with listings).
export function renderHomeMap(links, esc = (s) => String(s)) {
  const listed = new Set(links.map((l) => l.code).filter((c) => STATES[c]));
  const codes = mapStates(listed);
  const g = cachedGeometry(codes);
  const [bx, by, bw, bh] = g.box;
  const ar = Math.round((bw / bh) * 1000) / 1000;

  const shown = links.filter((l) => STATES[l.code]);
  const at = shown.map((l) => { const [x, y] = STATES[l.code].pin; return [((x - bx) / bw) * 100, ((y - by) / bh) * 100]; });
  const off = {};
  // +1px so rounding the nudges to 0.5px never brings two pins under the gap.
  for (const [name, s] of Object.entries(SPACING)) off[name] = spreadPins(at, s.width, s.width / ar, s.gap + 1);

  const tint = shown.map((l) => statePath(l.code)).join("");
  const svg = `<svg viewBox="${n(bx)} ${n(by)} ${n(bw)} ${n(bh)}" aria-hidden="true" focusable="false">`
    + `<path class="map-land" d="${g.outline}"/>`
    + (tint ? `<path class="map-listed" d="${tint}"/>` : "")
    + `<path class="map-borders" d="${g.borders}"/></svg>`;

  const pins = shown.map((l, i) => {
    const vars = [["--nx", off.phone[i][0]], ["--ny", off.phone[i][1]], ["--dx", off.desktop[i][0]], ["--dy", off.desktop[i][1]]]
      .filter(([, v]) => v).map(([k, v]) => `${k}:${v}px;`).join("");
    const label = `${esc(l.name)}: ${l.count} school${l.count === 1 ? "" : "s"}`;
    return `<a class="map-pin" href="${l.href}" style="left:${at[i][0].toFixed(2)}%;top:${at[i][1].toFixed(2)}%;${vars}" title="${label}" aria-label="${label}">${l.count}</a>`;
  }).join("");

  return `<div class="map-stage" style="--ar:${ar}">${svg}${pins}</div>`;
}
