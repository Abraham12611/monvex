# System overview

```
 Browser (Next.js client, user's wallet)
   │  read: /api/events, /api/quote-inputs          write: sign + send
   │                                                  │
   ▼                                                  ▼
 Next.js server routes (Vercel)            Venue APIs / Solana RPC, called from the browser
   • catalog (matched events, rules diff)   • Jupiter POST /orders → sign → POST /execute
   • cached reads from venues               • pm-AMM swap tx built in the browser (+ Memo)
   • pm-AMM market state via RPC            • DFlow /order (Proof-verified wallets only, stretch)
   │
   ▼
 Venue adapters (TypeScript, shared by server and client)
   jupiter.ts   dflow.ts   pascal.ts   pmamm.ts
   │
   ▼
 Core (pure TypeScript, unit-tested, no network)
   matcher.ts   rules-diff.ts   quote.ts (book walk + fee models + pm-AMM math)   route.ts (best venue, split)

 Ops scripts (Node, run from the Codespace with the averon-operator wallet)
   create-mirror.ts   resolve-mirror.ts   seed-catalog.ts   stats.ts (routed trades, users, volume from Memo tags)
```

## Components

| Component | Responsibility | Notes |
|---|---|---|
| **Venue adapters** | Normalise each venue into `VenueMarket` (ids, mints, status, close time, rules text) and `Liquidity` (ask/bid ladders or pm-AMM state) | One file per venue; same interface (see 02) |
| **Matcher** | Turn venue markets into `CanonicalEvent`s; only exact matches on the normalised key; hand-curated overrides in `catalog/overrides.json` | See 03 |
| **Rules diff** | Compare normalised resolution specs; mark `equivalent`, `minor` or `different` | See 03 |
| **Quote engine** | For an amount and side, compute contracts, avg price, fees, impact per venue | See 04 |
| **Router** | Pick best venue among `equivalent` ones; v1.1 split book + pm-AMM | See 04 |
| **Executors** | Build/sign/submit per venue; track async fills | Client-side only |
| **Catalog cache** | Server route caches venue reads (15 s for books, 5 min for metadata) to stay under keyless rate limits | Vercel functions + in-memory/Edge cache |
| **Mirror markets** | Create, list and resolve pm-AMM mirror markets | See 05 |
| **Stats** | Count Averon-routed trades: pm-AMM via Memo tag; Jupiter via orders created from Averon (logged client-side with signature) | Feeds "Recent Averon trades" and the traction numbers |

## Data flow for one quote

1. Client loads `/event/[id]`; server returns the canonical event, venue market ids and cached liquidity snapshots.
2. Client re-fetches the freshest liquidity for venues it can trade (Jupiter `/markets/{id}` + `/orderbook/{id}`, pm-AMM account via RPC) right before showing the Trade button.
3. Quote engine runs in the browser on each keystroke (pure functions, < 5 ms).
4. Trade → executor for that venue. Quote and fill are both logged for the "quoted vs filled" check.

## Non-goals in architecture

No database in v1 (catalog is a JSON file built by a script and committed; stats come from chain + a small JSON log). No custom program (D-A08).
