# Event matching and rules diff

A wrong match is worse than no match: it sends a user to a different bet. The matcher only matches what it can parse exactly.

## Canonical event

```ts
interface CanonicalEvent {
  id: string;                       // e.g. "btc-gt-100000-2026-12-31T17:00Z"
  kind: "crypto_threshold" | "curated";
  title: string;                    // our wording
  spec?: ThresholdSpec;             // for crypto_threshold
  legs: { venue: VenueId; venueMarketId: string; side: "yes-is-above" | "yes-is-below" }[];
  rules: RulesDiff;
}

interface ThresholdSpec {
  asset: "BTC" | "ETH" | "SOL";
  comparator: ">" | ">=" | "<" | "<=";
  strike: number;                   // USD
  observeAt: string;                // ISO UTC instant (or window start)
  window?: number;                  // seconds, if the source averages over a window
  source: string;                   // "binance-btcusdt-1m-close", "cf-brti", "chainlink-btcusd", "pyth-btcusd"
}
```

## Matcher (crypto threshold)

1. Each adapter's market title + rules text → `parseThreshold()` with per-venue regex templates (Polymarket "Bitcoin above ___ on December 31?", Kalshi "BTC price on Dec 31 at 5pm EST above $X", pm-AMM mirrors carry the spec in our own JSON).
2. Key = `asset | strike | date(observeAt in UTC)`. Legs with the same key form an event. A NO-is-above leg is flipped so YES always means "above".
3. If `parseThreshold` fails on any part, the market is skipped (logged in `catalog/unmatched.json` for review).

## Curated events

`catalog/overrides.json` lists a handful of headline events (Fed decision, major elections, big sports finals) with venue ids paired by hand and rules notes written by us. Each entry has `reviewedBy` and `reviewedAt`.

## Rules diff

Compare the two specs field by field:

| Field differs | Grade | Shown as |
|---|---|---|
| nothing | `equivalent` | green "Same rules" |
| `source` only (two major spot sources, same instant) | `minor` | grey "Different price source" + both sources |
| `observeAt` differs by ≤ 1 h, or `window` differs | `minor` | grey with both times |
| `observeAt` differs by > 1 h, `comparator` differs (> vs ≥ at a round strike), or strike differs | `different` | amber "Different bet" |

Routing default: compare only venues whose grade versus the reference leg is `equivalent` or `minor`. `different` legs are listed but never highlighted as "best" unless the user opts in.

Every diff stores the raw rule text from each venue so the UI can show "what each venue actually says".
