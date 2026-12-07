# Research brief: prediction venues that settle on Solana

Checked Mon 7 Dec 2026. Every claim here should be re-checked in the Phase 0 spikes before code depends on it.

## Venues

| Venue | What it is | Market model | Taker fee | Programmatic access | Trading constraints | Averon v1 role |
|---|---|---|---|---|---|---|
| **Jupiter Predict** (Polymarket markets) | Jupiter's prediction app; most markets are Polymarket's, filled by Jupiter's keeper network | Order book (Polymarket) | 2× the Polymarket fee (Polymarket: 0.04–0.07 × p(1−p) by category) | REST `https://api.jup.ag/prediction/v1`: `/events`, `/markets/{id}`, `/orderbook/{id}`, `POST /orders` (unsigned tx), `POST /execute`, `/positions`, claim. Keyless 0.5 req/s; API key from Jupiter Portal | Min order $5. Buys from US, South Korea and Australia IPs rejected (`unsupported_region`). Async fill (order → keeper fill). Kalshi provider is legacy (`kalshi_buys_disabled`) | Quote + **execute** |
| **Jupiter Forecast** (provider `bisonfi`) | Jupiter's native 5- and 15-minute BTC and SPCX up/down rounds | Each side is a Token-2022 mint | No trading fee | Prediction API, or plain token swaps through the Jupiter Swap API | Short-lived rounds; little overlap with other venues' events | Quote + execute (stretch) |
| **DFlow** (tokenized Kalshi) | All Kalshi markets as SPL (Token-2022) outcome tokens, filled by LPs through "Concurrent Liquidity Programs" | RFQ / LP fills against Kalshi liquidity | Kalshi fee (expected-earnings based, highest near 50¢) | Metadata API `prediction-markets-api.dflow.net/api/v1` (dev host `dev-…`, no key, rate-limited); Trade API `/order` + `/order-status` (async, multi-transaction); `dflow-sdk` on npm | **Proof KYC** (Stripe Identity) required to buy or sell; builders must also enforce geoblocking; Kalshi clearing closed Thu 03:00–05:00 ET; prod needs an API key from `pond.dflow.net/build/api-key` | Quote; execute only for Proof-verified wallets (link out to Proof) |
| **Pascal** | Non-custodial Solana exchange; collateral in a Solana program, off-chain matching engine settles on-chain | Central limit order book | 2% × p(1−p); makers get 25% back | Read API `https://data.pascal.trade` (unauthenticated), Write API `https://trade.pascal.trade` (signed orders), WebSockets | Deposit into the Pascal program first, then signed orders | Quote; execute is stretch |
| **pm-AMM** (PREDICT) | Paradigm's pm-AMM on Solana. Live on **mainnet and devnet**, same program ID `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` | AMM, closed-form price; dynamic liquidity decays as √(T−t) | 2% on the USDC leg (50% protocol, 50% market creator) | `@pm-amm/sdk` (we already use 0.2.0 in Monvex): reads, instruction builders, pricing math without chain calls. Anyone can create a market | Permissionless, atomic, synchronous swaps | Quote + **execute**; Averon creates mirror markets (D-A05) |
| Triad | Solana pool-based markets | Shared pool (parimutuel-like) | 5% on buys/sells between $0.10–$0.90 | Not researched yet | Payout depends on final pool split, not entry price | Out of scope v1 (price is not comparable) |
| Polymarket direct | Polygon order book | Order book | 0.04–0.07 × p(1−p) | Public CLOB/Gamma APIs | Off Solana, needs bridging | Reference price only (shows what Jupiter adds) |

Sources: docs.jup.ag/user-docs/trade/predict; developers.jup.ag/docs/prediction; dflow-sdk.vercel.app; pond.dflow.net (Proof docs); helius-labs/core-ai DFlow skill; docs.pascal.trade; predict-pm-amm.dev; jumpbit.io "Best Solana prediction markets (Oct 2026)".

## Market data points

- Kalshi tokenized markets went live on Solana via Jupiter and DFlow on 1 Dec 2025. DFlow did $22.4M of volume by mid-Jan 2026, 98% through Phantom (stepdata.substack.com, Jan 2026).
- Jupiter added Polymarket markets in Feb 2026 (The Block).
- DefiLlama shows DFlow deposits falling from $2.23M (Mar) to under $1,000 (Oct 2026) (solanateams.com, Oct 2026). Distribution through one wallet switches on and off quickly.
- Jupiter Predict: roughly $12k–$138k a day in late Aug 2026 (same source).

## What this means for Averon

1. **Overlap is real but narrow.** The same crypto-price and big political/sports events appear on Polymarket (via Jupiter), Kalshi (via DFlow) and sometimes Pascal. Most long-tail events exist on one venue only. Averon's catalog is **matched events only**.
2. **Execution is uneven.** pm-AMM is atomic and permissionless. Jupiter is permissionless but async and geofenced. DFlow needs KYC. Pascal needs a deposit. v1 executes on pm-AMM and Jupiter, quotes everything.
3. **pm-AMM can fill the overlap gap.** Because anyone can create a pm-AMM market, Averon can list a pm-AMM mirror of each matched event, so every matched event has at least one atomic, always-on venue. That is also our pm-AMM story (D-A05).
4. **Resolution rules differ.** A Polymarket "BTC above $100k" market and a Kalshi one can use different price sources and times. Comparing prices without comparing rules misleads users. Averon shows a rules diff on every matched event.
5. **Region and KYC rules are the venues' to set, not ours to bypass.** Averon must not proxy order building through servers in another region to get around a geoblock (see `02-architecture/06-security-and-compliance.md`).
