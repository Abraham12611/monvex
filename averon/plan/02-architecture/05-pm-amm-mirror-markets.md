# pm-AMM mirror markets

## Why

- Many matched events have thin books. A pm-AMM pool always quotes, and its price is exact from on-chain state.
- It makes pm-AMM a core part of Averon, not one row among five: Averon creates, seeds, prices against and routes into these pools. That is the bar for the PREDICT bounty.
- Averon earns the market creator's half of the 2% swap fee.
- Arbitrageurs keep the pool near the book price, and every arbitrage trade is pm-AMM volume.

## Why pm-AMM and not another AMM

| Option | Problem for mirrors |
|---|---|
| Constant product | LPs lose almost everything at expiry; liquidity is spread over prices that never trade |
| LMSR | Fixed subsidy; loss is front-loaded at 50% and needs a market maker account |
| Order book | Needs a market maker online all the time |
| **pm-AMM (dynamic)** | LP loss is a uniform, predictable fraction over the market's life, and LPs keep about half their wealth in expectation. That lets us seed many small pools with a known budget |

## Lifecycle

1. **Pick** a matched event that ends after the hackathon judging window is useful (≥ 2 days) and before 31 Dec, with a clean, public price source.
2. **Create** with `@pm-amm/sdk` `createMarket`: name = our canonical title, `durationSecs` = until the event's observation time minus 1 h, `initialPriceBps` = book mid-price rounded to 1%, `depositUsdc` = $40 (budget Q2). Signed by `averon-operator`.
3. **Register** in `averon/catalog/mirrors.json` with the event id, rules (we copy the reference venue's source and time verbatim) and the market PDA.
4. **Trade**: routed by Averon like any venue.
5. **Resolve**: after the observation time, the operator reads the named source and calls the pm-AMM resolution instruction (check which authority the program requires: creator or DAO; spike S4). Publish the source value and a screenshot link in `mirrors.json`.
6. **Withdraw** LP and creator fees; report them as revenue.

## Risks

- **Operator resolves its own markets.** Disclose it on every mirror row ("Resolved by Averon from <source>"). Long term: an oracle adapter (Pyth/Chainlink price at time T) — out of scope.
- **Seed loss.** Expected LP loss is bounded by the pm-AMM design; with $40 per pool the worst case is losing the seed. Budget for it.
- **Mainnet vs devnet.** If Q2 (budget) is not approved, mirrors run on devnet only and are shown in a "pm-AMM devnet" mode; routing on mainnet then excludes them.
