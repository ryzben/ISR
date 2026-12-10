// Builds /islamic-school-visit-checklist.pdf from the checklist in
// blog-post.html (#checklist-print), so the guide and the PDF never disagree.
//   node scripts/build-checklist-pdf.mjs
// Needs Microsoft Edge or Chrome (headless print to PDF). Re-run after
// changing the checklist in blog-post.html, and commit the PDF.
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "islamic-school-visit-checklist.pdf");
const BROWSERS = [
  process.env.BROWSER,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);

const page = readFileSync(path.join(ROOT, "blog-post.html"), "utf8");
const match = page.match(/<div id="checklist-print"[^>]*>([\s\S]*?)\n    <\/div>/);
if (!match) throw new Error('blog-post.html has no <div id="checklist-print"> block');
const body = match[1];
const items = (body.match(/<li>☐/g) || []).length;

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>Islamic school visit checklist | Islamic School Review</title>
<style>
  @page { size: Letter; margin: 0.6in 0.7in; }
  body { font-family: Georgia, "Times New Roman", serif; color: #1C1917; font-size: 11pt; line-height: 1.35; }
  h1 { font-size: 20pt; margin: 0 0 2pt; color: #0F5132; }
  .checklist-print__sub { color: #555; font-size: 9.5pt; margin: 0 0 12pt; }
  h2 { font-size: 12.5pt; margin: 12pt 0 4pt; color: #0F5132; border-bottom: 1px solid #ddd; padding-bottom: 2pt; break-after: avoid; }
  ul { list-style: none; padding: 0; margin: 0; }
  li { padding: 3pt 0; break-inside: avoid; }
  .notes { margin-top: 16pt; }
  .notes div { border-bottom: 1px solid #bbb; height: 18pt; }
  footer { margin-top: 14pt; font-size: 8.5pt; color: #666; }
</style></head><body>
${body}
<div class="notes"><h2>Notes</h2><div></div><div></div><div></div><div></div></div>
<footer>${items} items · From "How to choose an Islamic school" at www.islamicschoolreview.com/blog-post · Islamic School Review is operated by RFALA LLC.</footer>
</body></html>`;

const browser = BROWSERS.find((b) => existsSync(b));
if (!browser) throw new Error("No Edge or Chrome found; set BROWSER to its path.");
// Printed through the DevTools protocol (the --print-to-pdf switch is
// unreliable on Windows). Node 22+ has WebSocket built in.
const dir = mkdtempSync(path.join(os.tmpdir(), "isr-checklist-"));
const PORT = 9400 + Math.floor(Math.random() * 400);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const child = spawn(browser, ["--headless=new", "--disable-gpu", "--no-first-run",
  `--remote-debugging-port=${PORT}`, `--user-data-dir=${path.join(dir, "profile")}`, "about:blank"], { stdio: "ignore" });
try {
  const src = path.join(dir, "checklist.html");
  writeFileSync(src, html, "utf8");
  let wsUrl;
  for (let i = 0; i < 100 && !wsUrl; i++) {
    try { wsUrl = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page")?.webSocketDebuggerUrl; } catch {}
    if (!wsUrl) await sleep(200);
  }
  if (!wsUrl) throw new Error("Could not connect to the browser.");
  const ws = new WebSocket(wsUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } else events.push(m.method);
  });
  const send = (method, params = {}) => new Promise((r) => { const n = ++id; pending.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  await send("Page.enable");
  await send("Page.navigate", { url: pathToFileURL(src).href });
  for (let i = 0; i < 50 && !events.includes("Page.loadEventFired"); i++) await sleep(100);
  const res = await send("Page.printToPDF", {
    paperWidth: 8.5, paperHeight: 11, printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false,
  });
  if (!res.result?.data) throw new Error(`printToPDF failed: ${JSON.stringify(res.error || res)}`);
  writeFileSync(OUT, Buffer.from(res.result.data, "base64"));
  ws.close();
} finally {
  child.kill();
  await sleep(300);
  try { rmSync(dir, { recursive: true, force: true }); } catch {}
}
if (!existsSync(OUT)) throw new Error("The browser did not write the PDF.");
console.log(`Wrote ${path.relative(ROOT, OUT)} (${items} items).`);
