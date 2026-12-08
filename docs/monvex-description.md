# Monvex: project description

## Short Description (one liner)

Borrow USDC against your pm-AMM prediction-market positions on Solana and keep your bet: the same on-chain pool that prices your YES/NO tokens liquidates them, and every loan closes before its market ends.

## Full description

**The problem.** A prediction-market position is dead capital until the market resolves. If you need cash before then, your only option is to sell, which means giving up the view you hold. On Ethereum, at least five funded teams lend against Polymarket positions, so the demand is proven. But Polymarket's order book is off-chain, so those lenders depend on signed prices and run their own liquidation engines. On Solana, nobody lends against outcome tokens at all.

**What Monvex does.** Monvex is a lending protocol for YES and NO tokens from pm-AMM, the prediction-market AMM by PREDICT that is live on Solana.

- **Borrowers** deposit outcome tokens and borrow USDC in one transaction. They keep their exposure, and they can repay at any time to get their tokens back. If they were right, they still collect the win.
- **Lenders** supply USDC to a shared pool and earn the interest borrowers pay. 10% of that interest goes to an insurance reserve, which absorbs bad debt before lenders do.
- **Anyone** can close an unhealthy position. Monvex sells the collateral into the same pm-AMM pool inside the transaction, pays the caller a 3% incentive, repays the debt and returns the rest to the borrower.

**Three design choices.**

1. **The pool that prices the collateral is the pool that liquidates it.** A pm-AMM sale has a closed form, so Monvex values collateral at a provable lower bound of what selling it into the pool would return right now, `c · Φ(z − c/L_eff) · (1 − fee)`. There is no oracle and no off-chain price.
2. **Every loan ends before its market does.** Borrowing closes a day before the market ends, and open loans are closed hours before the end while the pool still trades. A slow or disputed resolution can never leave lenders holding bad debt.
3. **Borrowing power follows a schedule you can see.** The safety buffer comes from the pm-AMM's own volatility model, `φ(Φ⁻¹(P)) · √(horizon/τ)`, so it grows on a known schedule as expiry nears. Before you borrow, the app shows a chart of your borrowing power over time. For each position it shows the liquidation price and the date when time alone, with no price move, would push the position to its limit.

**What works today (Solana devnet).**

- A live app with a one-click demo wallet and test funds. You can buy YES or NO, then deposit, borrow, repay, withdraw and close.
- A lending pool with supply and withdraw.
- A liquidation board, a risk calculator that runs the program's own math, and a keeper running on GitHub Actions.
- Four listed markets.
- Devnet evidence, 19 of 19 steps passed:
  - An over-limit borrow was refused, and so was a liquidation of a healthy position.
  - After three price shocks, a borrower at 95% of the limit was liquidated through pm-AMM. The liquidation sold 174.78 YES for 61.41 USDC, paid 1.84 USDC to the liquidator, repaid 46.92 USDC of debt and returned 12.65 USDC to the borrower, with zero bad debt.
- Local tests against the real pm-AMM program passed 30 of 30 lifecycle steps, including the forced close at maturity and settlement after resolution.

**Why it can be trusted.**

- The risk engine has three implementations: the Rust program, the TypeScript app and a Python reference model. They match bit for bit on 5,000 test cases.
- We published a Monte Carlo study of bad-debt risk. It shows no bad debt under pm-AMM price dynamics alone. It also measures the remaining risk, large news jumps, instead of hiding it.
- The program is unaudited and runs on devnet with caps, and the app says so on every page.

**Depth of the pm-AMM integration.** pm-AMM is the core of Monvex, not a side feature. Monvex calls into pm-AMM in four ways:

- It refreshes pm-AMM's accrual inside every valuation.
- It reads the market's reserves and liquidity to compute price, price impact and the stress buffer.
- It liquidates through a pm-AMM swap, signed by a separate on-chain account (a PDA) for each position.
- It settles resolved markets through pm-AMM's claim instruction.

pm-AMM's 2% fee is priced into every collateral valuation.

**Why pm-AMM, and why Solana.**

- An order book can't be read or executed by a program, so lenders end up trusting signed prices and a central liquidator.
- Constant-product pools and LMSR have no volatility model that accounts for time to expiry.
- Parimutuel positions aren't tradeable tokens, so there is nothing to lend against.
- pm-AMM gives a closed-form exit value, a built-in volatility model and liquidity that decays on a known schedule.
- On Solana, refreshing the pool, valuing the collateral, lending and paying out all happen atomically in one cheap transaction, and positions are plain SPL tokens.

**Built during the hackathon.** Everything in the repository: the Anchor program, the risk engine, the TypeScript SDK, the web app, the keeper, the Monte Carlo study and the evidence. pm-AMM (program, SDK and IDL) is a third-party MIT dependency and is credited.

**Next.**

- An audit, a multisig and a parameter timelock.
- Mainnet with the conservative parameters from the Monte Carlo study.
- More collateral types, such as tokenized Kalshi markets.
- One-click leveraged entry.

**Links**

- Live app (devnet): https://monvex-two.vercel.app
- Repository: https://github.com/Abraham12611/monvex
- Program (devnet): `4LFeZaPt9HTiMHTCmbwE9D1K6RmuTP32Bsr4Cx6um44f`
