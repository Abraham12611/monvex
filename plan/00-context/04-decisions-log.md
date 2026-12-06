# Decisions log (ADR-lite)

Format: **ID**, status (`decided` / `open` / `superseded`), decision, why, consequence. Add new entries at the bottom. Never delete; mark superseded.

## D-001 Brand name: DECIDED (user): **Monvex**

Chosen by the user on 5 Dec 2026. Tagline stays "Borrow against your prediction. Keep your position."
Earlier candidates rejected because they are taken in crypto: Credence (BNB Chain lending), Holdfast (Solana meme token), Tenor (fixed-rate lending protocol).
Open follow-ups (non-blocking): exact-name search on X and GitHub, domain availability, share-token symbol (proposed `mvUSDC`).
Consequence: brand lives only in `apps/web/src/brand.ts`, `NEXT_PUBLIC_BRAND_NAME`, token metadata, docs. Code identifiers stay neutral (`pm_credit`).
## D-002 Internal code names: DECIDED

Program `pm_credit`; TS package `@pmcredit/sdk`; env prefix `PMC_`; PDA seed prefixes are short ASCII (`cfg`, `pool`, `list`, `pos`, `cust`). Why: brand may change, code must not.

## D-003 Project choice: DECIDED (Lien concept, user's decision)

User chose the credit-against-outcome-tokens idea over Referee, Guard, Combos. Second opinion ranked Referee 8.8 and Lien 8.4 and said Lien is the best fit for the pm-AMM bounty. We proceed. Fallback if Phase 0 spikes fail badly: see `04-delivery/02-risk-register.md` (pivot rules).

## D-004 Collateral scope: DECIDED

Only **pm-AMM binary markets** (YES or NO tokens), USDC collateral mint of the deployment (mock USDC on devnet, real USDC on mainnet). No LP tokens, no multi-outcome group legs, no DFlow/Kalshi tokens in the hackathon build. Why: one exit path (the pm-AMM `swap`) keeps the design provable in three days.

## D-005 Position model: DECIDED

One **position per (owner, listing, side)**, holding collateral in **per-position custody accounts** (a PDA authority with its own YES, NO, USDC token accounts). Why: pm-AMM `swap` needs the signer to own both a YES and a NO account; `claim_winnings` settles the signer's **entire** YES+NO balance. Shared custody would mix users' balances during settlement. Cost: ~3 token accounts of rent per position (refunded on close).

## D-006 No external price oracle: DECIDED

Valuation reads only the pm-AMM `Market` account (reserves, `l_zero`, `end_ts`) plus Lien's own on-chain EMA of the pool price. Why: it is the structural insight, it removes a dependency (and a Drift-style failure mode), and Pyth adds nothing for these tokens. Consequence: freshness is enforced by requiring `market.last_accrual_ts == now` (accrual executed earlier in the same transaction).

## D-007 Loans never outlive the market: DECIDED

Each listing has `borrow_cutoff` (no new debt or collateral withdrawal that increases risk) and `force_close` (anyone may close any open position by selling collateral). `force_close` is before `end_ts` by enough time that the pool can still trade. Why: pm-AMM `swap` reverts after `end_ts` (`MarketExpired`), and resolution is manual and centralized; a loan that outlives the market depends on a human. Consequence: **no bad debt from resolution risk**; remaining risk is a gap before force close.

## D-008 LTV is derived, not tabulated: DECIDED

`E_stress = E_exit * (1 - H_gap - J)` with `H_gap = k * g(P) * sqrt(Delta / tau) / P_side` and `g(P) = phi(Phi^-1(P))` from a lookup table. Full spec in `03-risk-engine.md`. Why: explainable, time-aware, testable against a Python reference, and it matches the AMM's own volatility term.

## D-009 Valuation plan A/B: OPEN until spike S2

Plan A: exact on-chain exit quote by vendoring pm-AMM `pm_math` (MIT). Plan B: conservative closed-form bound using `L_eff` and a depth cap. Decide by measured compute units and a property test (bound <= exact). Default if undecided by Sat 19:00 CET: **Plan B** (ship), Plan A as stretch.

## D-010 Interest model: DECIDED

Kinked utilization curve, index accrual on every touch, 10% reserve factor. The reserve is a **logical** balance inside the pool vault (a counter `Pool.reserve`, excluded from lender assets), not a separate token account. Why: standard, tiny code, demonstrable, and one less account to validate.

## D-011 Admin model: DECIDED

- `admin` (multisig on mainnet pilot; a normal key on devnet) can: add listings in `Pending` state, queue parameter changes.
- Parameter changes that **increase risk** execute only after a timelock (devnet: 10 minutes; mainnet pilot: 24 hours).
- `guardian` can instantly: pause borrowing, set a listing to `WindDown`, lower caps/LTV. It can never raise anything.
- Program upgrade authority is a single key during the hackathon; disclosed. Plan: transfer to a multisig and drop to a timelock after.

