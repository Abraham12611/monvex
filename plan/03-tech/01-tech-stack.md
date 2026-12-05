# Tech stack

Policy: use the **latest stable** release of each tool at install time, pin by lockfile (`Cargo.lock`, `pnpm-lock.yaml`), and record the resolved versions in `04-delivery/04-progress-tracker.md` (Environment section) on day one. I did not look up current version numbers for this plan; do not copy versions from memory.

## 1. On-chain

| Choice | Why | Alternatives rejected |
|---|---|---|
| **Rust + Anchor** | Same as pm-AMM (we reuse its IDL and patterns); fast to write; `declare_program!` gives typed CPI | Native `solana-program` (slower to write), Pinocchio (not needed) |
| **`declare_program!(pm_amm)`** with `idls/pm_amm.json` | Typed CPI without depending on the pm-AMM crate | Hand-rolled `invoke_signed` (kept as fallback) |
| **`fixed` crate (I80F48)** only if Plan A | pm-AMM uses it; needed to vendor `pm_math` | u128 integer math for Plan B (default) |
| **`anchor-spl`** token + associated token | Standard | Token-2022 (rejected: pm-AMM uses classic SPL) |
| **Address Lookup Table** | `liquidate` needs ~25 accounts | Smaller txs by splitting (worse UX) |

## 2. Client and SDK

| Choice | Why |
|---|---|
| **TypeScript (strict)** | Matches pm-AMM SDK and the web app |
| **`@solana/web3.js`** (single copy) | pm-AMM SDK has it as a peer dep; two copies break `instanceof` |
| **`@anchor-lang/core`** | pm-AMM's SDK uses this package name; use it for our generated client too |
| **`@pm-amm/sdk`** | Create markets, swap, quotes, math |
| **`@pmcredit/sdk`** (ours) | Typed builders and the risk math mirror |
| **tsup** for building the SDK | Same as pm-AMM's SDK |
| **Vitest** | Unit tests |

## 3. Web

Next.js (App Router), React, Tailwind, shadcn/ui, lucide-react, TanStack Query, react-hook-form + zod, Recharts, `@solana/wallet-adapter-*`, Playwright. Why: identical to pm-AMM's front, so its burner wallet kit and helpers drop in.

## 4. Off-chain

| Choice | Why |
|---|---|
| **Node.js LTS + TypeScript** for keeper and scripts | Shares the SDK |
| **Supabase Postgres** | Hosted, free tier, SQL; the workspace already has a Supabase integration available |
| **Vercel** | Zero-config Next.js deploys and previews |
| **Railway / Fly.io / Render** | Always-on keeper; any one is fine |
| **Helius or OrbitFlare RPC** | Free developer plans offered by this hackathon; avoids public-RPC 429s |

## 5. Risk simulation and test oracles

| Choice | Why |
|---|---|
| **Python 3 + numpy + scipy** | Reference implementation of the math; golden vectors; Monte Carlo |
| pm-AMM repo `oracle/pm_amm_math.py` | Reuse (MIT) as the pool-math oracle |
| JSON vectors file shared by Rust, TS and Python tests | One truth |

## 6. Testing and local chain

| Tool | Use |
|---|---|
| `anchor test` with **surfpool** | pm-AMM's own tests use it; blocks and clock advance per transaction (note: tests must move the clock by sending throwaway transfers) |
| **LiteSVM** (optional) | Very fast Rust-side program tests; load pm-AMM `.so` dumped from devnet. Use if surfpool clock handling slows iteration |
| `solana program dump GV1F... pm_amm.so --url devnet` | Get the pm-AMM binary for local tests |
| surfpool mainnet fork | Evidence run against real mainnet pm-AMM markets (as Draw did with a mainnet fork) |

## 7. Developer environment (Windows host)

The machine is Windows with PowerShell. Rust/Solana/Anchor toolchains are most reliable under **WSL2 (Ubuntu)**. Recommendation: do all program work in WSL2, keep the repo inside the WSL filesystem for speed (or accept slower `/mnt/c`), and run the web app from either side. **Spike S0** confirms the toolchain builds a hello-world Anchor program before anything else. If WSL is unavailable, fall back to a cloud dev box (GitHub Codespaces) rather than fighting native Windows builds.

Required tools (install in S0): git, Rust (rustup, stable), Solana CLI (Agave), Anchor CLI via `avm`, Node LTS, pnpm, Python 3 with `numpy scipy`, surfpool, Playwright browsers.

## 8. Rejected technologies (and why)

- **Pyth or other price oracles:** no external price exists for outcome tokens; the pool is the source of truth (D-006).
- **A custom indexer service (Helius webhooks, Geyser):** unnecessary at demo scale.
- **Rust or Go keeper:** shares nothing with the SDK; slower to write.
- **GraphQL/tRPC:** route handlers are enough.
- **Redux/Zustand:** TanStack Query covers server state; local state stays in components.
- **Jito bundles:** a stretch for keeper protection; not needed for devnet.

## 9. Licences and attribution

- pm-AMM program, SDK, helpers: MIT (https://github.com/sparkfun-labs/pm-amm). Credit prominently in README, footer, and submission.
- Any vendored pm-AMM file (Plan A) keeps its header and MIT notice.
- Anchor, SPL, Next.js, shadcn/ui: their licences; list in `THIRD_PARTY.md`.
