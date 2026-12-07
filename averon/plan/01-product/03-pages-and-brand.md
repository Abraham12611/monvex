# Pages and brand

## Pages

| Route | Purpose | Key components |
|---|---|---|
| `/` | Landing: promise, live matched-event ticker, "Recent Averon trades" with explorer links, how routing works, venues strip, FAQ | Hero, LiveQuoteCard, RecentTrades, VenueStrip |
| `/compare` | Catalog of matched events: search, category filter, venue logos, best YES/NO, spread between venues | EventCard grid |
| `/event/[id]` | Quote panel (amount, side), venue table, best-route banner, rules diff, price history per venue (stretch), Trade buttons | QuotePanel, VenueTable, RulesDiff, TradeButton |
| `/portfolio` | Positions across venues for the connected wallet, best exit value, P&L, claim links | PositionRow |
| `/venues` | What each venue is, its fee formula, constraints (KYC, region, min size), and how Averon reads it | VenueCard |
| `/api/*` | Cached read proxies: events, books, pm-AMM state; no order building | — |

## Brand proposal (D-A12)

Averon must not look like Monvex. Proposal:

- **Mood:** a trading terminal that feels calm: dark graphite surfaces with one bright accent, dense numbers, generous spacing.
- **Colors:** background `#0B0D10`, surfaces `#13161C` / `#1A1E26`, text `#ECEFF4`, muted `#8A93A3`, accent **mint `#3DF5B0`** for "best", secondary violet `#8B7CFF` for links and charts, amber `#F5B93D` for "different rules", red `#FF6B6B` for errors.
- **Type:** Inter for UI, JetBrains Mono for prices and sizes (tabular).
- **Signature element:** the venue table, with the best row lit in mint and a "saves $x.xx" tag.
- **Logo:** a mark built from converging lines (routes meeting at a point). Generate with Recraft V4.1 Pro vector; hero art with GPT Image 2.6 Sunburst (dot-matrix "routes" in mint on graphite); venue illustrations with Nano Banana 2.1.
- **Venue logos:** use each venue's name in text with a neutral glyph unless we confirm we may use their logo.
