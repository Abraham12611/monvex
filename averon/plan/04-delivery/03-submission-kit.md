# Submission kit (draft)

## Name and tagline

**Averon**: the best price for your exact size, on every Solana prediction market.

## Short description (≤ 280 chars)

Averon compares what your exact amount buys on Jupiter (Polymarket), DFlow (Kalshi), Pascal and pm-AMM for the same event, after fees and depth, flags markets that resolve differently, and trades on the best venue from your wallet.

## Long description outline

1. Problem: same event, several Solana venues, different fees and depth, different rules.
2. What it does: matched events, size-aware quotes, rules diff, one-click trade, portfolio.
3. Why Solana: every venue settles on Solana, one wallet, no bridges; pm-AMM quotes are exact from on-chain state.
4. pm-AMM: mirror markets give every matched event an atomic venue; why pm-AMM fits (uniform LP loss) vs CPMM/LMSR/order book.
5. Evidence: matched events count, routed trades, wallets, volume, median quote error, savings vs worst venue, mirror-market fees.
6. Built during the hackathon: everything in the `averon` repo (state what is open source: `@pm-amm/sdk`, venue APIs).
7. Limits: quote-only venues, operator-resolved mirrors, beta APIs, regions.

## Links

- Live app: `https://averon-<x>.vercel.app` (set at P0.3)
- Repo: `https://github.com/Abraham12611/averon`
- Video: (P4.4)

## Video outline (2:30)

| Time | Shot | Line |
|---|---|---|
| 0:00 | Two apps side by side, same event, different prices | "Same bet, two prices. Which one's cheaper for $200? You'd have to do the fee math." |
| 0:15 | Averon event page, type $200 | "Averon does it for your exact size, on every venue that settles on Solana." |
| 0:40 | Rules diff chip | "And it tells you when the 'same' market is actually a different bet." |
| 1:00 | Trade on best venue, toast, explorer | "Trade from your own wallet. No Averon balance, no bridge." |
| 1:30 | Mirror market row | "Every matched event also gets a pm-AMM pool, so there's always an on-chain price." |
| 1:50 | Stats panel | real numbers |
| 2:15 | Close | "Averon. Compare before you trade." |

## Checklist

- [ ] Q1 eligibility confirmed in writing
- [ ] Every number in the text matches `evidence/stats.json`
- [ ] Repo public, README with run steps and credits
- [ ] Video public/unlisted, works logged out
- [ ] "What was built during the hackathon" stated
