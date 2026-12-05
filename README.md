# Monvex

**Borrow against your prediction. Keep your position.**

Monvex lets holders of YES/NO tokens in [pm-AMM](https://predict-pm-amm.dev) prediction markets on Solana borrow USDC against those tokens without selling them. The pool that prices the collateral is the pool that liquidates it, and every loan is closed before its market ends.

> Status: under construction for the Solana "Perps and Prediction Markets" hackathon (deadline 8 Dec 2026, 16:00 ET).
> Unaudited. Devnet only. Not financial advice.

The full plan (product, architecture, risk engine, build plan, tracker) is in [`plan/`](plan/README.md). Start with `plan/04-delivery/01-build-plan.md` and `plan/03-tech/05-low-resource-build-workflow.md`.

## Layout

| Path | What |
|---|---|
| `anchor/` | Anchor workspace: `programs/pm_credit` (the protocol), `crates/pmc-risk` (pure-Rust risk math, no Solana deps), `idls/pm_amm.json` (pm-AMM IDL), tests |
| `packages/sdk` | TypeScript SDK (`@pmcredit/sdk`): readers, builders, risk math mirror |
| `apps/web` | Next.js app |
| `apps/keeper` | Keeper and indexer |
| `risk-sim/` | Python reference model, golden vectors, Monte Carlo |
| `scripts/` | Setup, deploy, seed, evidence |
| `spikes/` | Throwaway experiments (Playground-pasteable code, notes) |
| `plan/` | Planning documents |

## Heavy builds do not run on a laptop

Anchor/Rust builds run in a GitHub Codespace or CI. See `plan/03-tech/05-low-resource-build-workflow.md`.

## Credits

Built on the open-source pm-AMM program and SDK by PREDICT / SparkFun Labs (MIT): https://github.com/sparkfun-labs/pm-amm
