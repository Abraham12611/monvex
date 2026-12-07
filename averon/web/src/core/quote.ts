// Averon quote engine. Pure functions: no network, no chain calls.
// Prices are USD per contract (0..1); sizes are contracts; money is USD.

export type Side = "yes" | "no";
export type Level = { price: number; size: number };
/** Ask ladders for buying each side, best (cheapest) first. */
export type Asks = { yes: Level[]; no: Level[] };

export type VenueId = "pascal" | "jupiter" | "polymarket" | "pmamm";

/** Per-contract taker fee at execution price p. */
export type FeeFn = (p: number) => number;

export type FeeSchedule = { feesEnabled: boolean; rate: number; exponent: number };

/** Polymarket taker fee per contract: rate · (p(1−p))^exponent when fees are enabled on the market. */
export const polymarketFee = (s: FeeSchedule): FeeFn => (p) => (s.feesEnabled ? s.rate * Math.pow(p * (1 - p), s.exponent) : 0);
/** Jupiter Predict on Polymarket markets: Polymarket platform fee plus a 2% builder fee on trade value. */
export const JUPITER_BUILDER_FEE = 0.02;
export const jupiterFee = (s: FeeSchedule): FeeFn => {
  const pm = polymarketFee(s);
  return (p) => pm(p) + JUPITER_BUILDER_FEE * p;
};
/** Pascal: taker_fee_rate · p(1−p) per contract (default rate 2%). */
export const pascalFee = (rate: number): FeeFn => (p) => rate * p * (1 - p);

export type Quote = {
  venue: VenueId;
  side: Side;
  budget: number;        // USD the user wants to spend, fees included
  spent: number;         // USD actually used (< budget if depth runs out)
  contracts: number;     // contracts received
  fees: number;          // USD of fees inside `spent`
  avgPrice: number;      // all-in USD per contract (spent / contracts)
  bestPrice: number;     // top-of-book all-in price per contract
  impact: number;        // avgPrice / bestPrice − 1
  filledAll: boolean;    // depth covered the whole budget
  payout: number;        // USD paid if the side wins (= contracts)
};

const EPS = 1e-9;

/** Walk an ask ladder with a USD budget that must cover price and fee. Fees for Jupiter are rounded up to the cent once per order. */
export function walkBook(venue: VenueId, side: Side, asks: Level[], fee: FeeFn, budget: number, opts: { roundFeeToCent?: boolean } = {}): Quote {
  let remaining = budget;
  let contracts = 0;
  let notional = 0;
  let fees = 0;
  for (const { price, size } of asks) {
    if (remaining <= EPS) break;
    if (!(price > 0 && price < 1) || !(size > 0)) continue;
    const unit = price + fee(price);
    const take = Math.min(size, remaining / unit);
    contracts += take;
    notional += take * price;
    fees += take * fee(price);
    remaining -= take * unit;
  }
  if (opts.roundFeeToCent && contracts > 0) {
    // Rounding the fee up can push the order over budget: scale contracts down so the order still fits.
    const rounded = Math.ceil(fees * 100 - 1e-9) / 100;
    const extra = rounded - fees;
    if (extra > 0 && notional + rounded > budget + EPS) {
      const k = (budget - rounded) / notional;
      contracts *= Math.max(0, k);
      notional *= Math.max(0, k);
    }
    fees = rounded;
  }
  const spent = notional + fees;
  const top = asks.find((l) => l.price > 0 && l.price < 1 && l.size > 0);
  const bestPrice = top ? top.price + fee(top.price) : NaN;
  const avgPrice = contracts > 0 ? spent / contracts : NaN;
  return {
    venue, side, budget, spent, contracts, fees, avgPrice, bestPrice,
    impact: contracts > 0 && bestPrice > 0 ? avgPrice / bestPrice - 1 : 0,
    filledAll: budget - spent <= 0.01,
    payout: contracts,
  };
}

/** Jupiter's /orderbook returns YES bids and NO bids, price ascending. Buying YES fills against NO bids at 1 − p. */
export function asksFromBids(yesBids: Level[], noBids: Level[]): Asks {
  const flip = (bids: Level[]) => bids.map((l) => ({ price: round6(1 - l.price), size: l.size })).sort((a, b) => a.price - b.price);
  return { yes: flip(noBids), no: flip(yesBids) };
}

/** Pascal's /books returns asks (lowest first) and bids (highest first) for the long (YES) contract. Buying NO = selling long, fills against bids at 1 − b. */
export function asksFromPascal(asks: Level[], bids: Level[]): Asks {
  return {
    yes: asks.slice().sort((a, b) => a.price - b.price),
    no: bids.map((l) => ({ price: round6(1 - l.price), size: l.size })).sort((a, b) => a.price - b.price),
  };
}

export const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

export type Ranked = { best: Quote | null; ranked: Quote[]; extraCostVsWorst: number; extraCostVsNext: number };

/** Rank quotes by contracts received for the same budget. `extraCost*` = what buying the best venue's contract count would cost at the other venue's average price, minus the budget. */
export function rank(quotes: Quote[]): Ranked {
  const ok = quotes.filter((q) => q.contracts > 0).sort((a, b) => b.contracts - a.contracts);
  const best = ok[0] ?? null;
  const cost = (q: Quote | undefined) => (best && q ? best.contracts * q.avgPrice - best.spent : 0);
  return { best, ranked: ok, extraCostVsNext: cost(ok[1]), extraCostVsWorst: cost(ok[ok.length - 1]) };
}
