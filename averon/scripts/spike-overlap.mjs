// Spike S5: how many Polymarket markets are tradeable on both Jupiter Predict and Pascal right now,
// joined exactly by Polymarket conditionId, and how many have liquidity on both.
// Usage: node averon/scripts/spike-overlap.mjs > averon/evidence/s5-overlap.json
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = async (url) => { const r = await fetch(url, { headers: { accept: "application/json" } }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.json(); };

const pas = (await getJson("https://data.pascal.trade/api/v1/markets")).data;
const byCond = new Map();
for (const m of pas) { const c = m.display_attributes?.reference?.condition_id; if (c) byCond.set(c.toLowerCase(), m); }

const jup = [];
let pages = 0;
for (let start = 0; ; start += 50) {
  let d;
  for (let tries = 0; tries < 4; tries++) {
    try { d = (await getJson(`https://api.jup.ag/prediction/v1/events?includeMarkets=true&start=${start}&end=${start + 50}`)).data ?? []; break; }
    catch (e) { await sleep(4000); }
  }
  d = d ?? [];
  pages++;
  for (const e of d) for (const m of e.markets ?? []) jup.push({ ...m, eventTitle: e.metadata?.title, eventId: e.eventId, category: e.category });
  if (d.length < 50 || pages > 80) break;
  await sleep(2100);
}

const joined = jup.filter((m) => m.conditionId && m.status === "open" && byCond.has(m.conditionId.toLowerCase()))
  .map((m) => ({ jup: m, pas: byCond.get(m.conditionId.toLowerCase()) }));

// Pascal books for joined markets
const books = {};
for (let i = 0; i < joined.length; i += 50) {
  const syms = joined.slice(i, i + 50).map((j) => j.pas.symbol);
  const b = (await getJson(`https://data.pascal.trade/api/v1/books?symbols=${syms.map(encodeURIComponent).join(",")}`)).data.books;
  Object.assign(books, b);
}
const rows = joined.map(({ jup, pas }) => {
  const bk = books[pas.symbol] ?? { asks: [], bids: [] };
  const pasDepthUsd = bk.asks.reduce((s, [p, q]) => s + Number(p) * Number(q), 0);
  return {
    category: jup.category, event: jup.eventTitle, market: jup.title, conditionId: jup.conditionId,
    jupiterMarketId: jup.marketId, pascalSymbol: pas.symbol,
    jupBuyYes: (jup.pricing?.buyYesPriceUsd ?? 0) / 1e6, jupBuyNo: (jup.pricing?.buyNoPriceUsd ?? 0) / 1e6,
    pasBestAsk: Number(bk.asks[0]?.[0] ?? NaN), pasBestBid: Number(bk.bids[0]?.[0] ?? NaN),
    pasAskDepthUsd: Math.round(pasDepthUsd), jupVolume: jup.pricing?.volume ?? 0,
  };
});
const liquid = rows.filter((r) => r.pasAskDepthUsd >= 20 && r.jupBuyYes > 0.03 && r.jupBuyYes < 0.97);
const cats = {}; for (const r of liquid) cats[r.category] = (cats[r.category] ?? 0) + 1;
console.log(JSON.stringify({
  checkedAt: new Date().toISOString(), jupiterPages: pages, jupiterMarkets: jup.length, pascalMarkets: pas.length,
  joinedOpen: rows.length, liquidBoth: liquid.length, liquidByCategory: cats,
  top: liquid.sort((a, b) => b.jupVolume - a.jupVolume).slice(0, 25),
}, null, 2));
