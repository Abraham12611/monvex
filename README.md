# Monvex

**Borrow against your prediction. Keep your position.**

Monvex lets holders of YES/NO tokens in [pm-AMM](https://predict-pm-amm.dev) prediction markets on Solana borrow USDC against those tokens without selling them.

- **The pool that prices the collateral is the pool that liquidates it.** pm-AMM is on-chain and deterministic, so Monvex knows exactly what selling the collateral returns. There is no oracle, no off-chain order book and no trusted liquidation engine.
- **Every loan matures before its market does.** Borrowing closes before expiry and positions are force-closed while the pool still trades. A late or disputed resolution cannot create bad debt.
- **Borrowing power is a schedule, not a number.** It falls as expiry nears, by a formula taken from the pm-AMM's own volatility model, and the app shows every date it changes.

Live demo (devnet): https://monvex-two.vercel.app (click "Use demo wallet", then "Get test funds") · Risk disclosure: [RISKS.md](RISKS.md) · Plan and design: [plan/](plan/README.md)

> Hackathon build for Solana "Perps and Prediction Markets" (Dec 2026). Unaudited. Devnet. Test funds only.

## Why

Prediction-market positions are dead capital: until a market resolves, the only way to get cash is to sell, which gives up the view you hold. On EVM, funded teams (Gondor, Lattica, Varla, PredMart, Amplifi) lend against Polymarket positions, but Polymarket's book is off-chain, so they depend on signed prices and centralized liquidation. On Solana, nobody lends against outcome tokens. pm-AMM makes a better design possible because the market itself is on-chain.

## How it works

```
Holder:  buy YES on pm-AMM -> deposit YES into Monvex custody -> borrow USDC (one transaction)
Monvex:  CPI pm-AMM accrue -> read reserves -> value = what selling returns -> lend up to the limit
Keeper / anyone:  if debt > liquidation value, or the market is in its forced-close window:
         sell the collateral into the same pm-AMM pool by CPI -> repay debt -> pay caller -> return rest
```

### The risk engine (one screen)

```
z      = Φ⁻¹(P_yes)                        pm-AMM quantile;   pool price P = Φ((y − x) / L_eff)
zr     = min(z_spot, z_ema)                 a pump cannot raise the limit (EMA, 10-minute time constant)
d      = c / L_eff                          how far selling c tokens moves the pool
exit   = c · Φ(zr − d) · (1 − 2%)           provable lower bound of the pm-AMM sale (YES→USDC is closed-form)
H      = k · φ(z) · √(horizon / τ) / P      the pm-AMM's own price volatility over the horizon
stress = exit · (1 − H − J)                  J = jump buffer
limit  = 60% · stress,  liquidation at 80% · stress
```

Under pm-AMM's Gaussian score model the price moves as `dP = φ(Φ⁻¹(P)) / √(T−t) · dW`, so the buffer is price-aware and time-aware with no lookup table. Example: 1,000 YES at 0.60 in a 50,000-token pool can borrow **261.6 USDC with 7 days left, 201.4 with 2 days, 147.7 with 1 day and 0 inside 6 hours**.

Lifecycle per market: **borrow window** → **borrow cutoff** (no new debt) → **forced close** (anyone may close; no penalty; 0.5% tip) → end. Liquidation bonus is 3%. Bad debt is paid by the insurance reserve (10% of interest) and then by lenders. There is no auto-deleveraging.

## What is real (with proof)

| Claim | Evidence |
|---|---|
| **Deployed on devnet**: program `4LFeZaPt9HTiMHTCmbwE9D1K6RmuTP32Bsr4Cx6um44f`, 4 listed markets, seeded pool, keeper in GitHub Actions | [`evidence/devnet-state.json`](evidence/devnet-state.json) |
| **Devnet run, 19/19 steps**: buy YES on pm-AMM, open, deposit, borrow, over-limit refused, repay, withdraw; second borrower at 95% of the limit, healthy liquidation refused, three price shocks, then liquidation via pm-AMM (sold 174.78 YES for 61.41 USDC: bonus 1.84, debt 46.92 repaid, 12.65 returned, no bad debt) | [`evidence/devnet-evidence.json`](evidence/devnet-evidence.json) (explorer links) |
| **Judge path in a real browser** on the live site: demo wallet, test funds, buy YES, borrow, position shown Safe (HF 2.67) | `apps/web/e2e/judge-path.mjs`, [`docs/screenshots`](docs/screenshots) |
| A Monvex PDA signs pm-AMM `swap` by CPI and receives USDC | `anchor/tests/s1-spike.ts`; 446k–563k CU per sale |
| Full lifecycle against the real pm-AMM binary: supply, buy, deposit, borrow, refusals (over limit, unsafe withdraw, healthy liquidation, after cutoff, after end), repay, withdraw, price shock, liquidation, maturity close, resolution, settlement, lender exit with interest | `anchor/tests/lifecycle.ts` → [`evidence/local-lifecycle.json`](evidence/local-lifecycle.json): **30/30 steps passed** |
| Liquidation example | sold 1,609.93 YES into pm-AMM for 652.04 USDC: bonus 19.56, debt repaid 353.50, returned to borrower 278.98, no bad debt |
| Maturity close example | proceeds 480.71, tip 2.40, debt 20.00, returned 458.31 |
| Settlement after resolution | claimed 957.84 USDC of winnings, repaid 20.00, returned 937.84 |
| Rust, TypeScript and Python risk math are identical | 5,000 golden vectors (`risk-sim/vectors.json`); `cargo test -p pmc-risk`, `vitest` in `packages/sdk` |
| Bad-debt risk measured | [`risk-sim/results/montecarlo.md`](risk-sim/results/montecarlo.md) (see below) |

### What is not real yet

No audit. No mainnet deployment. Parameters change without a timelock in this build. The program upgrade key is a single key. Devnet demo markets are created and resolved by the Monvex operator. pm-AMM's own risks are inherited (see [RISKS.md](RISKS.md)).

## Monte Carlo (honest summary)

4,000 paths per cell, 7-day markets, a keeper that checks every 60 s with 30 s latency, and positions sized at 2% of pool depth.
- **Pure pm-AMM dynamics (no news jumps): zero bad debt** in every configuration.
- **News jumps are the binding risk.** With the default parameters (k=4, 1 h horizon, J=5%, LTV 60/80), one moderate jump a day (sd 0.5 in quantile, roughly a 50% market moving to 31%) gives bad debt on 2.4–2.9% of positions. The proposed mainnet parameters (k=5, 2 h horizon, J=10%, LTV 50/75) give 0.1–0.4%. Large jumps (sd 1.0) give 4–8%. A conservative set is in `risk-sim/results/montecarlo_conservative.md`.
- Most simulated positions are liquidated or force-closed because the simulated borrowers max out and never repay while borrowing power decays toward expiry. That is the designed forced deleveraging, and the app shows the margin-call date up front.

## Why pm-AMM, and not another venue

| Venue type | What breaks for a lender |
|---|---|
| Order book (Polymarket, Kalshi, Jupiter Forecast) | Exit liquidity is off-chain or behind makers, so a program cannot compute or execute the exit. EVM lenders need signed prices and centralized liquidation. |
| LMSR / constant-product AMM | No closed-form, expiry-aware volatility. LP liquidity does not follow the market's lifetime. |
| Parimutuel | Positions are not tradeable tokens, so there is nothing to collateralize or sell. |
| **pm-AMM** | On-chain deterministic exit with a closed-form sale value, a built-in volatility model for time-aware haircuts, and liquidity that decays as √(T−t) on a known schedule. |

## Layout

| Path | What |
|---|---|
| `anchor/programs/pm_credit` | Anchor program (17 instructions): config, pool, listings, positions, borrow/repay, liquidation via pm-AMM CPI, maturity close, settlement |
| `anchor/crates/pmc-risk` | Pure-Rust integer risk math (no Solana deps), bit-exact with the Python reference |
| `anchor/idls/pm_amm.json` | pm-AMM IDL (from `@pm-amm/sdk` 0.2.0) used by `declare_program!` |
| `anchor/tests` | S1 spike and full lifecycle test (local validator with pm-AMM and Metaplex loaded from devnet) |
| `packages/sdk` | TypeScript SDK: readers, instruction builders, BigInt risk engine |
| `apps/web` | Next.js app (markets, borrow flow, positions, earn, liquidations, risk calculator, devnet demo tools) |
| `apps/keeper` | Keeper bot; `.github/workflows/keeper.yml` runs it on a schedule |
| `risk-sim` | Python reference model, tables, vectors, Monte Carlo |
| `plan` | Product, architecture, build plan, decisions, tracker |

## Run it

Heavy builds run on Linux (we used a GitHub Codespace; see `plan/03-tech/05-low-resource-build-workflow.md`).

```bash
bash scripts/setup-dev.sh                    # Rust, Agave CLI, Anchor 1.2.2, Node, Python deps
bash scripts/dump-pmamm.sh                   # pm-AMM + Metaplex binaries for the local validator
cd anchor && npm install && anchor build
anchor test --validator legacy               # full lifecycle, ~10 min (real-time waits on a short market)
cargo test -p pmc-risk                       # risk math vs golden vectors
cd ../packages/sdk && npm install && npx vitest run
cd ../../apps/web && npm install && npm run dev
```

## Credits

Built during the hackathon. Third-party: pm-AMM program and SDK by PREDICT / SparkFun Labs (MIT), Anchor, SPL, Next.js. See [THIRD_PARTY.md](THIRD_PARTY.md).
