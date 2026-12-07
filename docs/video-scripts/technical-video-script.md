# Monvex: technical video script

Target length: about 3.5 minutes (about 520 spoken words).
Format: screen recording that switches between VS Code (repo), a terminal, the explorer and the app. No music.
Style reference: Roster Finance technical video (how it works, account layout, why it's safe).

Have open before recording:
- `anchor/programs/pm_credit/src/instructions/keeper.rs` (`liquidate_handler`)
- `anchor/programs/pm_credit/src/instructions/borrower.rs` (`borrow_handler`)
- `anchor/crates/pmc-risk/src/lib.rs` (`evaluate`)
- `anchor/programs/pm_credit/src/state.rs` (`Listing::phase`)
- Terminal showing `cargo test -p pmc-risk` and `npx vitest run` output (record it in advance)
- `evidence/devnet-evidence.json` and `evidence/local-lifecycle.json`
- `risk-sim/results/montecarlo.md`
- Explorer tab: the devnet liquidation transaction (`B-liquidate-via-pm-amm` in devnet-evidence.json)

---

## [00:00 – 00:25] What it is, in one diagram

**On screen:** README "How it works" block.

**Say:**
> This is a technical walkthrough of Monvex. Monvex is a lending protocol for prediction-market positions on Solana, built on the pm-AMM.
> There are four parts. The Anchor program, called `pm_credit`. Its integer risk math lives in a separate pure-Rust crate. A TypeScript SDK with the same math. And a keeper bot.
> The program talks to pm-AMM through three cross-program calls: accrue, swap, and claim winnings.

## [00:25 – 01:00] Accounts

**On screen:** `state.rs`: scroll through Config, Pool, Listing, Position.

**Say:**
> There's one Config and one Pool. The Pool holds lender USDC, issues share tokens, and tracks debt with a borrow index, so interest accrues for everyone at once.
> Each pm-AMM market we accept gets a Listing. It pins the market's mints and vault, its end time, the borrow cutoff and forced-close windows, the caps, and an EMA of the market price.
> Each Position has its own custody PDA, which owns three token accounts: USDC, YES and NO. That's deliberate. pm-AMM's claim-winnings burns the caller's whole balance, so each position needs its own custody or users' tokens would mix at settlement.

## [01:00 – 01:45] Valuation

**On screen:** `borrow_handler`: highlight the `accrue_market` call, `fresh_snapshot`, then `risk::evaluate`. Switch to `pmc-risk/src/lib.rs::evaluate`.

**Say:**
> When you borrow, the first thing the program does is CPI into pm-AMM's accrue. Stored reserves go stale over time, so we refresh them, and then we require that the last accrual happened this very second. Stale state is refused.
> Then we read the price. In pm-AMM, the YES price is Phi of (y minus x) over the effective liquidity. We work in that z-space directly.
> Here's the key fact. When I read pm-AMM's swap code, selling YES for USDC turned out to have a closed form: the pool's z just shifts by c over L. So the sale returns at least c times Phi of (z minus c over L), minus the 2% fee. That's what we lend against: a provable lower bound of the exit value, not the mark price.
> On top of that we take a stress buffer from pm-AMM's own volatility model: k times phi of z, times the square root of horizon over time-to-expiry, divided by the price. It grows as the market nears its end, which is why borrowing power is a schedule.
> To resist manipulation we use the minimum of the spot price and an EMA, and the EMA updates only after the valuation, so a pump in the same transaction can't raise your limit.

## [01:45 – 02:05] Same math everywhere

**On screen:** Terminal: `cargo test -p pmc-risk` (5 vector suites ok) and `npx vitest run` (6 passed). Then `risk-sim/int_model.py`.

**Say:**
> The math is all integers. Normal CDF and PDF come from 1,025-point tables, accurate to about seven parts per million.
> The Python model is the source of truth. The Rust crate and the TypeScript SDK match it bit for bit on 5,000 golden vectors, and CI checks that they reproduce.

## [02:05 – 02:45] Liquidation

**On screen:** `liquidate_handler`: highlight the health check, the `pm_amm::cpi::swap` call with `new_with_signer`, `custody_usdc.reload()`, and the `waterfall`. Then the explorer transaction with its inner instructions.

**Say:**
> Liquidation is permissionless. After accrue, if debt is above the liquidation value, or the market is in its forced-close window, anyone can call it.
> The custody PDA signs a pm-AMM swap and sells the collateral into the same pool. We don't trust any input for the proceeds; we measure the change in the custody's USDC balance.
> Then a waterfall: the caller's incentive, three percent or half a percent at maturity, then the debt, then the remainder back to the borrower. If collateral runs out before the debt is paid, the reserve absorbs the loss first, then lenders.
> Here's the devnet transaction: our program, then pm-AMM's swap inside it, then the transfers.

## [02:45 – 03:10] Lifecycle and why loans end early

**On screen:** `Listing::phase` in `state.rs`. Then `local-lifecycle.json` steps E20 to E24.

**Say:**
> Every listing has four phases: borrow open, borrow closed, forced close, ended.
> pm-AMM's swap reverts at expiry, and its markets are resolved by hand. So a loan that outlived its market would depend on a human. Monvex closes every loan while the pool still trades.
> If something does slip past expiry, settle-resolved claims the winnings through pm-AMM and pays down the debt. Our local lifecycle test exercises all of it against the real pm-AMM binary: 30 of 30 steps.

## [03:10 – 03:30] Risk, honestly

**On screen:** `risk-sim/results/montecarlo.md` tables, then `RISKS.md`.

**Say:**
> Under pm-AMM's own price model, the Monte Carlo shows zero bad debt. The real risk is sudden news jumps. With one moderate jump a day, the default parameters lose on about two and a half percent of positions, and the proposed mainnet parameters cut that to 0.1 to 0.4 percent.
> This build is unaudited, on devnet, has no parameter timelock yet, and inherits pm-AMM's own risks. All of that is written down in RISKS dot md.
> Thanks for watching.

---

## Checklist

- [ ] Code shown matches the current `main` branch (line numbers move; use search).
- [ ] Test output recorded from a real run, not mocked.
- [ ] The explorer transaction shows pm-AMM's swap as an inner instruction of `pm_credit`.
- [ ] Every number matches the evidence files.
