# Competitive landscape

Prediction-market aggregators already exist. Averon has to win on a narrow wedge, not on "we aggregate".

| Product | Venues | Custody | Routing | Notes |
|---|---|---|---|---|
| **Worm** (Solana) | Polymarket, Kalshi, Hyperliquid, BetDEX, own Solana book | Worm account / vault balance | Best price after fees, single venue per order, never split; shows each venue's shares and avg price for your amount | Up to 5x leverage; 1% open/close fee. Closest competitor. |
| **FORS** (Solana) | Polymarket, Kalshi | Non-custodial (claims) | Smart order routing, can split across venues | Analytics, copy trading |
| **PredictStack** | Polymarket, Kalshi, Hyperliquid, Myriad, Limitless, Predict | Account (wallet, Google, email) | Best price, splits if one book can't fill | Paper trading |
| **Agg by Snag** (API) | Polymarket, Kalshi, Limitless, Myriad, Predict, Hyperliquid | Managed balance per user; bridges between chains | Quote → fill, async | B2B API via Portal |
| Jupiter Predict | Polymarket (+ Forecast) | Wallet | One venue | The default storefront on Solana |

## Where Averon is different

1. **Solana-settled venues only, straight from your wallet.** No Averon balance, no bridge, no custody. Positions are in the user's wallet or in the venue's own account for that wallet. Worm, PredictStack and Agg hold a balance or bridge between chains.
2. **Size-aware, fee-honest quotes as the headline.** For an exact amount, show contracts received, average price and fee per venue, including the venue's own fee formula (Polymarket ×2 on Jupiter, Pascal 2%·p(1−p), pm-AMM 2% USDC leg). Worm does this inside a settings panel; Averon makes it the main screen.
3. **Rules diff.** For every matched event, show where resolution differs (source, time, edge cases). None of the competitors we found surface this, and it is the main way a "cheaper" price is actually a different bet.
4. **pm-AMM mirror markets.** Averon lists an always-on pm-AMM pool for matched events, so routing has an atomic on-chain venue even when books are thin. The pm-AMM's uniform LP loss makes seeding many small pools affordable and predictable.

## What we are not doing

Leverage, copy trading, managed balances, bridging, non-Solana execution, our own order book.
