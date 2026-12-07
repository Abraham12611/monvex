# Venue adapters

Every venue is wrapped in one TypeScript module with the same interface. The core (matcher, quote, router) never calls a venue directly.

## Interface

```ts
type VenueId = "jupiter" | "dflow" | "pascal" | "pmamm";

interface VenueMarket {
  venue: VenueId;
  venueMarketId: string;        // Jupiter marketId, Kalshi ticker, Pascal symbol, pm-AMM market PDA
  title: string;
  status: "active" | "paused" | "closed" | "resolved";
  closeTs: number;              // unix seconds, trading stops
  rules: string;                // raw resolution text from the venue
  yesMint?: string; noMint?: string;
  url: string;                  // deep link to the venue's own page
}

type Ladder = { price: number; size: number }[];   // price in USD per contract (0..1), size in contracts, best first

type Liquidity =
  | { kind: "book"; yesAsk: Ladder; noAsk: Ladder; yesBid: Ladder; noBid: Ladder; fetchedAt: number }
  | { kind: "pmamm"; reserveYes: bigint; reserveNo: bigint; lEff: number; feeBps: number; fetchedAt: number };

interface VenueAdapter {
  id: VenueId;
  listMarkets(filter: { category?: string }): Promise<VenueMarket[]>;
  liquidity(m: VenueMarket): Promise<Liquidity>;
  fee(price: number, contracts: number, side: "buy" | "sell"): number;   // USD
  limits: { minUsd: number; maxUsd?: number };
  tradeability(wallet?: string): Promise<{ ok: boolean; reason?: string }>;   // region, KYC, deposit
  buildTrade?(args: TradeArgs): Promise<BuiltTrade>;                        // undefined = quote only
}
```

## Per venue

| Venue | listMarkets | liquidity | fee model | tradeability | buildTrade |
|---|---|---|---|---|---|
| **jupiter** | `GET /events?category=crypto&includeMarkets=true` (paged), provider `polymarket` | `GET /markets/{id}` for best prices + `GET /orderbook/{id}` for depth (micro-USD → USD) | 2 × Polymarket rate × p(1−p) per contract; rate by category (0.04–0.07, geopolitics 0) — **verify in S2** | `ok` unless Jupiter returns `unsupported_region` at order build; show the message | `POST /orders` (ownerPubkey, marketId, isYes, isBuy, depositAmount, depositMint USDC) → unsigned tx → wallet signs → `POST /execute` → poll `/orders/status/{pubkey}` |
| **dflow** | Metadata API `GET /api/v1/events?withNestedMarkets=true&status=active` | `GET /api/v1/orderbook/{ticker}` | Kalshi fee schedule (expected-earnings based) — **verify in S3** | `GET https://proof.dflow.net/verify/{wallet}`; false → "Needs Proof KYC" with deep link; Thu 03:00–05:00 ET → "Kalshi maintenance" | Stretch: `/order` USDC → outcome mint, poll `/order-status` |
| **pascal** | `GET data.pascal.trade/api/v1/markets` | Read API order book | 2% × p(1−p); maker rebate ignored (we take) | Quote only in v1 | none (cut) |
| **pmamm** | Averon mirror markets from `catalog/mirrors.json` + any third-party pm-AMM markets found by `getProgramAccounts` that match | Market account via RPC (`@pm-amm/sdk` decode) | 2% of the USDC leg | Always ok if the market is active and before end | `@pm-amm/sdk` swap ix `usdcToYes` / `usdcToNo` with `minOut` + Memo `averon:v1:<routeId>`; one atomic tx |

## Rate limits and caching

- Jupiter keyless: 0.5 req/s. All catalog reads go through our server route with a 15 s cache for books and 5 min for event lists. The trade path (`/orders`, `/execute`) is called from the browser so it carries the user's IP.
- DFlow dev host: rate-limited, no key. Use prod with a key if we get one (Q3).
- Solana RPC: Helius free dev plan (hackathon perk) for mainnet; public RPC as fallback.

## Units

All prices inside the core are floats in USD per contract (0..1), sizes in contracts (float), money in USD (float, rounded to cents only for display). pm-AMM amounts stay `bigint` in 6-decimal units until the quote function converts them.
