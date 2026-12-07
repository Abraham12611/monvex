// Live order books, fetched from the browser (both APIs allow CORS), so each visitor uses their own rate limit.
import { JUPITER_API, PASCAL_API } from "./config";
import { asksFromBids, asksFromPascal, type Asks, type Level } from "@/core/quote";

const toLevels = (rows: [string | number, string | number][] | undefined): Level[] =>
  (rows ?? []).map(([p, s]) => ({ price: Number(p), size: Number(s) })).filter((l) => l.price > 0 && l.price < 1 && l.size > 0);

export type BookSnap = { asks: Asks; fetchedAt: number; error?: string };

export async function jupiterBook(marketId: string): Promise<BookSnap> {
  try {
    const r = await fetch(`${JUPITER_API}/orderbook/${encodeURIComponent(marketId)}`, { cache: "no-store" });
    if (!r.ok) throw new Error(r.status === 429 ? "Jupiter rate limit, retrying" : `Jupiter HTTP ${r.status}`);
    const j = await r.json();
    return { asks: asksFromBids(toLevels(j.yes_dollars), toLevels(j.no_dollars)), fetchedAt: Date.now() };
  } catch (e: any) {
    return { asks: { yes: [], no: [] }, fetchedAt: Date.now(), error: String(e?.message ?? e) };
  }
}

export async function pascalBook(symbol: string): Promise<BookSnap> {
  try {
    const r = await fetch(`${PASCAL_API}/books?symbols=${encodeURIComponent(symbol)}`, { cache: "no-store" });
    if (!r.ok) throw new Error(`Pascal HTTP ${r.status}`);
    const b = (await r.json()).data?.books?.[symbol];
    if (!b) throw new Error("Pascal: market not found");
    return { asks: asksFromPascal(toLevels(b.asks), toLevels(b.bids)), fetchedAt: Date.now() };
  } catch (e: any) {
    return { asks: { yes: [], no: [] }, fetchedAt: Date.now(), error: String(e?.message ?? e) };
  }
}

/** Pascal best bid/ask for many symbols at once (catalog cards). */
export async function pascalTops(symbols: string[]): Promise<Record<string, { ask: number | null; bid: number | null }>> {
  const out: Record<string, { ask: number | null; bid: number | null }> = {};
  for (let i = 0; i < symbols.length; i += 50) {
    const part = symbols.slice(i, i + 50);
    try {
      const r = await fetch(`${PASCAL_API}/books?symbols=${part.map(encodeURIComponent).join(",")}`, { cache: "no-store" });
      const books = (await r.json()).data?.books ?? {};
      for (const s of part) out[s] = { ask: Number(books[s]?.asks?.[0]?.[0]) || null, bid: Number(books[s]?.bids?.[0]?.[0]) || null };
    } catch {
      /* leave missing */
    }
  }
  return out;
}