## D-012 Indexer: DECIDED (simple first)

P0: the web app and keeper read accounts directly with `getProgramAccounts` (small scale). P1: the keeper also writes lifecycle events (parsed from transaction logs) to Postgres (Supabase) for the evidence page. Why: avoids a heavy pipeline for a 3-day build.

## D-013 Networks: DECIDED

- **Devnet** is the judged demo (burner wallets, faucet).
- **Localnet/surfpool** for tests with pm-AMM loaded from a dumped binary.
- **Mainnet-fork** (surfpool) for evidence runs against real pm-AMM mainnet markets.
- **Mainnet pilot** (tiny caps, real USDC) is a **stretch**; decided at the Mon 17:00 gate. Only done if everything else is green.

## D-014 Stretch features: DECIDED (order)

1. Boost (one-instruction leveraged entry, 1.5-2x), because it also generates pm-AMM volume for the traction criterion.
2. Mainnet pilot.
3. Partial liquidation tuned by simulation.
4. Second collateral type (DFlow tokens). Not in scope for the hackathon.

## D-015 What we do not claim

Not audited. Not safe for unrestricted deposits. Caps are tiny and disclosed. We do not claim to eliminate resolution risk in pm-AMM itself; we claim Lien loans do not depend on it.

## D-016 Build venue: DECIDED

The laptop (i5-10210U, 7.8 GB RAM) does not compile Rust/Anchor. All SBF builds and validator tests run on a GitHub Codespace (`monvex-dev`, 4 cores, 16 GB) driven from the laptop with `scripts/cs.ps1`; CI covers the pure-Rust math. Solana Playground was evaluated and rejected for the main build (Anchor 0.29-era crate set on the old SolPG; the new playground.solana.com is a TypeScript script runner). Details: `plan/03-tech/05-low-resource-build-workflow.md`.

## D-017 Spike S1 result: DECIDED (fallback F1 not needed)

A PDA signs pm-AMM `swap` by CPI. Requirements: PDA marked writable; custody owns USDC, YES and NO ATAs; `dao_usdc` ATA (off-curve owner) and `creator_usdc` ATA (market authority) supplied. Measured 446k-563k CU per sale (whole transaction), so liquidation has about 800k CU of headroom under the 1.4M cap.

## D-018 Valuation: exact pm-AMM sale bound, EMA in z-space: DECIDED (supersedes D-009)

Reading pm-AMM `swap.rs` / `pm_math.rs` shows YES->USDC has a closed form: new quantile `z' = z - c/L_eff` and proceeds `= L_eff * (F(z) - F(z')) = c * average price`, with `F(u) = u*Phi(u) + phi(u)`. So `c * Phi(z - c/L_eff)` is a tight, provable lower bound of the sale (before the 2% fee). Monvex uses that (no vendored pm-AMM math, no loose bound). The EMA is kept on the quantile z (monotone in price, so `min(spot, ema)` is unchanged) which removes the need for an inverse-normal on-chain. Normal CDF/PDF come from 1,025-entry tables (max price error 7.4e-6). Rust, TypeScript and Python agree bit for bit on 5,000 vectors.

## D-019 Program calls pm-AMM `accrue` itself: DECIDED

`borrow`, `withdraw_collateral`, `liquidate`, `poke` and `list_market` CPI `accrue` first, then require `market.last_accrual_ts == now`. Clients need no extra instruction; stale reserves cannot be used.

## D-020 Liquidation incentive first; slippage floor 50%: DECIDED

Waterfall pays the caller incentive (3% unhealthy, 0.5% maturity) before debt, so partial and underwater liquidations stay attractive. The EMA-relative sale floor (borrower protection against sandwiches) is set to 50% so a genuine crash cannot block liquidations for long; the per-position depth cap (5% of L_eff) limits what a sandwich can extract.

## D-021 Cut: parameter timelock queue: DECIDED (cut line 4)

`set_params` applies immediately (admin only). Guardian can only pause / wind down / lower caps. Disclosed in RISKS.md.

## D-022 Devnet stress parameters: DECIDED (devnet only)

Devnet uses k = 2.0 over a 30-minute horizon so the 3-hour demo market can lend; the mainnet proposal is k = 5.0 over 2 hours with LTV 50/75 and a 10% jump buffer. Both are reported in `risk-sim/results/montecarlo.md`.

## D-023 Hosting: DECIDED

Web on Vercel (https://monvex-two.vercel.app), builds on Vercel's servers. Keeper as a scheduled GitHub Action (5h50m windows every 6 h) because the Codespace sleeps when idle.