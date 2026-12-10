#!/usr/bin/env node
// Checks that a deployment does not serve internal files (.vercelignore) and
// still serves the public pages.
//
// Usage: node scripts/check-public-files.mjs https://<preview-or-production-host>
// Exit code 1 if anything is wrong.

const base = (process.argv[2] || "").replace(/\/$/, "");
if (!/^https?:\/\//.test(base)) {
  console.error("Usage: node scripts/check-public-files.mjs https://<deployment-host>");
  process.exit(2);
}

// Must NOT be served (anything other than 200 passes: 404, 401, redirect to a 404).
const PRIVATE = [
  "/supabase-schema.sql",
  "/supabase-admin-policies.sql",
  "/supabase-migration-07-listing-sources.sql",
  "/user-auth-setup.sql",
  "/Islamic_School_Review_Website_Spec.docx",
  "/prototype/index.html",
  "/prototype/index",
  "/prototype/data/schools.json",
  "/islamicschoolreview-deploy/index.html",
  "/islamicschoolreview-deploy/index",
  "/islamicschoolreview-deploy.zip",
  "/zivygJL4",
  "/CLAUDE.md",
  "/README.md",
  "/scripts/stamp-assets.mjs",
  "/tests/business-rules.test.mjs",
  "/migrate_canonical.py",
  "/verify_prototype.py",
];

// Must still be served with 200.
const PUBLIC = [
  "/", "/directory", "/jobs", "/blog", "/blog-post", "/about", "/contact", "/claim", "/add-school",
  "/schools/al-furqan-academy", "/cities/FL/jacksonville", "/states/FL", "/sitemap.xml", "/robots.txt",
  "/data/schools.json", "/assets/styles.css", "/assets/schools-data.js", "/assets/feature-flags.js",
];

async function status(path) {
  // Follow redirects so "/x.html → /x" is judged by where it lands.
  const res = await fetch(base + path, { redirect: "follow" });
  return res.status;
}

let failed = 0;
for (const path of PRIVATE) {
  const code = await status(path);
  const ok = code !== 200;
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} private ${path} -> ${code}`);
}
for (const path of PUBLIC) {
  const code = await status(path);
  const ok = code === 200;
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} public  ${path} -> ${code}`);
}
console.log(failed ? `\n${failed} problem(s).` : "\nAll good.");
process.exit(failed ? 1 : 0);
