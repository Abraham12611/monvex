# Hackathon brief (as it applies to Averon)

Source: https://hackathons.solana.com/hackathons/perps-and-prediction-markets (read Mon 7 Dec 2026).

## Prizes

| Prize | Amount | Judged by | Averon target |
|---|---|---|---|
| Main track | $50,000 over 6 places ($9,900 → $7,100) | Solana Foundation | **Primary** |
| Best use of the pm-AMM by PREDICT | $1,000 investment + help raising up to $25k on Backable | Spark / PREDICT | Secondary, only if pm-AMM is core (mirror markets, see D-A05) |
| OrbitFlare / Helius RPC | Free RPC plans | n/a | Use Helius for mainnet RPC |

## Main-track judging

The page asks one question: could this be a real product people will actually use? Judges look for:

| Criterion | How Averon answers it |
|---|---|
| A real user and problem | Prediction traders on Solana pay different prices for the same event on different venues and cannot see it without checking each app. |
| Working end-to-end demo | Search an event → size-aware quotes from every venue → trade on the best venue from your wallet → position shows up. Live on mainnet with small sizes. |
| Why it belongs on Solana | Every venue we route to settles on Solana, so one wallet holds every position and no bridging is needed. pm-AMM quotes are exact and computed from on-chain state. |
| Quality of execution | One wedge done well: best price for an exact size, honest fees, rules-diff warning. |

"Aggregators and routers" is listed by name under "What to build". The page also says "pick one wedge and make it excellent".

## pm-AMM bounty criteria (if we enter)

Traction (largest weight: users, trades, volume, fees on pm-AMM), why pm-AMM, narrative, depth of integration, product today, standalone potential. Eligibility: pm-AMM must be a core part of the product, not a side feature. A plain "pm-AMM is one of five venues" does not clear that bar; mirror markets (D-A05) might.

## Rules that constrain us

- **One submission per team.** Monvex is already our team's submission (R-01).
- Work must be built during the hackathon. Open-source components are fine if credited.
- Include at least one link: GitHub, live demo or video.
- Edits allowed until close.

## Timeline

| When (CET) | What |
|---|---|
| Mon 7 Dec ~11:00 | Plan done, build starts |
| Tue 8 Dec 21:00 | Our own submit deadline (1 h buffer) |
| Tue 8 Dec 22:00 | Submissions close |
| to 15 Dec | Judging |
