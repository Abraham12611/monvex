// Phase 0 spikes S2-S5: probe venue read APIs and count overlapping markets.
// Usage: node averon/scripts/spike-venues.mjs > averon/evidence/spikes.json
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url, opts = {}) => {
  const r = await fetch(url, { ...opts, headers: { accept: "application/json", ...(opts.headers || {}) } });
  const text = await r.text();
  try { return { status: r.status, json: JSON.parse(text) }; } catch { return { status: r.status, text: text.slice(0, 300) }; }
};
const out = {};

// Pascal: all markets and their references
const pas = await get("https://data.pascal.trade/api/v1/markets");
const pasMarkets = pas.json?.data ?? [];
const kinds = {};
for (const m of pasMarkets) { const k = m.display_attributes?.reference?.kind ?? "none"; kinds[k] = (kinds[k] ?? 0) + 1; }
out.pascal = { status: pas.status, count: pasMarkets.length, referenceKinds: kinds, sample: pasMarkets.slice(0, 2), keys: Object.keys(pasMarkets[0] ?? {}) };

// Jupiter: page through events (keyless 0.5 rps)
const jup = [];
for (let start = 0; start < 400; start += 50) {
  const r = await get(`https://api.jup.ag/prediction/v1/events?includeMarkets=true&start=${start}&end=${start + 50}`);
  const d = r.json?.data ?? [];
  jup.push(...d);
  if (d.length < 50) break;
  await sleep(2200);
}
const jupMarkets = jup.flatMap((e) => (e.markets ?? []).map((m) => ({ ...m, eventTitle: e.metadata?.title, eventId: e.eventId, category: e.category })));
out.jupiter = { events: jup.length, markets: jupMarkets.length, providers: [...new Set(jupMarkets.map((m) => m.provider))], sampleMarketKeys: Object.keys(jupMarkets[0] ?? {}) };

// Polymarket Gamma: map a Jupiter POLY-<id> to its conditionId
const firstPoly = jupMarkets.find((m) => m.marketId?.startsWith("POLY-"));
if (firstPoly) {
  const id = firstPoly.marketId.slice(5);
  const g = await get(`https://gamma-api.polymarket.com/markets/${id}`);
  out.gamma = { status: g.status, marketId: firstPoly.marketId, conditionId: g.json?.conditionId, question: g.json?.question, keys: Object.keys(g.json ?? {}).slice(0, 40) };
}

// Overlap Pascal <-> Polymarket by conditionId, via Gamma lookup of Pascal condition ids
const pasPoly = pasMarkets.filter((m) => m.display_attributes?.reference?.kind === "polygon").slice(0, 60);
const cond = [...new Set(pasPoly.map((m) => m.display_attributes.reference.condition_id))];
const gm = await get(`https://gamma-api.polymarket.com/markets?${cond.slice(0, 40).map((c) => `condition_ids=${c}`).join("&")}&limit=100`);
const gmList = Array.isArray(gm.json) ? gm.json : [];
const jupIds = new Set(jupMarkets.map((m) => m.marketId));
const overlap = gmList.map((g) => ({ conditionId: g.conditionId, polyId: g.id, question: g.question, onJupiterPage: jupIds.has(`POLY-${g.id}`) }));
out.overlapPascalPoly = { pascalPolygonRefs: pasPoly.length, gammaFound: gmList.length, onJupiterFirstPages: overlap.filter((o) => o.onJupiterPage).length, sample: overlap.slice(0, 8) };

// Jupiter direct market lookup for the Pascal-referenced Polymarket ids
let jupDirect = 0; const jupDirectSample = [];
for (const o of overlap.slice(0, 6)) {
  await sleep(2200);
  const r = await get(`https://api.jup.ag/prediction/v1/markets/POLY-${o.polyId}`);
  if (r.status === 200) { jupDirect++; jupDirectSample.push({ id: o.polyId, pricing: r.json?.pricing ?? r.json?.data?.pricing ?? null }); }
}
out.jupiterDirect = { tried: Math.min(6, overlap.length), found: jupDirect, sample: jupDirectSample };

// Jupiter orderbook shape
if (jupDirectSample[0]) { await sleep(2200); const ob = await get(`https://api.jup.ag/prediction/v1/orderbook/POLY-${jupDirectSample[0].id}`); out.jupiterOrderbook = { status: ob.status, body: JSON.stringify(ob.json ?? ob.text).slice(0, 800) }; }

// Pascal book shape
if (pasMarkets[0]) { const b = await get(`https://data.pascal.trade/api/v1/markets/${encodeURIComponent(pasMarkets[0].symbol)}/book`); out.pascalBook = { status: b.status, body: JSON.stringify(b.json ?? b.text).slice(0, 600) }; }

// DFlow hosts
for (const h of ["https://prediction-markets-api.dflow.net/api/v1/events?limit=2", "https://dev-prediction-markets-api.dflow.net/api/v1/events?limit=2"]) {
  try { const r = await get(h); out[`dflow:${h}`] = { status: r.status, body: JSON.stringify(r.json ?? r.text).slice(0, 400) }; } catch (e) { out[`dflow:${h}`] = { error: String(e.cause?.code ?? e.message) }; }
}

console.log(JSON.stringify(out, null, 2));
