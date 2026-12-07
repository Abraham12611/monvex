# Averon

**The best price for your exact size, on every Solana prediction market.**

Live app: https://averon-eight.vercel.app

The same Polymarket contract trades on two Solana venues, **Pascal** (a Solana order book) and **Jupiter Predict** (Polymarket's book from a Solana wallet), at different all-in prices. Averon walks both live order books for the exact amount you type, applies each venue's fee formula, and shows where that amount buys the most contracts. It also creates **pm-AMM mirror markets** so every matched market has an on-chain price that can be traded in one atomic transaction (devnet).

## What works today

| Feature | Status |
|---|---|
| 240 matched markets, joined by Polymarket condition id (from 4,832 open overlaps across 63,674 Jupiter and 5,201 Pascal markets) | Live |
| Live order books from Jupiter and Pascal, read in the browser | Live, refreshed every 12 s |
| Size-aware quotes with fees: contracts, all-in average price, fees in $, price impact, partial fills | Live |
| Best venue plus "the same contracts on X would cost $Y more" | Live |
| Polymarket direct as an off-Solana reference row | Live |
| Deep links to trade on Pascal and Jupiter | Live |
| pm-AMM mirror markets on devnet, quoted with the closed-form pm-AMM math and tradeable in-app (demo wallet + test USDC faucet) | Devnet |
| Portfolio of mirror positions | Devnet |

Example from the live app (Mon 7 Dec 2026): $100 of YES on "Next French Presidential Election · David Lisnard" buys 283 contracts on Pascal ($1.29 fees) and 274 on Jupiter ($5.01 fees). On a 4¢ market, Jupiter's deeper book wins instead, and the gap grows with size: Pascal would cost $0.84 more at $10 and $135 more at $1,000.

## How it works

1. **Matching** (`scripts/build-catalog.mjs`). Jupiter markets expose Polymarket's `conditionId`; Pascal markets reference the same `condition_id` and settle to Polymarket's resolution. Averon joins on that id only, never on titles, so a match is always the same contract. Fee schedules come from Polymarket's Gamma API.
2. **Quotes** (`web/src/core/quote.ts`). Each ask ladder is walked with a USD budget that must cover price plus fee:
   - Pascal: `taker_fee_rate · p(1−p)` per contract (2%).
   - Polymarket: `rate · (p(1−p))^exponent` per contract when the market has fees enabled.
   - Jupiter: Polymarket's fee plus a 2% builder fee on trade value, rounded up to the cent.
   - Jupiter's book is YES/NO bids; buying YES fills against NO bids at `1 − p`. Pascal's NO side fills against long bids at `1 − b`.
3. **pm-AMM** (`web/src/core/pmamm.ts`). Price `P = Φ((y − x)/L_eff)` with `L_eff = L₀·√(T − t)`; reserves are rescaled from the last accrual; a buy mints a YES+NO pair per USDC and solves the invariant for the side kept; 2% fee on the USDC leg. Mirror trades carry an SPL memo `averon:v1:<market>:<side>` for attribution.

## Why pm-AMM for mirrors

A mirror needs to quote all the time without a market maker online. Order books need makers; constant-product pools lose almost everything to arbitrage at expiry; LMSR needs a fixed subsidy that is lost fastest at 50%. The dynamic pm-AMM loses value to arbitrage at a uniform, predictable rate over the market's life, with LPs keeping about half in expectation, so seeding many small pools has a known cost. Its price is a closed-form function of on-chain state, which is exactly what a router needs to compare against books.

## Run it

```bash
cd averon/web
npm install
npm test            # quote engine: 16 tests
npm run dev
node ../scripts/build-catalog.mjs 240        # rescan venues (keyless, ~7 min at Jupiter's 0.5 req/s)
node scripts/create-mirror.mjs auto --n 3 --seed 100   # needs averon/keys/averon-operator.json funded on devnet
node ../scripts/merge-mirrors.mjs
```

Vercel env (optional): `AVERON_FAUCET_KEYPAIR` (devnet faucet wallet for SOL and backup test USDC drips).

## Limits

- No in-app mainnet trading: we had no mainnet budget to test fills, so mainnet venues are quotes plus deep links.
- DFlow (tokenized Kalshi) is not included: its production API needs a key and its dev host no longer resolves.
- Mirror markets are on devnet and resolved by the Averon operator following Polymarket's result.
- Quotes are only as fresh as the venue APIs (Pascal up to 1 s old; Jupiter keyless 0.5 req/s per browser).
- Prediction markets are restricted in some regions. Jupiter rejects buys from the US, South Korea and Australia; each venue applies its own rules.

## Built during the hackathon

Everything in this folder. Third-party pieces: `@pm-amm/sdk` (MIT), Jupiter Prediction API, Pascal read API, Polymarket Gamma API. Art generated with fal (Recraft V4.1 Pro, GPT Image 2.6 Sunburst, Nano Banana 2.1).

Plan, decisions and progress: [`plan/`](plan/README.md). Video scripts: [`docs/video-scripts/`](docs/video-scripts/). Pitch deck: [`docs/pitch-slides/`](docs/pitch-slides/README.md) (live at https://averon-eight.vercel.app/pitch/index.html).
