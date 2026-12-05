# Risk engine

This is the product's differentiator. It must be explainable in one minute, implemented identically in Rust and TypeScript, and checked against a Python reference.

## 1. Notation

| Symbol | Meaning |
|---|---|
| `side` | YES or NO collateral |
| `P` | pm-AMM YES price (spot) = `Phi((y - x) / L_eff)` from fresh reserves |
| `P_side` | price of the collateral token: `P` for YES, `1 - P` for NO |
| `ema` | Lien's EMA of `P` (YES price), stored per listing |
| `P_ref` | reference price of the collateral token: `min(P_side_spot, P_side_ema)` (never above either) |
| `tau` | seconds to `end_ts` |
| `Delta` | stress horizon, seconds (`horizon_secs`) |
| `k` | stress multiplier (`k_x100 / 100`) |
| `g(p)` | `phi(Phi^-1(p))`, the standard normal density at the p-quantile (symmetric: `g(p) = g(1 - p)`) |
| `f` | pm-AMM swap fee on the USDC leg = 2% |
| `c` | collateral amount (tokens) |
| `L_eff` | `l_zero * sqrt(T - t)` from the pm-AMM market |
| `D` | position debt (USDC, with interest) |

## 2. Why this model

Under the pm-AMM's Gaussian score dynamics, `P_t = Phi(Z_t / (sigma * sqrt(tau)))` is a martingale with diffusion coefficient
`dP = g(P) / sqrt(tau) * dW` (the `sigma` cancels). Over a horizon `Delta` much shorter than `tau`, the standard deviation of the price move is `g(P) * sqrt(Delta / tau)`. That gives a closed-form, **time-aware, price-aware** gap term with no tuning table. Limits: it is a diffusion; real markets also **jump** (news, resolution rumours). The fixed jump term `J` and the whitelist address that; the Monte Carlo (section 8) measures how well.

## 3. Valuation pipeline (single source of truth)

Inputs: fresh `Market` (reserves, `l_zero`, `end_ts`), `ema`, collateral `c`, `side`, `Params`.

1. **Freshness and range.** Require `market.last_accrual_ts == now`. Compute `P`. Require `price_min <= P_side <= 1 - price_min`, else `PriceOutOfRange`.
2. **Reference price.** `P_ref = min(P_side_spot, P_side_ema)`.
3. **Executable exit value `E`** (net of the pm-AMM fee and price impact of selling all `c` into the pool):
   - **Plan A (exact):** `E = quote_sell(c)` using vendored `pm_math::compute_swap_output`, minus the 2% fee, then `E = min(E, c * P_ref * (1 - f))` so the EMA caps it.
   - **Plan B (bound):** `I = min(1, 2 * g(P) * c / (L_eff * P_side_ref))`, `E = c * P_ref * (1 - f) * (1 - I)`.
     *Derivation sketch:* selling `c` shifts `(y - x)` by at most about `2c`, so the quantile shifts by at most `2c / L_eff` and the end-of-sale price falls by at most `g * 2c / L_eff`; charging that whole drop to all `c` is conservative. **Spike S2 verifies `E_B <= E_A` on a grid; if not, increase the constant.**
4. **Gap haircut.** `M = k * g_ref * sqrt(min(1, Delta / tau))` with `g_ref = max(g(P), g(ema))`; `H = min(1, M / P_ref)`.
5. **Jump term.** `J = jump_bps / 1e4`.
6. **Stressed value.** `E_stress = max(0, E * (1 - H - J))`.
7. **Limits.**
   - `borrow_limit = max_ltv * E_stress`
   - `liq_value = liq_ltv * E_stress`
   - `HF = liq_value / D` (infinite when `D = 0`)
   - Unhealthy iff `D > liq_value` (equivalently `HF < 1`).
8. **Depth cap.** `c <= max_depth_bps/1e4 * L_eff`. (Bounds `I` to a few percent, so Plan B stays tight and liquidations stay executable.)

All rounding: values and limits down, debt up.

## 4. Default parameters and worked examples

Defaults: `max_ltv = 60%`, `liq_ltv = 80%`, `k = 4.0`, `Delta = 3,600 s`, `J = 5%`, `f = 2%`, `max_depth = 5% of L_eff`.
Example setting: YES collateral, `c = 1,000` tokens, `P = ema = 0.60`, `L_eff = 50,000` (illustrative; confirm units in S2), Plan B.

`g(0.60) = phi(0.2533) = 0.3863`. Impact `I = 2 * 0.3863 * 1000 / (50000 * 0.6) = 2.575%`. `E = 1000 * 0.6 * 0.98 * (1 - 0.02575) = 572.86`. Mark value (c * P) is 600.

