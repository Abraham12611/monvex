// Build Averon's matched-markets catalog.
// Joins Jupiter Predict (Polymarket) and Pascal markets exactly by Polymarket conditionId,
// keeps markets with liquidity on both, and attaches each market's Polymarket fee schedule.
// Usage: node averon/scripts/build-catalog.mjs [maxMarkets=240]
// Output: averon/web/src/data/catalog.json
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "web/src/data/catalog.json");
const MAX = Number(process.argv[2] ?? 240);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { accept: "application/json" } });
      if (r.status === 429) { await sleep(5000); continue; }
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r.json();
    } catch (e) { if (i === tries - 1) throw e; await sleep(3000); }
  }
}
const log = (...a) => console.error(new Date().toISOString().slice(11, 19), ...a);

// 1. Pascal markets keyed by Polymarket condition id
const pas = (await getJson("https://data.pascal.trade/api/v1/markets")).data;
const pasByCond = new Map();
for (const m of pas) {
  const c = m.display_attributes?.reference?.condition_id;
  if (c && m.display_attributes.reference.kind === "polygon") pasByCond.set(c.toLowerCase(), m);
}
log("pascal markets", pas.length, "with polymarket ref", pasByCond.size);

// 2. Jupiter events (keyless: 0.5 req/s)
const joined = [];
let total = 0;
for (let start = 0, page = 0; page < 90; start += 50, page++) {
  const d = (await getJson(`https://api.jup.ag/prediction/v1/events?includeMarkets=true&start=${start}&end=${start + 50}`)).data ?? [];
  for (const e of d) {
    for (const m of e.markets ?? []) {
      total++;
      if (m.status !== "open" || !m.conditionId) continue;
      const p = pasByCond.get(m.conditionId.toLowerCase());
      if (p) joined.push({ e, m, p });
    }
  }
  if (d.length < 50) break;
  await sleep(2100);
}
log("jupiter markets", total, "joined open", joined.length);

// 3. Pascal books (50 per call) to keep only markets with depth on both sides of the comparison
const books = {};
for (let i = 0; i < joined.length; i += 50) {
  const syms = joined.slice(i, i + 50).map((j) => j.p.symbol);
  Object.assign(books, (await getJson(`https://data.pascal.trade/api/v1/books?symbols=${syms.map(encodeURIComponent).join(",")}`)).data.books);
}
const depthUsd = (lv) => lv.reduce((s, [px, q]) => s + Number(px) * Number(q), 0);
let rows = joined
  .map(({ e, m, p }) => ({ e, m, p, b: books[p.symbol] ?? { asks: [], bids: [] } }))
  .filter(({ m, b }) => {
    const y = (m.pricing?.buyYesPriceUsd ?? 0) / 1e6;
    return y >= 0.03 && y <= 0.97 && depthUsd(b.asks) >= 25 && depthUsd(b.bids) >= 25;
  })
  .sort((a, b) => (b.m.pricing?.volume ?? 0) - (a.m.pricing?.volume ?? 0))
  .slice(0, MAX);
log("liquid on both", rows.length);

// 4. Polymarket fee schedules + slugs from Gamma (by condition id, 40 per call)
const gamma = new Map();
for (let i = 0; i < rows.length; i += 40) {
  const ids = rows.slice(i, i + 40).map((r) => r.m.conditionId);
  const g = await getJson(`https://gamma-api.polymarket.com/markets?${ids.map((c) => `condition_ids=${c}`).join("&")}&limit=100`);
  for (const x of g) gamma.set(String(x.conditionId).toLowerCase(), x);
  await sleep(300);
}

// 5. Optional pm-AMM mirrors (devnet), keyed by condition id
const mirrorsPath = join(ROOT, "catalog/mirrors.json");
const mirrors = existsSync(mirrorsPath) ? JSON.parse(readFileSync(mirrorsPath, "utf8")) : [];
const mirrorByCond = new Map(mirrors.map((x) => [x.conditionId.toLowerCase(), x]));

const markets = rows.map(({ e, m, p }) => {
  const g = gamma.get(m.conditionId.toLowerCase());
  const fs = g?.feeSchedule;
  const mirror = mirrorByCond.get(m.conditionId.toLowerCase());
  return {
    id: m.conditionId.slice(2, 14).toLowerCase(),
    conditionId: m.conditionId,
    category: e.category ?? "other",
    event: e.metadata?.title ?? "",
    market: m.title ?? "",
    image: e.metadata?.imageUrl ?? m.imageUrl ?? null,
    closeTime: m.closeTime ?? null,
    rules: String(m.rulesPrimary ?? "").slice(0, 1600),
    jupiter: { eventId: e.eventId, marketId: m.marketId, url: `https://jup.ag/prediction/${e.eventId}` },
    pascal: {
      symbol: p.symbol,
      takerFeeRate: Number(p.taker_fee_rate),
      rulesUrl: p.rules_url,
      url: `https://app.pascal.trade/trade/${p.symbol.split(".")[0]}?marketSymbol=${encodeURIComponent(p.symbol)}`,
    },
    polymarket: {
      slug: g?.slug ?? null,
      url: g?.events?.[0]?.slug ? `https://polymarket.com/event/${g.events[0].slug}` : g?.slug ? `https://polymarket.com/market/${g.slug}` : null,
      feesEnabled: !!g?.feesEnabled,
      feeRate: fs?.rate ?? 0,
      feeExponent: fs?.exponent ?? 1,
      feeType: g?.feeType ?? null,
    },
    mirror: mirror ?? null,
    snapshot: {
      at: new Date().toISOString(),
      jupBuyYes: (m.pricing?.buyYesPriceUsd ?? 0) / 1e6,
      jupBuyNo: (m.pricing?.buyNoPriceUsd ?? 0) / 1e6,
      pasBestAsk: Number(books[p.symbol]?.asks?.[0]?.[0] ?? NaN) || null,
      pasBestBid: Number(books[p.symbol]?.bids?.[0]?.[0] ?? NaN) || null,
      volume: m.pricing?.volume ?? 0,
    },
  };
});

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ builtAt: new Date().toISOString(), scanned: { jupiterMarkets: total, pascalMarkets: pas.length, joinedOpen: joined.length }, markets }, null, 1));
log("wrote", OUT, markets.length, "markets");
