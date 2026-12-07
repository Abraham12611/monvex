// Export the pitch deck (apps/web/public/pitch/index.html) to PNG slides and a PDF.
// Usage: DECK_URL=https://monvex-two.vercel.app/pitch/index.html OUT=/tmp/deck node e2e/export-deck.mjs
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const url = (process.env.DECK_URL || "https://monvex-two.vercel.app/pitch/index.html") + "?export";
const out = process.env.OUT || "/tmp/deck";
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto(url + "#1", { waitUntil: "networkidle" });
await p.evaluate(() => document.fonts.ready);
const n = await p.locator(".slide").count();
for (let k = 1; k <= n; k++) {
  await p.evaluate((i) => { location.hash = "#" + i; }, k);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/slide-${String(k).padStart(2, "0")}.png` });
}
await p.emulateMedia({ media: "print" });
await p.pdf({ path: `${out}/monvex-pitch.pdf`, width: "1920px", height: "1080px", printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
await b.close();
console.log(`exported ${n} slides to ${out}`);