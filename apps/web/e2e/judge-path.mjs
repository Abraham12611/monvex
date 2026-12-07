// Judge path on the deployed app, in a real headless browser:
// demo wallet -> test funds -> market -> buy YES -> deposit and borrow -> position visible.
// Run (build box): cd apps/web/e2e && npm i playwright && npx playwright install chromium --with-deps && node judge-path.mjs
import { chromium } from "playwright";

const URL = process.env.APP_URL || "https://monvex-two.vercel.app";
const shots = process.env.SHOTS || "/tmp/monvex-shots";
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const snap = (n) => page.screenshot({ path: `${shots}/${n}.png`, fullPage: true });
const toasts = async () => (await page.locator(".toast").allInnerTexts()).join(" || ");
async function waitToast(re, ms = 90_000) {
  const t0 = Date.now();
  for (;;) {
    const t = await toasts();
    if (re.test(t)) return t;
    if (/: (?!done)/.test(t) && /err|refused|failed|Connect|not/i.test(t) && !/â€¦/.test(t)) return t;
    if (Date.now() - t0 > ms) return `TIMEOUT: ${t}`;
    await page.waitForTimeout(1500);
  }
}

const { mkdirSync } = await import("node:fs");
mkdirSync(shots, { recursive: true });
const t0 = Date.now();
await page.goto(URL, { waitUntil: "networkidle" });
await snap("01-landing");
await page.getByRole("button", { name: "Use demo wallet" }).click();
log("demo wallet created");
await page.getByRole("button", { name: "Get test funds" }).click();
for (let i = 0; i < 40; i++) {
  const chip = await page.locator(".chip").innerText();
  if (!/0\.00 USDC/.test(chip) && !/0\.000 SOL/.test(chip)) break;
  await page.waitForTimeout(2000);
}
log("chip:", (await page.locator(".chip").innerText()).replace(/\s+/g, " "));

await page.goto(`${URL}/markets`, { waitUntil: "networkidle" });
await page.waitForSelector("tr.click", { timeout: 60_000 });
await snap("02-markets");
await page.locator("tr.click", { hasText: "BTC" }).first().click();
await page.waitForSelector("text=Borrow against this prediction", { timeout: 60_000 });
await page.waitForTimeout(4000);
await snap("03-market");

await page.locator('input[aria-label="USDC to spend"]').fill("40");
await page.getByRole("button", { name: /^Buy YES$/ }).click();
log("buy:", await waitToast(/Buy YES on pm-AMM: done/));
await page.waitForTimeout(6000);

const borrowBtn = page.locator("button.btn.wide", { hasText: /Borrow|Deposit/ });
await page.locator('input[aria-label="Borrow amount"]').fill("50");
await page.waitForTimeout(1500);
log("borrow button:", await borrowBtn.innerText());
await borrowBtn.click();
log("borrow:", await waitToast(/(Deposit and borrow|Borrow) .*: done/, 120_000));
await page.waitForTimeout(8000);
await snap("04-after-borrow");

await page.goto(`${URL}/positions`, { waitUntil: "networkidle" });
await page.waitForTimeout(8000);
await snap("05-positions");
const posText = await page.locator(".card").first().innerText().catch(() => "");
log("position card:", posText.replace(/\s+/g, " ").slice(0, 300));
log("elapsed s:", Math.round((Date.now() - t0) / 1000));
log("page errors:", errors.slice(0, 5));
await browser.close();
