// Page templates ship inside each function (vercel.json "includeFiles"), so they
// are read from disk: always this deployment's copy, with no HTTP request a
// preview's sign-in wall could intercept. Each is read once per instance.
import { readFile } from "node:fs/promises";
import path from "node:path";

const cache = new Map();
export function loadTemplate(name) {
  if (!cache.has(name)) {
    cache.set(name, readFile(path.join(process.cwd(), "templates", name), "utf8")
      .catch((err) => { cache.delete(name); throw err; }));
  }
  return cache.get(name);
}