| Time to expiry | `sqrt(Delta/tau)` | Gap `M` | `H = M/P_ref` | `E_stress` | Borrow limit | % of mark | Liq value |
|---|---|---|---|---|---|---|---|
| 7 days | 0.0772 | 0.1192 | 19.9% | 430.4 | **258.2** | 43.0% | 344.3 |
| 2 days | 0.1443 | 0.2230 | 37.2% | 331.3 | **198.8** | 33.1% | 265.0 |
| 1 day (default cutoff) | 0.2041 | 0.3154 | 52.6% | 243.1 | **145.9** | 24.3% | 194.5 |
| 6 hours | 0.4082 | 0.6308 | 100% (clamped) | 0 | **0** | 0% | 0 |

Same inputs at `P = 0.10` (long shot), 7 days: `g = 0.1755`, `H = 54.2%`, `E_stress = 37.2`, limit **22.3** (22% of a 100 mark). Long shots get much less credit because their relative volatility is high. NO collateral is symmetric (`g` is symmetric; use `P_side = 1 - P`).

**What a user sees (important UX consequence).** A borrower who takes the 7-day maximum (258.2) at constant price becomes unhealthy once `liq_value` falls below 258.2, which here happens around 2 days to expiry. The app therefore shows two numbers: the **maximum** and the **hold-to-cutoff amount** (largest debt that stays healthy until the borrow cutoff at constant price, with a 10% buffer for interest). In this example, hold-to-cutoff is about `194.5 / 1.10 = 177` USDC. Both are on the runway chart.

## 5. Reference price and manipulation resistance

- **EMA:** `ema <- ema + alpha * (P - ema)`, `alpha = dt / (dt + ema_tau)`, with `ema_tau = 600 s`, updated by `poke_market` at most every `min_poke_interval` (10 s) and also on every borrow/withdraw/liquidate.
- **Why `min(spot, ema)`:** an attacker who pumps the spot price cannot raise borrowing power; they would have to hold the pump for several minutes against arbitrageurs. A dump lowers spot immediately, so risk falls immediately.
- **Why exit value, not mark value:** the attacker pays at least the value they borrow against, minus fees on each side, so pumping to borrow is a net loss (fee 2% each way plus impact) unless the pump persists.
- **First poke:** `ema = P`. A listing cannot become `Active` before its first poke.
- **Known weakness:** thin markets and slow EMA lag during real crashes. Mitigations: whitelist, depth cap, caps, guardian wind-down.

## 6. Loan lifecycle windows

For listing with end `T`:

| Phase | Condition | Allowed |
|---|---|---|
| BorrowOpen | `now < T - borrow_cutoff` | everything |
| BorrowClosed | `T - borrow_cutoff <= now < T - force_close` | repay, add collateral, withdraw (if healthy), liquidate if unhealthy; **no new debt** |
| ForceClose | `T - force_close <= now < T - 60s` | anyone may close the position (maturity close); repay |
| Ended | `now >= T - 60s` | no pm-AMM swaps (`MarketExpired` at `T`); only `settle_resolved` after resolution |

Defaults: mainnet `borrow_cutoff = 24h`, `force_close = 6h`. Devnet fast market (2h life): `borrow_cutoff = 30 min`, `force_close = 20 min`. `force_close < borrow_cutoff` and `force_close >= 600 s`.

Maturity close has **no penalty**; the caller earns `maturity_tip_bps` (0.5%) of proceeds. Borrowers are told this on the position page.

## 7. Liquidation and the waterfall

**Triggers:** `Unhealthy` (`D > liq_value`) or `Maturity` (phase ForceClose).

**Proceeds** are measured as the **USDC balance delta of the custody account** around the pm-AMM CPI.

**Borrower protection (two regimes), enforced on-chain:**
- Let `floor = amount * P_side_ema * (1 - f) * (1 - max_liq_slippage)`.
- **Regime A (solvent at EMA):** if `D <= 0.9 * floor`, require `proceeds >= floor`. Blocks a sandwich that steals the borrower's equity.
- **Regime B (near or under water at EMA):** only `proceeds >= min_output` (caller-chosen). Speed and lender protection win.
- Rationale and weakness: documented in the threat model. During a real crash, Regime A can revert for a few minutes until the EMA catches up; the position then falls into Regime B when `D > 0.9 * floor`.

**Waterfall (USDC), in this order:**

| Step | Unhealthy liquidation | Maturity close |
|---|---|---|
| 1 | Nothing taken first | Caller tip `t = maturity_tip_bps * proceeds / 1e4` |
| 2 | `debt_paid = min(proceeds, D)` to the pool vault | `debt_paid = min(proceeds - t, D)` to the pool vault |
| 3 | Caller bonus `b = min(liq_bonus_bps * proceeds / 1e4, proceeds - debt_paid)` | (tip already paid in step 1) |
| 4 | Remainder `proceeds - debt_paid - b` to the borrower | Remainder `proceeds - t - debt_paid` to the borrower |
| 5 | Shortfall `S = D - debt_paid`, if positive | same |

