# Sitemap and page specs

Framework: Next.js App Router. Route files live under `apps/web/src/app/`. "Data" lists what each page reads; "Actions" lists transactions it can build. Components are named so they can be built once and reused.

## Navigation

Top bar: Brand | Markets | Positions | Earn | Liquidations | Risk | Evidence | (Docs) | network badge | wallet chip.
Footer: GitHub, Docs, Risk disclosure, pm-AMM credit ("built on pm-AMM by PREDICT"), "Unaudited. Devnet demo." notice.

## Route table

| Route | Page | Priority | Auth |
|---|---|---|---|
| `/` | Landing | P0 | none |
| `/markets` | Listed markets | P0 | none |
| `/markets/[listing]` | Market detail and borrow panel | P0 | wallet for actions |
| `/positions` | My positions | P0 | wallet |
| `/positions/[position]` | Position detail | P0 | wallet for actions |
| `/earn` | Lender dashboard | P0 | wallet for actions |
| `/liquidations` | Liquidation board and keeper status | P0 | none (anyone may liquidate with wallet) |
| `/risk` | Risk engine explainer and calculator | P0 | none |
| `/evidence` | On-chain evidence and traction | P1 | none |
| `/docs` | How it works, FAQ, disclosures | P1 | none |
| `/demo` | Faucet, chaos panel, fast market (devnet only) | P0 on devnet | none |
| `/admin` | Listings, parameters, pause (devnet only, key-gated) | P1 | admin/guardian wallet |
| `/boost/[listing]` | Boost flow | P2 | wallet |
| `/api/*` | See below | | |

## Page specs

### `/` Landing
- Hero: tagline, two CTAs (Try the demo, Read how it works).
- "How it works" in 3 cards (Deposit, Borrow, Keep your position) plus a fourth card "Loans end before markets do".
- Live stats strip: total supplied, total borrowed, utilization, number of positions, pm-AMM volume generated.
- Mini runway animation (static SVG is acceptable).
- Data: `/api/stats`.

### `/markets`
- Table or cards, one per listing: name, YES price, time to expiry, **current borrow limit %**, depth caption (max safe collateral), pool utilization, status badge (Active, Borrow closed, Wind down).
- Filters: status, side-of-interest, time to expiry.
- Data: listings, pm-AMM markets, derived limits (SDK math).

### `/markets/[listing]`
Layout: left column charts, right column action panel.
- Header: question, price, implied probability, time left, status.
- Price history chart (from the indexer or from recent swap events; if unavailable, show EMA vs spot).
- **Borrow schedule chart**: borrow limit % against time to expiry at current price, with cutoff and force-close markers.
- Depth panel: size that moves price by 1%, 3%, 5% (from SDK quote math), and the per-position depth cap.
- Pool panel: supplied, borrowed, rate.
- **Action panel** (`BorrowPanel`): steps Get position, Deposit and borrow. See `06-frontend.md`.
- Recent activity list (positions opened, liquidations) for this listing.

### `/positions`
- Cards: market, side, collateral, debt, **health bar**, liquidation price, margin-call date, status.
- Empty state: link to Markets.
- Data: positions by owner (`getProgramAccounts` with owner memcmp).

### `/positions/[position]`
- Health bar, five numbers (collateral value now, exit value, debt, borrow limit, liquidation threshold).
- **Runway chart**: limit over time vs debt line; margin-call date; cutoff and force-close markers.
- Actions: Add collateral, Repay, Withdraw, Close (repay all and withdraw). Each opens a modal with a simulation of resulting health.
- Waterfall panel if liquidated or matured (proceeds, debt, bonus, returned).
- History table with explorer links.

### `/earn`
- Stats: supplied, borrowed, utilization, supply APY, borrow APR, insurance fund, bad debt written off.
- Supply/Withdraw form with exchange rate and share balance.
- Schedule of expected liquidity return (open loans by force-close date).
- Risk notes in plain words.

### `/liquidations`
- Table of positions sorted by health: market, borrower (short address), health, debt, estimated bonus, **Liquidate** button.
- Tabs: Unhealthy, Maturing soon, History.
- Keeper status card: last heartbeat, last action, count of liquidations in the last 24h.
- Anyone with a wallet can click Liquidate. The button builds the same transaction the keeper builds.

### `/risk`
- Explainer: collateral value, stress haircut, schedule, liquidation, bad debt waterfall, in short sections with formulas.
- **Calculator**: inputs price, time left, size, side; outputs exit value, stress haircut parts, borrow limit, liquidation price. Uses the same SDK math as the program tests.
- Live parameters from `Config` (with timelock status).
- Simulation results block: Monte Carlo summary (bad-debt frequency, mean loss given default) with assumptions listed.
- Known limits list.

### `/evidence`
- Counters: wallets, transactions by type, pm-AMM swaps and fees attributable to the app.
- Table of canonical evidence transactions (one per lifecycle step) with explorer links.
- Link to the reproducible query or script for every number.

### `/docs`
- How it works, FAQ ("What happens at expiry?", "What if the pool is thin?", "Who can liquidate?", "What is unaudited?"), glossary, link to the SDK README.

### `/demo` (devnet only)
- Faucet button, **Chaos panel** (push price up/down by N%), **Fast market** shortcut (creates or links the short-life market), link to guided walk-through.
- Hidden from navigation on mainnet builds.

### `/admin` (devnet only)
- List a market, set caps, queue parameter change, show timelock countdown, guardian pause. Requires admin/guardian wallet.

## API routes (Next.js route handlers)

| Route | Method | Purpose |
|---|---|---|
| `/api/stats` | GET | Totals for the landing and evidence pages |
| `/api/quote` | GET | Borrow quote for (listing, side, amount): limit, health after, liquidation price |
| `/api/positions` | GET | Positions for an owner (cached) |
| `/api/history` | GET | Events from Postgres for a position or listing |
| `/api/faucet` | POST | Proxy to the pm-AMM faucet and our own SOL drip (devnet) |
| `/api/chaos` | POST | Server-side whale trade (devnet only, rate-limited, shared secret) |
| `/api/keeper/status` | GET | Last heartbeat and counters from the keeper |

## State matrix (every page handles these)

Loading skeleton; wallet not connected; wrong network; no listings; RPC error with retry; transaction pending; transaction failed with human-readable reason (map program errors in `errors.ts`); stale data banner when the last poll is older than 30 seconds.
