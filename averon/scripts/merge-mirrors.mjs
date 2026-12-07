// Attach averon/catalog/mirrors.json to the existing catalog without rescanning the venues.
// Usage: node averon/scripts/merge-mirrors.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const catPath = join(ROOT, "web/src/data/catalog.json");
const cat = JSON.parse(readFileSync(catPath, "utf8"));
const mirrors = JSON.parse(readFileSync(join(ROOT, "catalog/mirrors.json"), "utf8"));
const by = new Map(mirrors.map((m) => [m.conditionId.toLowerCase(), m]));
let n = 0;
for (const m of cat.markets) {
  const x = by.get(m.conditionId.toLowerCase());
  m.mirror = x ?? null;
  if (x) n++;
}
// Put mirrored markets first so they are easy to find.
cat.markets.sort((a, b) => (b.mirror ? 1 : 0) - (a.mirror ? 1 : 0));
writeFileSync(catPath, JSON.stringify(cat, null, 1));
console.log(`attached ${n} mirrors`);
