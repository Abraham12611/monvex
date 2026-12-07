// Averon smoke test: landing live quote, compare list, market page quotes for several sizes.
// Usage (needs playwright): APP_URL=https://averon-eight.vercel.app SHOTS=/tmp/averon node e2e/smoke.mjs
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const URL = process.env.APP_URL || "https://averon-eight.vercel.app";
const shots = process.env.SHOTS || "/tmp/averon";
mkdirSync(shots, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
p.on("pageerror", (e) => errors.push(String(e)));

await p.goto(URL, { waitUntil: "networkidle" });
await p.waitForTimeout(6000);
log("landing live rows:", (await p.locator(".live-row").allInnerTexts()).map((t) => t.replace(/\s+/g, " ")).join(" | "));
await p.screenshot({ path: `${shots}/01-landing.png`, fullPage: true });

await p.goto(`${URL}/compare`, { waitUntil: "networkidle" });
await p.waitForTimeout(3000);
log("compare rows:", await p.locator("a.mrow").count());
await p.screenshot({ path: `${shots}/02-compare.png` });

const href = process.env.MARKET || (await p.locator("a.mrow").first().getAttribute("href"));
await p.goto(`${URL}${href}`, { waitUntil: "networkidle" });
await p.waitForSelector("[data-testid=verdict]", { timeout: 45_000 }).catch(() => log("no verdict yet"));
for (const amt of ["10", "250", "1000"]) {
  await p.locator('input[aria-label="Amount in USD"]').fill(amt);
  await p.waitForTimeout(800);
  const v = await p.locator("[data-testid=verdict]").innerText().catch(() => "(no verdict)");
  const rows = (await p.locator("table.vt tbody tr").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").slice(0, 140));
  log(`$${amt}:`, v.replace(/\s+/g, " "));
  rows.forEach((r) => log("   ", r));
}
await p.locator('input[aria-label="Amount in USD"]').fill("100");
await p.waitForTimeout(800);
await p.screenshot({ path: `${shots}/03-market.png`, fullPage: true });
log("page errors:", errors);
await b.close();
