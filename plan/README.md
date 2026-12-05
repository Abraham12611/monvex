# Project plan: borrow against prediction-market positions on Solana

> Brand name: **Monvex** (chosen by the user on 5 Dec 2026; see `00-context/04-decisions-log.md` D-001).
> Internal code identifiers are brand-neutral on purpose (`pm_credit`, `@pmcredit/sdk`), so renaming the brand never touches code.

**One-liner:** Borrow USDC against your YES/NO position in a pm-AMM market, keep your exposure, and let the same pool that prices the collateral also liquidate it.

**Deadline:** Tue 8 Dec 2026, 16:00 ET = **22:00 CET**. Plan target: submit by **Tue 14:00 CET**, keep the rest as buffer.
**Plan written:** Sat 5 Dec 2026, 15:15 CET (about 78 hours left).

---

## How to read this folder

Read in this order the first time. After that, jump by need.

| # | File | Use it when |
|---|---|---|
| 00 | `00-context/01-hackathon-brief.md` | You need the prize, rules, judging criteria, submission checklist |
| 00 | `00-context/02-research-brief.md` | You need the evidence behind the problem and design (with sources) |
| 00 | `00-context/03-competitive-landscape.md` | You need to answer "who else does this" |
| 00 | `00-context/04-decisions-log.md` | You need to know what was decided and why, and what is still open |
| 01 | `01-product/01-overview.md` | You need the vision, scope, users, success metrics |
| 01 | `01-product/02-user-journeys.md` | You are building flows or writing the demo |
| 01 | `01-product/03-sitemap.md` | You are building pages and routes |
| 01 | `01-product/04-ux-and-brand.md` | You are writing copy, styling, empty/error states |
| 02 | `02-architecture/01-system-overview.md` | You need the component map and data flows |
| 02 | `02-architecture/02-onchain-program.md` | You are writing the Anchor program |
| 02 | `02-architecture/03-risk-engine.md` | You are writing or tuning valuation, LTV, liquidation, interest |
| 02 | `02-architecture/04-pm-amm-integration.md` | You are touching anything that calls or reads pm-AMM |
| 02 | `02-architecture/05-offchain-services.md` | You are writing the keeper, indexer, API |
| 02 | `02-architecture/06-frontend.md` | You are writing the web app |
| 02 | `02-architecture/07-security-and-threat-model.md` | You are reviewing safety or writing the risk disclosure |
| 03 | `03-tech/01-tech-stack.md` | You need a tool/library choice and why |
| 03 | `03-tech/02-repo-structure-and-conventions.md` | You are creating files or naming things |
| 03 | `03-tech/03-environments-and-config.md` | You are setting up devnet/mainnet/localnet, keys, env vars |
| 03 | `03-tech/04-testing-strategy.md` | You are writing tests or deciding what "done" means |
| 03 | `03-tech/05-low-resource-build-workflow.md` | **You need to build or test anything heavy (it runs in the cloud)** |
| 04 | `04-delivery/01-build-plan.md` | **You want to know what to do next** |
| 04 | `04-delivery/02-risk-register.md` | You want to know what could sink the project and the spikes that retire it |
| 04 | `04-delivery/03-submission-kit.md` | You are preparing README, video, write-ups, evidence |
| 04 | `04-delivery/04-progress-tracker.md` | You want to tick things off and log progress |

## Status legend (used in the build plan and tracker)

`[ ]` not started, `[~]` in progress, `[x]` done and verified, `[!]` blocked, `[-]` cut (with reason).

## Ground rules for everyone working from this plan

1. **Vertical slice first.** A crude end-to-end flow on devnet (supply, deposit, borrow, repay, withdraw, liquidate) comes before any sophistication. See Phase 1.
2. **Spikes before commitments.** Phase 0 exists to retire the facts this design depends on and that I could not verify from docs. Do not skip it.
3. **Every claim in the submission needs a transaction signature, a test, or a number from a script.** The Stocklana winners did this; it is the bar.
4. **Fail closed.** If valuation, freshness, or market state is uncertain, the program refuses. Refusals are demo material, not bugs.
5. **Be honest about limits.** pm-AMM is unaudited, has a single upgrade key, and has centralized resolution. Lien inherits this and says so.
6. **Cut by the cut lines** in `04-delivery/01-build-plan.md`, not by feel, when time slips.

## Facts verified while planning (with source) and facts still assumed

Verified from source files read during planning:
- pm-AMM `swap` accounts, fee split (2% on the USDC leg, 50% DAO / 50% market authority), `MarketExpired` revert after `end_ts`, solvency guard. Source: `anchor/programs/pm_amm/src/instructions/swap.rs`.
- pm-AMM `Market` account layout (443 bytes), `l_effective = l_zero * sqrt(T - t)`. Source: `state.rs`, `CLAUDE.md`.
- `resolve_market` is authority-only after `end_ts`; `claim_winnings` settles the caller's **entire** YES+NO balance. Source: `doc/api-reference.md`.
- Anchor `declare_program!` generates a CPI module from `/idls/<name>.json`. Source: Anchor docs via Context7.

Still **assumed** (each has a Phase 0 spike): listed as `A1..A12` in `04-delivery/02-risk-register.md`.
