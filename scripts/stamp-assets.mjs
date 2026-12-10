#!/usr/bin/env node
// Sets every "?v=" cache-busting stamp on /assets/ references to a hash of the
// file's content.
//
// Why: vercel.json serves /assets/* as "immutable, max-age=1 year", so a
// browser never re-checks a URL it has cached. If a file changes but its ?v=
// does not, returning visitors keep running the old file (this is what left
// homepage counters on "—" and featured cards on "Loading…").
//
// Usage:
//   node scripts/stamp-assets.mjs           rewrite stale stamps
//   node scripts/stamp-assets.mjs --check   exit 1 if any stamp is stale (used by tests)
//
// A stamp is the first 10 hex characters of SHA-256 over the file with line
// endings normalised to LF, so Windows and Linux checkouts agree. JS files
// that import other assets are stamped after their imports, and the loop
// repeats until nothing changes, so a change to schools-data.js also moves
// the stamp of homepage-data.js, which imports it.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = process.argv.includes("--check");

// Files that may contain ?v= references: top-level pages, page templates, assets JS/CSS, server templates.
function sourceFiles() {
  const top = readdirSync(ROOT).filter((f) => f.endsWith(".html")).map((f) => path.join(ROOT, f));
  // Page templates rendered by api/ functions (served at "/", "/directory", "/schools/…").
  const templates = existsSync(path.join(ROOT, "templates"))
    ? readdirSync(path.join(ROOT, "templates")).filter((f) => f.endsWith(".html")).map((f) => path.join(ROOT, "templates", f))
    : [];
  const assets = readdirSync(path.join(ROOT, "assets"))
    .filter((f) => /\.(js|css)$/.test(f))
    .map((f) => path.join(ROOT, "assets", f));
  const lib = readdirSync(path.join(ROOT, "api", "_lib"))
    .filter((f) => f.endsWith(".mjs"))
    .map((f) => path.join(ROOT, "api", "_lib", f));
  return [...top, ...templates, ...assets, ...lib];
}

// "assets/x.js?v=…", "/assets/x.js?v=…", "./assets/x.js?v=…", and inside assets/ "./x.js?v=…".
const REF = /(["'(])((?:\.?\/)?(?:assets\/)?[A-Za-z0-9_\-\/.]+\.(?:js|css|mjs))\?v=([A-Za-z0-9_.-]+)/g;

function resolveRef(fromFile, ref) {
  if (ref.startsWith("/")) return path.join(ROOT, ref);
  const fromDir = path.dirname(fromFile);
  // Pages at the root and server templates (which build root-absolute URLs) resolve against the root.
  const base = fromDir === path.join(ROOT, "assets") ? fromDir : ROOT;
  return path.join(base, ref);
}


const files = sourceFiles();
const contents = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));
const stale = [];
const missing = new Set();

for (let pass = 0; pass < 10; pass++) {
  let changed = false;
  for (const file of files) {
    const before = contents.get(file);
    const after = before.replace(REF, (whole, quote, ref, stamp) => {
      const target = resolveRef(file, ref);
      if (!target.startsWith(path.join(ROOT, "assets") + path.sep)) return whole; // only /assets/ is immutable-cached
      if (!existsSync(target)) { missing.add(`${path.relative(ROOT, file)} → ${ref}`); return whole; }
      // Hash the in-memory (already re-stamped) content when the target is itself a source file.
      const text = contents.has(target) ? contents.get(target) : readFileSync(target, "utf8");
      const next = createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex").slice(0, 10);
      if (next !== stamp) stale.push(`${path.relative(ROOT, file)}: ${ref}?v=${stamp} → ${next}`);
      return `${quote}${ref}?v=${next}`;
    });
    if (after !== before) { contents.set(file, after); changed = true; }
  }
  if (!changed) break;
}

if (missing.size) {
  console.error("References to missing asset files:\n  " + [...missing].join("\n  "));
  process.exit(1);
}

if (CHECK) {
  if (stale.length) {
    console.error(`${stale.length} stale asset stamp(s). Run: node scripts/stamp-assets.mjs\n  ` + [...new Set(stale)].join("\n  "));
    process.exit(1);
  }
  console.log("All asset stamps match file contents.");
} else {
  let written = 0;
  for (const file of files) {
    const original = readFileSync(file, "utf8");
    if (contents.get(file) !== original) { writeFileSync(file, contents.get(file)); written++; }
  }
  console.log(written ? `Updated stamps in ${written} file(s).` : "All asset stamps already current.");
}

