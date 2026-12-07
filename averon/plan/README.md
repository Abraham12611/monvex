# Averon: plan

Averon is a best-price router for prediction markets that settle on Solana. You type an amount, and Averon shows what that exact amount buys on every venue listing the same event, after fees and depth, then trades on the best one from your own wallet. It also flags when two venues resolve the "same" event differently.

Built for the Solana "Perps and Prediction Markets" hackathon (submissions close **Tue 8 Dec, 16:00 ET = 22:00 CET**). Concept source: "Capitola" (a prediction-market meta-aggregator), renamed Averon by the user.

## How to use this folder

| Folder | What is in it |
|---|---|
| `00-context/` | Hackathon brief, research on venues, competitors, decisions log |
| `01-product/` | What Averon is, user journeys, pages and brand |
| `02-architecture/` | System design, venue adapters, event matching, routing math, pm-AMM mirror markets, security and compliance |
| `03-tech/` | Stack, repo layout, environments, wallets, testing |
| `04-delivery/` | Build plan with gates, risk register, submission kit, **progress tracker** |

Start with `01-product/01-overview.md`, then `04-delivery/01-build-plan.md`. Track work in `04-delivery/04-progress-tracker.md`.

## Status

Planning done (Mon 7 Dec). Open questions that block the build are listed in `00-context/04-decisions-log.md` under "Open questions" (eligibility, mainnet budget, API keys).

## Relationship to Monvex

Averon is a separate product with its own code (`averon/`), its own Solana wallet, its own Vercel project and, before submission, its own public GitHub repo. It shares no on-chain accounts with Monvex. The hackathon allows **one submission per team**, so Averon must be submitted by a different team than Monvex, or the organizers must confirm otherwise (risk R-01).
