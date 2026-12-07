# Monvex: submission kit (ready to paste)

Links
- Live app (devnet): https://monvex-two.vercel.app
- Repo: https://github.com/Abraham12611/monvex
- Program (devnet): `4LFeZaPt9HTiMHTCmbwE9D1K6RmuTP32Bsr4Cx6um44f` · https://explorer.solana.com/address/4LFeZaPt9HTiMHTCmbwE9D1K6RmuTP32Bsr4Cx6um44f?cluster=devnet
- Evidence: `evidence/devnet-evidence.json` (19/19 on devnet), `evidence/local-lifecycle.json` (30/30 local with the real pm-AMM binary)
- Risk: `RISKS.md`, `risk-sim/results/montecarlo.md`

## Title
Monvex: borrow against your prediction, keep your position

## One-liner
Borrow USDC against YES/NO tokens of pm-AMM prediction markets. The same on-chain pool prices the collateral and liquidates it, and every loan closes before its market does.

## Description (long form)
**Problem.** A prediction-market position is dead capital until the market resolves. To get cash you have to sell, and you give up the view you hold. On EVM, funded teams lend against Polymarket positions, but because Polymarket's book is off-chain they rely on signed prices and centralized liquidation. On Solana nobody lends against outcome tokens.

**What Monvex does.** You deposit YES or NO tokens of a pm-AMM market and borrow USDC in one transaction. You repay whenever you like to get your tokens back. If debt exceeds the liquidation value, or the market enters its forced-close window, anyone can close the position: Monvex sells the collateral into the same pm-AMM pool by CPI, repays the debt, pays the caller and returns the rest to the borrower.

**Three design choices.**
1. The pool that prices the collateral is the pool that liquidates it. pm-AMM's YES→USDC sale has a closed form, so Monvex lends against a provable lower bound of what a sale returns, `c · Φ(z − c/L_eff) · (1 − fee)`. It needs no oracle.
2. Every loan matures before its market. Borrowing closes before expiry and positions are force-closed while the pool still trades, so pm-AMM's manual resolution cannot create bad debt.
3. Borrowing power is a schedule. The stress buffer comes from pm-AMM's own volatility, `φ(Φ⁻¹(P)) · √(horizon/τ)`. The app shows each position's margin-call date, borrow cutoff and forced-close time in advance.

**What works today (devnet).** Lending pool, four listed markets, and the whole borrow flow in the browser with a one-click demo wallet and test funds: buy YES, deposit, borrow, repay, withdraw, close. There is also a liquidation board, a risk calculator that runs the program's math, and a keeper in GitHub Actions. On devnet: an over-limit borrow was refused, a healthy-position liquidation was refused, and after a price shock the liquidation sold 174.78 YES into pm-AMM for 61.41 USDC, repaid 46.92 USDC of debt and returned 12.65 USDC to the borrower. Locally, against the real pm-AMM binary, 30/30 lifecycle steps passed, including maturity close and settlement after resolution.

**Proof of correctness.** Python is the reference implementation of the integer risk engine. The Rust program and TypeScript SDK match it bit for bit on 5,000 golden vectors. The Monte Carlo shows zero bad debt under pm-AMM dynamics, and quantifies the news-jump risk honestly (2.5% of positions under the default parameters with a daily moderate jump, 0.1–0.4% under the mainnet proposal).

**Why Solana.** Accrue, value, borrow and pay out happen atomically in one transaction. Transactions are cheap enough for a keeper to refresh every minute. Positions are plain SPL tokens.

**What is new.** Everything in the repo was built during the hackathon. pm-AMM (program, SDK, IDL) is a third-party MIT dependency and is credited.

**Limits.** Unaudited. Devnet with caps. No parameter timelock in this build. Single upgrade key. Demo markets are created and resolved by the operator. Devnet uses milder stress parameters than the mainnet proposal and a 25% depth cap because demo pools are small.

## pm-AMM bounty answers (in the sponsor's order)
1. **Traction.** Report the numbers from the chain at submission time: wallets, positions, and pm-AMM swaps generated through Monvex (position buys and liquidations), with volume and fees. Exclude operator and chaos-wallet trades. Do not inflate.
2. **Why pm-AMM.**
   - An order book can't be read or executed by a program, so lenders end up relying on signed prices and a centralized liquidator.
   - LMSR and constant-product pools have no expiry-aware volatility model.
   - Parimutuel positions aren't tradeable tokens, so there is nothing to collateralize.
   - pm-AMM gives a closed-form exit value, a volatility model that turns into a time-aware haircut, and liquidity that decays on a known √(T−t) schedule.
3. **Narrative.** Prediction-market volume and open interest hit records in 2026, and positions are still dead capital. The demand is already proven on EVM; Solana has no equivalent.
4. **Depth of integration.**
   - CPI `accrue` on every valuation.
   - Market reserves and `L_0` drive the price, the impact and the stress term.
   - CPI `swap`, signed by a per-position PDA, is the liquidation path.
   - CPI `claim_winnings` settles positions on resolved markets.
   - pm-AMM's 2% fee is priced into the exit value.
5. **Product today.** Live app, evidence files and tests above.
6. **Standalone potential.**
   - Revenue from the interest spread and liquidation fees.
   - Next steps: more collateral types (DFlow/Kalshi tokens), a multisig plus timelock, an audit, and one-click leveraged entry ("Boost").

## Video scripts

Full word-for-word scripts with shot directions:
- Pitch video: [docs/video-scripts/pitch-video-script.md](video-scripts/pitch-video-script.md) (about 3 min)
- Technical video: [docs/video-scripts/technical-video-script.md](video-scripts/technical-video-script.md) (about 3.5 min)
