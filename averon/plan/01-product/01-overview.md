# Product overview

## One line

Averon shows what your exact amount buys on every Solana prediction venue for the same event, after fees, and trades on the best one from your wallet.

## Problem

- The same event trades on several venues that settle on Solana: Polymarket markets through Jupiter, Kalshi markets through DFlow, Pascal's order book, and pm-AMM pools.
- Prices and fees differ. Jupiter charges twice Polymarket's fee; Pascal charges 2%·p(1−p); pm-AMM charges 2% on the USDC leg; Kalshi's fee peaks near 50¢. Depth differs too, so the cheapest venue for $10 is often not the cheapest for $500.
- Checking means opening four apps and doing the fee math by hand. Nobody does, so traders overpay.
- Worse, two "identical" markets can resolve differently (price source, time, edge cases). A cheaper price is sometimes a different bet.

## Users

1. **Active prediction traders on Solana** (Jupiter Predict, Phantom/DFlow users) who trade crypto-price and headline events several times a week. They care about price and speed.
2. **Size traders** ($500+) who move books. They care about depth and splits.
3. **Builders and analysts** who want a cross-venue price feed (later: API).

## What Averon does (v1)

1. **Matched events catalog.** Events listed on two or more venues, with each venue's market linked and a rules diff.
2. **Size-aware quotes.** Enter an amount and side. For each venue: contracts you get, average price, fee in dollars, price impact, min/max size, and whether you can trade it (region, KYC, deposit). Best venue highlighted, with savings in dollars and cents per contract against the next best.
3. **One-click trade** on pm-AMM (atomic) and Jupiter Predict (async, tracked until filled), signed in the user's wallet.
4. **Portfolio.** Positions across venues for the connected wallet, valued at the best exit price.
5. **pm-AMM mirror markets.** For matched events Averon creates a pm-AMM pool, so there is always an on-chain venue to compare with and to trade against.

## Out of scope (v1)

Leverage, our own order book, bridging, custody, copy trading, mobile app, DFlow execution for unverified wallets, Pascal execution, multi-outcome events, Triad.

## Success metrics (hackathon)

| Metric | Target by Tue 18:00 CET |
|---|---|
| Matched events live | ≥ 10, ≥ 3 with three venues |
| Real mainnet trades routed through Averon | ≥ 25 from ≥ 10 wallets |
| Average saving shown vs worst venue (on $50 orders) | Report the real number, whatever it is |
| pm-AMM mirror markets | 3, with real trades on each |
| Judge path | Under 90 s from landing to a filled trade |

## Why now, why Solana

Kalshi (Dec 2025) and Polymarket (Feb 2026) both arrived on Solana as tokens or wallet-native orders, and pm-AMM went live on mainnet. For the first time the main venues settle on one chain, so a router can compare and execute without bridges or accounts.
