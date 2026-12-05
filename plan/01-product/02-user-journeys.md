# User journeys

Each journey lists steps, what the program does, and the failure/refusal paths. IDs (J-xx) are referenced by tests and the demo script.

## J-01 Judge, first minute (devnet, burner wallet)

Goal: from landing to a live borrow in under 60 seconds.

1. Open the app. Banner: "Devnet demo. Test money only."
2. App creates a **burner wallet** in the browser and funds it via the pm-AMM faucet (1,000 mUSDC, a little SOL). Wallet chip shows address and balances. (Option: connect Phantom instead.)
3. Click **Markets**, pick a listed market (for example "SOL above X by Friday").
4. Panel "Step 1: Get a position": enter 50 USDC, click Buy YES. App calls the pm-AMM `swap` (USDC to YES). Shows tokens received.
5. Panel "Step 2: Borrow": slider shows borrow limit, liquidation price, runway chart. Click **Borrow**.
6. One transaction runs: `accrue` (pm-AMM) then `deposit_collateral` then `borrow`. Toast with explorer link.
7. Position page shows health, debt, interest, runway ("margin call in about 3 days if price stays").
8. Click **Repay all and withdraw**. Done.

Refusals shown: asking above the limit is clamped by the slider and refused by the program (`ExceedsBorrowLimit`).

## J-02 Holder borrows against a long-dated position

Preconditions: user holds YES tokens of a listed market; listing is `Active`; time to expiry is above `borrow_cutoff`.

1. Select market and side. Enter collateral amount (or max).
2. App fetches fresh accounts, builds a transaction: `[pm_amm.accrue, pm_credit.deposit_collateral, pm_credit.borrow]`.
3. Program checks: listing active, not past cutoff, market not resolved, `last_accrual_ts == now`, collateral within depth cap, debt within listing and global caps, health after borrow above 1.
4. USDC moves from pool to user. Position debt accrues interest.
5. User may later: add collateral, repay partially, withdraw excess collateral (only if health after withdrawal stays above 1), or close.

Alternative flows: first-time users get custody accounts created (rent paid by user, refunded on close). If market price moved against the borrower between quote and send, the transaction fails with a clear message and the UI re-quotes.

## J-03 Lender supplies USDC

1. Earn page shows pool utilization, borrow APR, supply APY, insurance fund balance, bad debt written off (should be zero).
2. Enter amount, click Supply. Program mints **share tokens** at the current exchange rate (SPL token, transferable).
3. Withdraw burns shares for USDC at the current rate, limited by available cash. If utilization is high, the UI shows when liquidity is expected back (maturity schedule of open loans).

Refusals: supply above pool cap (devnet cap shown); withdraw above available cash.

## J-04 Price moves against the borrower, a liquidation happens

1. Market price falls (in the demo, a "whale" bot sells; in real life, news).
2. Position health drops below 1. Position page turns amber, then red; the Liquidations board lists it.
3. The **keeper** (or any user clicking Liquidate) sends `liquidate`:
   - program accrues interest, re-checks health from fresh state,
   - sells the collateral into the pm-AMM via CPI,
   - repays debt, pays the liquidator bonus, returns the remainder to the borrower.
4. Position shows "Liquidated" with the full waterfall (proceeds, debt, bonus, returned) and tx links.

Refusals: liquidating a healthy position fails (`PositionHealthy`); stale accrual fails (`StaleMarketState`).

## J-05 Time passes, borrowing power decays, maturity close

1. A 7-day market. Day 1 limit is, say, 45% of exit value. By day 5 the schedule has cut it to 25%.
2. Position page shows the **runway**: a chart of the borrow limit against time at constant price, with the current debt as a horizontal line. The date they cross is the "margin call date".
3. At `borrow_cutoff`, new borrowing is refused (`BorrowWindowClosed`).
4. At `force_close`, anyone may close the position. Collateral is sold, debt repaid, remainder returned. **No penalty bonus** at maturity close (only a small keeper tip).

This is the product's signature flow; it must be in the video.

## J-06 Market resolves while a position is still open (edge case)

Only possible if liquidation and force close both failed (for example, pool too thin to absorb the sale).
1. After resolution, anyone calls `settle_resolved`.
2. Program calls pm-AMM `claim_winnings` for that position's custody account. Winning tokens pay 1 USDC each, losing tokens pay 0.
3. Proceeds repay debt; shortfall is bad debt (insurance, then lenders); remainder to borrower.

This path exists for completeness; the design goal is that it is rare, and the evidence run exercises it once on devnet.

## J-07 Admin lists a market

1. Admin submits `list_market(pm_amm_market)`. Program verifies the market account belongs to the pm-AMM program, is a binary market, is unresolved, has at least `min_life` remaining, and records mints and `end_ts`.
2. Listing starts `Pending`. After the timelock it can be set `Active` with caps.
3. Guardian can set `WindDown` at any time (new borrowing off, force close allowed).

## J-08 Boost (stretch)

1. User picks market and side, enters margin (own USDC) and a target (1.5x or 2x).
2. One instruction: pool lends the extra USDC, swaps total USDC for tokens through pm-AMM, holds tokens as collateral, checks health. If health fails, the whole transaction fails (no partial state).
3. Position page shows effective exposure and the price at which liquidation triggers.

## J-09 Keeper operator

1. Run `apps/keeper` with a funded key.
2. Each loop: poke markets, scan positions, liquidate unhealthy, force close matured, log decisions.
3. Dashboard (Liquidations page) shows keeper heartbeat so judges see it is alive.

## Demo-only controls (devnet, clearly labelled)

- **Faucet**: tops up mUSDC and SOL.
- **Chaos panel**: a server-held "whale" key trades the demo market to push price up or down by a chosen amount. Used to trigger J-04 on demand. Labelled "test tooling, devnet only"; never shipped to mainnet builds.
- **Fast market**: a short-life market (about 2 hours) with small cutoff and force-close windows, so judges can see J-05 inside a session.
