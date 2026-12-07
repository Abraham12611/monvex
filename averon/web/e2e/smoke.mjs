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
// In-app trade on a pm-AMM mirror (devnet): demo wallet → test funds → buy $10 YES.
await p.goto(`${URL}/compare`, { waitUntil: "networkidle" });
await p.getByRole("button", { name: "Use demo wallet" }).click();
await p.getByRole("button", { name: "Get test funds" }).click();
await p.waitForTimeout(9000);
log("chip:", (await p.locator(".chip").innerText()).replace(/\s+/g, " "));
await p.getByRole("button", { name: /pm-AMM mirrors/ }).click();
await p.locator("a.mrow").first().click();
await p.waitForSelector("text=Trade (devnet)", { timeout: 45_000 });
await p.locator('input[aria-label="Amount in USD"]').fill("10");
await p.waitForTimeout(3000);
const mrow = (await p.locator("table.vt tbody tr").last().innerText()).replace(/\s+/g, " ");
log("mirror row:", mrow);
await p.getByRole("button", { name: "Trade (devnet)" }).click();
await p.waitForSelector(".toast.ok, .toast.err", { timeout: 60_000 });
log("toast:", (await p.locator(".toast").allInnerTexts()).join(" || ").replace(/\s+/g, " "));
await p.screenshot({ path: `${shots}/04-mirror-trade.png`, fullPage: true });
await p.goto(`${URL}/portfolio`, { waitUntil: "networkidle" });
await p.waitForTimeout(5000);
log("portfolio:", (await p.locator("table").innerText().catch(() => "(no table)")).replace(/\s+/g, " "));
await p.screenshot({ path: `${shots}/05-portfolio.png` });
log("page errors:", errors);
await b.close();
