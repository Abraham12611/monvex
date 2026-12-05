# Repo structure and conventions

Repository root: the workspace folder (`Project-Z/`). The `plan/` folder stays in the repo as documentation. `Sample/` is local reference material and is git-ignored.

## 1. Tree

```
Project-Z/
  plan/                       # this documentation
  Sample/                     # (ignored) Stocklana winner references
  anchor/                     # Anchor workspace (same shape as pm-AMM)
    Anchor.toml
    Cargo.toml
    idls/pm_amm.json          # input for declare_program!
    programs/pm_credit/src/   # see 02-onchain-program.md section 1
    tests/                    # TS integration tests (anchor test)
    fixtures/pm_amm.so        # dumped pm-AMM binary for local tests (git-lfs or ignored + script)
  packages/
    sdk/                      # @pmcredit/sdk
      src/{index,client,accounts,instructions,risk,errors,pmamm,constants}.ts
      test/{risk.vectors.test.ts,...}
  apps/
    web/                      # Next.js app
    keeper/                   # Node keeper + indexer
  risk-sim/                   # Python: g-table, vectors, Monte Carlo
    gen_gtable.py, ref_model.py, vectors.json, montecarlo.py, notebooks/ (optional)
  scripts/                    # deploy, init, seed, evidence
  evidence/                   # evidence.json, screenshots, run logs (committed)
  docs/                       # built docs/submission assets (video scripts, diagrams)
  .github/workflows/          # CI
  .env.example
  pnpm-workspace.yaml
  package.json
  THIRD_PARTY.md
  LICENSE                     # MIT for our code
  README.md
```

## 2. Naming

| Thing | Convention | Example |
|---|---|---|
| Rust | snake_case modules/functions, CamelCase types | `risk::value::evaluate`, `PmCreditError` |
| Anchor instructions | snake_case | `deposit_collateral` |
| Accounts | CamelCase | `Position`, `Listing` |
| TS | camelCase functions, PascalCase components | `borrowFlow`, `BorrowPanel` |
| Files (TS) | kebab-case for lib, PascalCase for components | `risk.ts`, `BorrowPanel.tsx` |
| Env vars | `PMC_*` for protocol, `NEXT_PUBLIC_*` for browser-safe | `PMC_PROGRAM_ID` |
| Branches | `phase-N/short-name` | `phase-1/borrow-repay` |
| Commits | Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `chore:`) | `feat(program): add borrow` |

## 3. Code standards

- **Rust:** `cargo fmt`, `cargo clippy -- -D warnings`, no `unwrap` outside tests, checked arithmetic in value paths, `// SIMPLIFIED:` comment where a shortcut is taken (pm-AMM's own convention), max function length about 70 lines.
- **TypeScript:** `strict: true`, no `any` without a comment, `zod` at boundaries, max function length about 70 lines.
- **Money:** `bigint` in TS for raw amounts; never floating point for on-chain values; floats only for display and charts.
- **Errors:** no silent catch; every user-facing failure maps to a string in `errors.ts`.
- **Comments:** explain why, cite the plan section when implementing a rule (`// 03-risk-engine §3.6`).

## 4. Git and CI

- Trunk-based with short-lived branches; merge to `main` only when tests pass.
- CI (GitHub Actions): `cargo fmt --check`, `cargo clippy`, `cargo test`, `pnpm -r typecheck`, `pnpm -r test`, Python vector check (regenerates vectors and compares hash), web build. `anchor test` runs in CI only if surfpool installs cleanly in the runner; otherwise run locally and attach the log to the tracker.
- **Tags:** `v0.1-slice` when Phase 1 is done, `v0.2-risk`, `v1.0-submission`.
- Never force-push `main`.

## 5. Repository hygiene

- `.gitignore`: `keys/`, `*.json` keypairs, `.env*` (except `.env.example`), `target/`, `.next/`, `node_modules/`, `Sample/`, `evidence/tmp/`.
- Public repo at submission: scrub history of secrets (`git log -p | grep` for key material before publishing).
- README sections (see submission kit): what it is, why, demo link, architecture, how to run, tests, risk and limits, credits.

## 6. Definition of Done (per task)

A task is done when: it compiles, has a test (or a documented reason it does not), passes lint, is merged, and the tracker box is ticked with a link to the commit or signature.
