# Research brief (evidence behind the problem and the design)

Everything here was read during planning. URLs are the sources. Where a source could not be fully read, it says so.

## 1. Why borrowing against a prediction position is a real need

- **Positions are dead capital.** On Polymarket/Kalshi-style binaries, collateral sits idle until resolution; it does not cross-margin, net, or serve as collateral anywhere else. Source: Monaco, "The Bane of Binaries" (https://www.0xmonaco.com/research/bane-of-binaries-what-prediction-markets-are-missing.html).
- **Demand is proven on EVM.** At least six teams build credit on Polymarket positions: Gondor (raised $2.5M pre-seed; Morpho vaults; 50% max LTV, ~77% liquidation threshold; centralized liquidation engine), Lattica (Polychain-backed; risk engine "WARHORSE"; premiums rise as resolution approaches), Varla (cross-margin, tiered LTV 50-80%, min(spot, TWAP) pricing, 10% of interest to a reserve), Positions, PredMart (Base, up to 4x), Amplifi (up to 10x, TEE custody). Sources: Galaxy (https://www.galaxy.com/insights/research/prediction-markets-leverage-ai-agents-defi), project sites.
- **Investor interest.** Archetype wants "collateral efficiencies through products like lending" for prediction markets (https://www.archetype.fund/media/investing-in-2026). Variant lists "leverage" among second-order prediction-market opportunities (https://variant.fund/articles/four-categories-im-excited-about/).
- **No Solana-native equivalent found.** DFlow tokenizes Kalshi positions as SPL tokens and says they "can be borrowed, lent, used as collateral" (https://solana.com/news/dflow-prediction-markets-api), but a search found no live Solana lending market for outcome tokens. One hackathon repo (Foresight) lists "outcome tokens as Kamino collateral" as a future step (https://github.com/ChrisX101010/foresight). **Treat "none exists" as unverified; re-check before the video.**

## 2. Why the pm-AMM is the right base (and why it enables something EVM lenders cannot do)

- Paradigm's pm-AMM prices outcome tokens under *Gaussian score dynamics*: `P_t = Phi(Z_t / (sigma * sqrt(T - t)))`. The AMM's LP loss (LVR) is uniform across price and, in the dynamic form, across time. Liquidity decays as `L_t = L_0 * sqrt(T - t)`. Source: https://www.paradigm.xyz/writing/pm-amm and https://predict-pm-amm.dev.
- Gondor's liquidation is centralized because Polymarket's order book is off-chain: it must hedge by buying the opposite outcome, then merge. Source: Galaxy article above.
- On pm-AMM, the **pool is on-chain, deterministic, and both price source and exit venue**. A lender can compute exactly what a sale of the collateral returns, with no oracle and no off-chain book. That is the structural insight.
- The pm-AMM's own volatility model gives the **price diffusion**: `dP = phi(Phi^-1(P)) / sqrt(T - t) * dW`. This is a closed-form, time-aware gap-risk term for the loan-to-value schedule (see `03-risk-engine.md`).
- Known pm-AMM limits to carry: optimal for random-walk-like markets, less so for one-off jump events (Paradigm says the same); unaudited; single upgrade key; centralized resolution; multi-outcome probabilities only sum to 1 by arbitrage (https://predict-pm-amm.dev, section Limitations).

## 3. Prediction-market facts that shape risk design

- **Resolution is the dominant tail risk.** UMA token-vote disputes ($7M and $237M cases); top five UMA wallets hold ~45.6% of votes (https://arxiv.org/html/2510.15612; https://adamszymanski.xyz/problems/). In pm-AMM, resolution is manual by the market authority. **Design consequence: no Lien loan may outlive its market.** Loans are force-closed before expiry, so a bad or late resolution cannot create bad debt.
- **Liquidity thins near expiry.** Dynamic pm-AMM liquidity is `L_0 * sqrt(T - t)`, so depth shrinks by design; Lattica prices rising premiums near resolution; Gondor notes order books turn "gappy" there. **Design consequence: exit value, not spot, is the collateral value, and the borrow limit decays with time.**
- **Manipulation is cheap in thin markets** (a weather sensor warmed for ~$34k swung a Polymarket outcome; https://adamszymanski.xyz/problems/). **Design consequence: listing whitelist, depth caps, EMA-referenced price.**
- **Insider trading and integrity pressure is rising** (Congress probe, NYT flagged 80+ accounts; https://cryptonews.com.au/news/polymarket-and-kalshi-race-to-self-regulate-as-congress-targets-insider-trading-133362). **Design consequence: whitelist excludes markets whose outcome a small group can influence; disclose.**

## 4. Lending-protocol failures to design against

- **Drift, 1 Apr 2026, ~$285M.** Pre-signed durable-nonce admin approvals, a 2/5 multisig with zero timelock, a fake collateral token listed at an inflated price. Sources: Chainalysis (https://www.chainalysis.com/blog/lessons-from-the-drift-hack/), Drift update (https://www.drift.trade/updates/incident-recovery-update-april-16-2026-now). **Design consequence:** admin can make the system *safer* instantly, but anything that adds risk (new listing weights, raising LTV, new collateral) sits behind a timelock; listings are whitelisted per pm-AMM market and bound to exact mint addresses; global debt cap is tiny; admin power is documented.
- **Oct 10, 2025 liquidation cascade.** Oracle design where the venue's own thin book was the price source amplified losses (https://www.llamarisk.com/research/when-pricing-breaks-usde). **Design consequence:** valuation uses executable exit value with an EMA reference, never a single spot read.
- **ADL overshoot of $51.7M** on Hyperliquid's queue (https://arxiv.org/abs/2602.15182). Lien has no ADL; bad debt goes to an insurance fund, then lenders pro rata (documented, small caps).

## 5. Market-size and timing facts (for narrative, with caveats)

- Prediction markets: record weekly volume $10.8B (week ending 15 Jun 2026); open interest $1.48B, ~6x in a year (a16z Frontier: https://a16zfrontier.com/posts/article/prediction-market-volume-open-interest-all-time-high-charts/).
- Kalshi: $23.8B notional in 2025; valuation reports of $22B (Mar 2026) and talk of $40B (secondary sources; treat as press).
- Solana prediction markets stayed small in Q2 2026 (tens of millions of dollars) and are mostly a distribution layer for Kalshi via DFlow (Galaxy Q2: https://www.galaxy.com/insights/research/solana-q2-2026-report-tokenized-economy-dex-rwa-stablecoins).
- Hyperliquid HIP-4: binaries "do not offset perp margin"; capital efficiency is the open question (Four Pillars: https://hyperliquidresearch.xyz/research/hip-4-isnt-here-to-build-another-polymarket-or-kalshi).

## 6. Sources that could not be fully read (do not cite as read)

- Block Scholes "2026 year of RWA perps": paywalled after the introduction.
- Reddit r/Kalshi thread: fetch failed.
- ResearchGate perps literature review: blocked; used the SSRN/Academia abstracts instead (https://papers.ssrn.com/sol3/papers.cfm?abstract_id=6639558).
- a16z CFTC letter: only excerpts via search extraction.

## 7. Second opinion received (summary and how it was used)

An outside reviewer ranked Referee first and Lien second, and recommended Lien for the sponsor bounty. We chose Lien. Adopted from that review:
- Scope tightly: few highly liquid markets, a small set of P0 features, devnet end-to-end first.
- Make the product identity **expiry-aware lending**.
- Publish a risk document and do not claim safety for unrestricted deposits.
- Tell the story as "unlock the liquidity trapped inside your predictions".

Departures from that review:
- Its LTV schedule (50/35/15/0% by days left) is illustrative. We derive the schedule from the pm-AMM's own price-diffusion term and a stated horizon, so the numbers are explained and testable.
- It said "approximately three days" and "193 submissions listed". The submission count is unverified here; the time estimate is consistent with ~78 hours at plan time.
