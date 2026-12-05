# Competitive landscape

Purpose: answer "who else does this" honestly, and show where we differ.

## A. Direct comparables: credit on prediction positions (all EVM, none Solana)

| Project | Venue | Mechanism | Liquidation | What we do differently |
|---|---|---|---|---|
| Gondor | Polymarket (Polygon), Morpho vaults | Borrow up to 50% LTV on curated markets; liq threshold ~77% | **Centralized engine**; hedges by buying opposite outcome then merging | Liquidation is a permissionless on-chain swap into the same pool; no off-chain book |
| Lattica | Polymarket (+ HIP-4 planned) | Borrow + up to 10x leverage; risk engine quotes a premium that rises toward resolution | Seize margin, sell into venue book | Our time-aware haircut is derived on-chain from the AMM's own volatility term |
| Varla | Polymarket positions | Cross-margin, tiered LTV 50-80%, min(spot, TWAP), 10% interest to reserve | Permissionless, "merge-assisted" | Same ideas (EMA reference, reserve), but Solana and an on-chain AMM exit |
| Positions | Polymarket | One shared basket, cross-margin | n/a | Out of our scope |
| PredMart | Polymarket on Base | 4x margin, ERC-4626 pool | Oracle-signed prices from the off-chain book | We need no signed price feed |
| Amplifi | Polymarket | 10x via TEE wallets | TEE sells positions | We are non-custodial program logic only |

Takeaway: the demand is validated by funded teams. The gap is **Solana-native, on-chain-priced, on-chain-liquidated** credit.

## B. Solana neighbours (not competitors today, may become ones)

| Project | What it is | Relation to us |
|---|---|---|
| Jupiter Forecast | Native Solana prediction market (15-minute crypto markets, order-book makers, token per market) | A future collateral source; not pm-AMM |
| World (Phantom wallet) | Non-custodial prediction protocol, Chainlink-settled, CASH stablecoin | Possible future collateral |
| Pascal | Pro prediction exchange, off-chain matching | n/a |
| DFlow / Kalshi tokens | Kalshi positions as SPL tokens | Most likely first extension after pm-AMM; needs a different exit path (their CLP, not an AMM) |
| Drift BET | Prediction markets inside Drift | **Dead** since the 1 Apr 2026 exploit; not in the relaunch |
| Foresight (hackathon repo) | Vault: DFlow tokens + Kamino yield; lists collateral use as a next step | Indicates others may attempt this; our edge is depth and the risk engine |
| Kamino / Jupiter Lend | General lending | Do not list outcome tokens; their risk models are not time-aware |

## C. Why not just use Kamino/Jupiter Lend?

They price collateral from external oracle feeds. Outcome tokens have no external price feed, they expire, and their exit liquidity vanishes by design near expiry. A generic lender cannot represent "this collateral's borrowing power falls to zero on a known date" or "the exit venue is the AMM itself".

## D. What would make a judge say "this already exists"

- If they know Gondor/Lattica: our answer is "on Solana, on-chain, no centralized liquidation, time-aware by construction, open source".
- If they ask "why not Kamino": the paragraph above.
- If they ask "who is the user": holders of long-dated positions (weeks to months) who would otherwise sell; plus traders who want 1.5-2x exposure via Boost (stretch).

## E. Positioning (use verbatim)

> **Borrow against your prediction. Keep your position.**
> The only lender that knows your collateral has an expiry date, and sells it into the very pool that priced it.

Do **not** pitch it as "Aave for prediction markets". It underplays the expiry-aware risk engine, which is the product.
