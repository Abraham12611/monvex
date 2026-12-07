# Stack and repo layout

## Stack

| Layer | Choice | Why |
|---|---|---|
| App | Next.js 15 (App Router), React 19, TypeScript, plain CSS with variables | Same toolchain as Monvex; fast to ship; no Tailwind needed |
| Wallet | `@solana/wallet-adapter-react` (Phantom, Solflare, Backpack) | Standard |
| Solana | `@solana/web3.js` 1.98, `@solana/spl-token`, Memo program | Matches `@pm-amm/sdk` 0.2.0 peer deps |
| pm-AMM | `@pm-amm/sdk` 0.2.0 + `@anchor-lang/core` | Already proven in Monvex |
| Venues | `fetch` against Jupiter Prediction API, DFlow Metadata API (optionally `dflow-sdk`), Pascal read API | Thin adapters, no heavy SDKs |
| Tests | `vitest` for core; Playwright for the judge path | Same as Monvex |
| Hosting | Vercel project `averon` (Hobby, team abraham12611s-projects) | User is logged in to the CLI |
| RPC | Helius free dev plan (hackathon perk), public fallback | Rate limits |
| Ops | Node scripts run on the Codespace | Laptop is weak |
| Art | fal: Recraft V4.1 Pro vector (logo), GPT Image 2.6 Sunburst (hero), Nano Banana 2.1 (illustrations) | Same workflow as Monvex |

No Anchor program in the MVP (D-A08). If the router program stretch goes ahead, it builds on the Codespace exactly like Monvex.

## Repo layout

```
averon/
  plan/                 this folder
  core/                 pure TS: types, matcher, rules-diff, quote, route (+ tests)
  web/                  Next.js app
    src/app/            pages and /api read proxies
    src/venues/         jupiter.ts dflow.ts pascal.ts pmamm.ts (adapters)
    src/core/           copy of ../core/src (synced by scripts/sync-core.mjs, like Monvex's SDK copy)
  catalog/              overrides.json, mirrors.json, unmatched.json (generated), events.json (generated)
  scripts/              build-catalog.ts, create-mirror.ts, resolve-mirror.ts, stats.ts, new-wallet.sh
  keys/                 git-ignored: averon-operator.json
  evidence/             spike results, routed-trade log, stats snapshots
```

Conventions: same as Monvex (UTF-8 without BOM, `fs_write` or `[IO.File]::WriteAllText`, `-LiteralPath` for `[id]` paths). Commit prefixes `feat(averon):`, `fix(averon):`, `docs(averon):`.

Before submission: `git subtree split --prefix averon -b averon-main` → push to new public repo `Abraham12611/averon` (D-A02).
