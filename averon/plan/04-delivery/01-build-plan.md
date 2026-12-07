# Build plan

Window: Mon 7 Dec ~11:00 CET → Tue 8 Dec 21:00 CET (our deadline, 1 h before close). About 34 working hours, shared with the Monvex submission tasks (videos, traction).

## Gates

| Gate | Time (CET) | Condition |
|---|---|---|
| G0 | Mon 14:00 | Spikes S1–S5 answered; open questions Q1–Q4 answered or defaulted; wallets created |
| G1 | Mon 20:00 | Core (quote, matcher, rules diff) green in tests; all four adapters return live data; catalog has ≥ 5 matched events |
| G2 | Tue 02:00 | Web app deployed: compare + event + quote table; trade on pm-AMM works end to end; one real Jupiter trade filled through Averon |
| G3 | Tue 10:00 | 3 mirror markets live; portfolio page; judge path < 90 s; e2e passes |
| G4 | Tue 15:00 | Feature freeze. Traction push running since G2 |
| G5 | Tue 19:00 | Separate public repo, README, video, submission text ready |
| G6 | Tue 21:00 | Submitted (only if Q1 resolved) |

## Phase 0: spikes and setup (Mon 11:00–14:00)

| ID | Task | Output |
|---|---|---|
| S1 | pm-AMM mainnet: list existing markets, check `createMarket` cost (rent + min deposit) and who can resolve | `evidence/s1-pmamm.json` |
| S2 | Jupiter Prediction API: list crypto events, orderbook format, fee formula from docs/fills, `POST /orders` from a browser in our region, whether a limit price is accepted | `evidence/s2-jupiter.json` |
| S3 | DFlow Metadata API: events/orderbook shape, Kalshi fee formula, Proof verify call | `evidence/s3-dflow.json` |
| S4 | Pascal read API: markets + book shape | `evidence/s4-pascal.json` |
| S5 | Overlap check: how many crypto threshold events exist on ≥ 2 venues right now (decides whether the product has enough to show) | count in `evidence/s5-overlap.json` |
| P0.1 | `.gitignore` for `averon/keys`; create `averon-operator`, `averon-test` wallets; record pubkeys | tracker |
| P0.2 | Scaffold `averon/core` (vitest) and `averon/web` (Next.js) | builds |
| P0.3 | Vercel project `averon` linked to `averon/web` | URL |

**Kill/pivot rule at G0:** if S5 finds fewer than 3 events on ≥ 2 venues, pivot the headline to "pm-AMM vs book for the same event" (each matched event = one book venue + our pm-AMM mirror). The router, quotes and UI stay the same.

## Phase 1: core and adapters (Mon 14:00–20:00)

| ID | Task |
|---|---|
| P1.1 | `core/types.ts`, fee models, book-walk quote + tests |
| P1.2 | pm-AMM quote via SDK math + devnet truth test (quote vs real swap) |
| P1.3 | `parseThreshold` per venue with fixtures; matcher; rules diff + tests |
| P1.4 | Adapters: jupiter, dflow, pascal, pmamm (list + liquidity) |
| P1.5 | `scripts/build-catalog.ts` → `catalog/events.json` + `unmatched.json` |
| P1.6 | Router: best single venue + savings numbers + tests |

## Phase 2: app and first trades (Mon 20:00–Tue 02:00)

| ID | Task |
|---|---|
| P2.1 | Brand tokens, layout, nav, wallet connect; fal logo + hero |
| P2.2 | `/compare` catalog grid with search |
| P2.3 | `/event/[id]` quote panel + venue table + rules diff |
| P2.4 | Read proxies with cache and validation |
| P2.5 | pm-AMM executor (swap + Memo + minOut) |
| P2.6 | Jupiter executor (orders → sign → execute → poll) with transaction allow-list check |
| P2.7 | Deploy; first real Jupiter $5 trade; first pm-AMM trade |

## Phase 3: mirrors, portfolio, polish (Tue 02:00–10:00)

| ID | Task |
|---|---|
| P3.1 | `create-mirror.ts`; create 3 mainnet mirrors (or devnet if Q2 = no) |
| P3.2 | `/portfolio` (Jupiter `/positions`, pm-AMM token balances, DFlow outcome mints held) |
| P3.3 | Landing page, "Recent Averon trades", `/venues` |
| P3.4 | `stats.ts` (routed trades, wallets, volume, pm-AMM fees) |
| P3.5 | Playwright judge path |
| P3.6 | Split routing book + pm-AMM (only if ahead of plan) |

## Phase 4: traction and submission (Tue 10:00–21:00)

| ID | Task |
|---|---|
| P4.1 | Traction push: post in Solana prediction-market communities, pm-AMM Telegram, X; small "compare before you trade" thread with real saving numbers |
| P4.2 | Resolve any mirror whose observation time has passed |
| P4.3 | Public repo split; README with evidence and stats |
| P4.4 | Pitch + demo video (script in submission kit) |
| P4.5 | Submit (if Q1 resolved) |

## Cut lines (cut from the top first when late)

1. Split routing (P3.6)
2. DFlow execution (already stretch)
3. `/venues` page
4. Pascal adapter (keep three venues)
5. Portfolio for non-pm-AMM venues
6. Mainnet mirrors (fall back to devnet mirrors)

Never cut: exact quotes with fees, rules diff, at least two venues tradeable, real routed trades.
