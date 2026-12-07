# Decisions log

Format: ID, decision, why, alternatives rejected, status. IDs use the `D-A` prefix so they never clash with Monvex's `D-0xx`.

| ID | Decision | Why | Rejected | Status |
|---|---|---|---|---|
| D-A01 | Name: **Averon** | User's choice (concept was "Capitola") | Capitola | Final. Note: an unrelated identity-verification company named Averon appears to exist; check before buying a domain. |
| D-A02 | Code in `averon/` inside this repo during the build; split into its own public repo `Abraham12611/averon` with `git subtree split` before submission | User asked for a sub-directory; a separate repo keeps the submission clean and keeps history | Separate repo from the start; shipping inside the Monvex repo | Final |
| D-A03 | Wedge: **best price for an exact size, across Solana-settled venues, executed from the user's wallet**, plus a rules diff | One wedge, clearly different from Worm/FORS (see competitive landscape) | Leverage, copy trading, managed balance, bridging | Final |
| D-A04 | Venues v1: quote Jupiter Predict (Polymarket), DFlow (Kalshi), Pascal, pm-AMM; execute on **pm-AMM and Jupiter Predict**; DFlow execution only for Proof-verified wallets (stretch); Pascal execution cut | Execution difficulty: pm-AMM atomic, Jupiter permissionless; DFlow needs KYC; Pascal needs deposit + signed orders | Execute everywhere; quote-only | Proposed |
| D-A05 | **pm-AMM mirror markets**: for each matched event Averon creates a pm-AMM market (seeded near the book mid-price) and includes it as a venue. Averon is the market creator and earns its 50% of the 2% swap fee | Gives every matched event an atomic always-on venue; makes pm-AMM core (bounty); revenue model | No pm-AMM; pm-AMM only where third parties already created markets | Proposed; needs budget (Q2) |
| D-A06 | Event matching: deterministic matcher for **crypto price threshold** markets (asset, strike, comparator, date/time, source) + a hand-curated list for a few big non-crypto events; every match stores a rules diff | Automatic fuzzy matching of free text is unreliable and a wrong match is worse than none | LLM/fuzzy text matching in v1 | Proposed |
| D-A07 | Routing: v1 routes the whole order to the single best venue; v1.1 splits between **one book venue + pm-AMM** by equalising marginal price (pm-AMM marginal price is closed-form) | Single-venue routing is what Worm ships; the pm-AMM split is cheap to compute and unique | Full multi-book split (needs async multi-venue fills and partial-fill handling) | Proposed |
| D-A08 | **No custom on-chain program in the MVP.** Attribution through an SPL Memo `averon:v1:<routeId>` on transactions Averon builds (pm-AMM); Jupiter-built transactions are left untouched. Router program (atomic pm-AMM leg with min-out + receipt PDA) is a stretch | ~35 hours left; a program adds deploy, audit surface and SOL cost without changing what users see | Router program in MVP | Proposed |
| D-A09 | Network: **mainnet** for quotes and real trades with small sizes ($5–$20), because every venue except pm-AMM is mainnet-only. Devnet only for pm-AMM development | A devnet aggregator would have one venue | Devnet-only demo | Proposed; needs budget (Q2) |
| D-A10 | New Solana wallet `averon-operator` (not the Monvex operator) for market creation, seeding and any deploy. Generated on the Codespace; key in `averon/keys/` (git-ignored) and a copy on the laptop | User requirement; separates the two projects' on-chain footprints | Reusing the Monvex operator | Final |
| D-A11 | Web: Next.js 15 app in `averon/web`, its own Vercel project `averon`; server routes only for **read** proxies and caching, never for building orders on the user's behalf | Avoid circumventing venue geoblocks; keep secrets server-side | Server-side order building | Proposed |
| D-A12 | Brand: own identity (not Monvex blue). Proposal in `01-product/03-pages-and-brand.md` | Two separate projects must not look like one | Reuse Monvex theme | Proposed |

## Open questions (need the user)

| ID | Question | Blocks | Default if no answer |
|---|---|---|---|
| Q1 | **Eligibility:** who submits Averon? The rules allow one submission per team, and Monvex is ours. Options: a teammate submits Averon as a separate team, or we ask organizers (Spark Telegram / Solana hackathon support) | Submission (G6) | Build anyway; do not submit until confirmed |
| Q2 | **Mainnet budget:** real SOL and USDC for the operator wallet. Proposal: 0.3 SOL (fees, market rent) + $150 USDC (3 mirror markets × $40 seed + test trades) | D-A05, D-A09, G2 | Quote-only on mainnet + pm-AMM execution on devnet |
| Q3 | **API keys:** Jupiter Portal key (raises 0.5 req/s limit) and optionally a DFlow prod key. Helius free dev plan for RPC | Rate limits during demo | Keyless + server cache |
| Q4 | Your region for test trades: Jupiter rejects buys from US/KR/AU IPs; DFlow needs Proof KYC | G2 test trades | Assume allowed region; verify in spike S2 |

## Revisions after the user's answers and Phase 0 spikes (Mon 7 Dec, 17:00 CET)

Answers: Q1 someone else submits Averon (separate team). Q2 **no mainnet money**. Q3 free tiers only (keyless Jupiter, no DFlow key). Q4 user is outside the US.

| ID | Revised decision | Evidence |
|---|---|---|
| D-A04r | Venues: **Jupiter Predict** (Polymarket book, Solana) and **Pascal** (Solana CLOB) quoted live on mainnet; **Polymarket direct** shown as an off-Solana reference row (same book as Jupiter, without Jupiter's builder fee); **pm-AMM mirror markets on devnet** quoted and traded in-app. **DFlow cut**: prod API returns 403 without a key and the dev host no longer resolves. Mainnet venues get "Trade on venue ↗" deep links with the size pre-filled, no in-app mainnet execution (no budget to test fills) | `evidence/spikes.json` |
| D-A06r | Matching is **exact by Polymarket conditionId**: Jupiter markets expose `conditionId`; Pascal markets reference the same `condition_id` and settle to Polymarket's resolution. No text parsing needed. The rules check becomes a settlement check: Pascal follows Polymarket; mirrors are resolved by the Averon operator following Polymarket | `evidence/s5-overlap.json`: 4,763 open joined markets, **2,779 with liquidity on both** |
| D-A13 | Fees modelled exactly per market: Polymarket taker fee = `rate × (p(1−p))^exponent` per contract from Gamma `feeSchedule` when `feesEnabled`; Jupiter adds a **2% builder fee on trade value**; Pascal `taker_fee_rate × p(1−p)` (2%) | docs.jup.ag/user-docs/trade/predict/fees; docs.pascal.trade; Gamma `feeSchedule` |
| D-A09r | Network: mainnet read-only for books; devnet for pm-AMM mirrors and all in-app trades (test USDC faucet) | Q2 |
| D-A10r | `averon-operator` funded on devnet only | Q2 |