import raw from "@/data/catalog.json";

export type Mirror = { conditionId: string; market: string; yesMint: string; noMint: string; authority: string; createdTs: number; seedUsdc: number; initialPriceBps: number; createSig?: string };
export type CatalogMarket = {
  id: string;
  conditionId: string;
  category: string;
  event: string;
  market: string;
  image: string | null;
  closeTime: number | null;
  rules: string;
  jupiter: { eventId: string; marketId: string; url: string };
  pascal: { symbol: string; takerFeeRate: number; rulesUrl: string; url: string };
  polymarket: { slug: string | null; url: string | null; feesEnabled: boolean; feeRate: number; feeExponent: number; feeType: string | null };
  mirror: Mirror | null;
  snapshot: { at: string; jupBuyYes: number; jupBuyNo: number; pasBestAsk: number | null; pasBestBid: number | null; volume: number };
};
type Catalog = { builtAt: string; scanned: { jupiterMarkets: number; pascalMarkets: number; joinedOpen: number }; markets: CatalogMarket[] };

export const CATALOG = raw as unknown as Catalog;
export const MARKETS = CATALOG.markets;
export const byId = (id: string) => MARKETS.find((m) => m.id === id) ?? null;
/** "Event · Outcome" or just the event when the outcome is a bare Yes. */
export const title = (m: CatalogMarket) => (m.market && !/^yes$/i.test(m.market) && m.market !== m.event ? `${m.event} · ${m.market}` : m.event);
export const CATEGORIES = Array.from(new Set(MARKETS.map((m) => m.category))).sort();