Debt is always paid before the bonus on an unhealthy liquidation, so an underwater position pays the liquidator nothing from proceeds (the `keeper_min_tip` from the reserve covers that case).

**Shortfall (bad debt):** pay `keeper_min_tip` from `reserve` to the caller if no bonus; `reserve -= min(S, reserve)`; remainder written off against lenders (`bad_debt_written_off`). Emit `BadDebt`.

Worked example (unhealthy): 1,000 YES, `D = 300`, price falls so `proceeds = 332.7`: `debt_paid = 300`, `bonus = min(3% * 332.7 = 9.98, 32.7) = 9.98`, borrower gets `22.7`.
Underwater: `proceeds = 250`, `D = 300`: `debt_paid = 250`, `S = 50`, reserve covers up to its balance, rest is lender loss.

## 8. Interest

`util = borrows / (cash + borrows)`. APR (bps): `base + slope1 * min(util, kink)/kink + slope2 * max(0, util - kink)/(1 - kink)`.
Defaults: base 2%, slope1 8%, kink 80%, slope2 40%. Examples: 50% util gives 7%; 90% util gives 30%.
`borrow_index *= 1 + apr * dt / seconds_per_year` (linear compounding per call). Interest accrued `I = borrows_before * (index_new/index_old - 1)`; `reserve += reserve_factor * I`.
Supply APY is derived: `apr * util * (1 - reserve_factor)`.

## 9. Invariants (property-tested)

- **I1** `sum(position.debt_scaled) == pool.total_borrow_scaled` and per-listing sums match.
- **I2** `custody balances == position.collateral` for every open position; `sum(positions) == listing.collateral_*`.
- **I3** After every `borrow` and `withdraw_collateral` with debt, `D <= borrow_limit` under a fresh valuation.
- **I4** `share_price` never decreases except in a `BadDebt` event.
- **I5** Liquidation never pays the liquidator more than the bonus cap and never pays the borrower more than proceeds minus debt and bonus.
- **I6** No position has debt after `end_ts - 60s` except through a failed liquidation (monitored; keeper alarm).
- **I7** Rounding never benefits the user (checked against exact rational arithmetic in Python).
- **I8** `assets >= 0` and `reserve <= assets_gross`.

## 10. Monte Carlo and calibration (deliverable of Phase 2)

Goal: choose `k`, `J`, `Delta`, `max_ltv`, `liq_ltv` with evidence, and publish results.

Simulator (`risk-sim/`):
1. **Paths:** Gaussian-score model: `Z` Brownian with `sigma` such that the market starts at a given `P0`; `P_t = Phi(Z_t / (sigma * sqrt(T - t)))`. Add a **jump process** (Poisson rate, jump size in score units) to stress model error.
2. **Pool:** exact pm-AMM math from the repo's Python oracle (`oracle/pm_amm_math.py`, MIT) to value sales, including liquidity decay and the fee.
3. **Borrower behaviour:** open at random times, borrow a random fraction (50-100%) of the limit.
4. **Keeper:** checks every `delta` seconds (60 s), liquidates after latency `Lambda` (default 30 s; sweep 5 s to 10 min).
5. **Outputs:** frequency of bad debt, mean and 99th percentile loss given default as % of loan, frequency of "surprise liquidations" (liquidations purely from time decay), and borrower equity lost to the liquidation bonus. Report per parameter set.
6. **Acceptance:** bad-debt frequency below **0.1%** of positions and 99th-percentile loss under **20%** of the loan under the stated assumptions, for the jump rate considered "normal"; report separately the degradation under a 3x jump rate.
7. **Cross-check:** the Python implementation of Sections 3 and 7 is the **golden reference**. Generate 10,000 vectors (random side, `P`, `tau`, `c`, `L_eff`, params) into `risk-sim/vectors.json`. Rust unit tests and TypeScript tests load the same file and must match within the tolerance stated in the test (exact for integers).

## 11. TypeScript API (SDK `risk.ts`, mirrors the program)

```ts
evaluate(input): { pSpot, pRef, exit, hGap, jump, stressed, borrowLimit, liqValue, depthCap }
healthFactor(debt, liqValue): number
holdToCutoffAmount(input, cutoffTs): bigint
runway(input, nowTs, endTs, step): Array<{ ts, borrowLimit, liqValue }>
liquidationPrice(input, debt): number   // bisection on P
phaseOf(listing, now): 'BorrowOpen' | 'BorrowClosed' | 'ForceClose' | 'Ended'
```
The web app and `/api/quote` use only these. If the program and SDK disagree, the golden vectors fail the build.

## 12. Parameters we expect to change after calibration

`k`, `J`, `Delta`, `max_ltv`, `liq_ltv`, `max_depth`, cutoffs. Record every change and the simulation that justified it in `04-delivery/04-progress-tracker.md` (Decisions section).
