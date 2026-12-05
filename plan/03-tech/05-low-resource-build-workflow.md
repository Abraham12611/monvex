# Low-resource build workflow (this laptop cannot compile Anchor)

Local machine: Intel i5-10210U (4 cores, 8 threads), 7.8 GB RAM, ~40 GB free disk, Windows. No Rust, Solana or Anchor installed, and we do not install them locally. Node 24, Python 3.12, git, `gh` (authenticated, includes `codespace` and `workflow` scopes) and an Ubuntu WSL image are present.

## Principle

**Edit locally. Compile and run chain tests in the cloud. Drive the cloud box from this terminal.**
Nothing that compiles Rust or runs a Solana validator runs on the laptop.

## The four execution venues

| Venue | What runs there | Cost | Why |
|---|---|---|---|
| **Laptop (light only)** | Editing, git, `pnpm install`, TypeScript SDK/keeper/web dev server, Python reference model and Monte Carlo (numpy/scipy), Playwright (single browser) | free | These are light. Avoid running more than one heavy Node process at a time (7.8 GB RAM). |
| **GitHub Codespace `monvex-dev`** (4 cores, 16 GB, 32 GB disk, Ubuntu) | `cargo build-sbf`, `anchor build/test`, `solana-test-validator`, LiteSVM, devnet deploys, any long compile | Free quota: 120 core-hours/month on a personal account = **30 hours** on a 4-core machine; auto-stops when idle (60 min) | Full Linux dev box, driven over `gh codespace ssh` from this terminal |
| **GitHub Actions** (`.github/workflows/ci.yml`) | Fast pure-Rust math job (`pmc-risk`), Python reference check; later a full program build and test job | Free minutes | Always-on safety net; catches breakage without anyone watching |
| **Solana Playground** (browser) | Optional scratch pad for tiny experiments | free | See limits below; not on the critical path |

## Why not Solana Playground for the main build

- The older SolPG beta (beta.solpg.io) builds Anchor programs but on **Anchor 0.29** with a fixed crate list (no `fixed`, no `declare_program!`, older Solana crates). Monvex needs Anchor 1.x and typed CPI into pm-AMM, whose own SDK targets `@anchor-lang/core` 1.x.
- The new `playground.solana.com`, per Solana's quickstart page, is a **TypeScript script runner** (it runs `@solana/kit` scripts with a Playground wallet on devnet). I found no evidence there that it builds Anchor programs.
- Neither can be driven from this terminal, so it cannot be automated by the assistant.
- **Good use:** quick devnet scripts (check a balance, claim faucet funds), or pasting a one-file experiment. Not for the 34-instruction-style workflow, tests, vectors, or CI.

## What is offloaded and how

### 1. Set up the cloud box (done once)
Repository has `.devcontainer/devcontainer.json` (Ubuntu 24.04, Node LTS, Python 3.12, **sshd**) and `scripts/setup-dev.sh` (Rust, Agave/Solana CLI, Anchor 1.2.2 via `avm`, pnpm, numpy/scipy).
Create: `gh codespace create -R Abraham12611/monvex -b main -m standardLinux32gb --display-name monvex-dev --idle-timeout 60m`.

### 2. The loop

```
laptop:   edit files -> git commit -> git push
codespace: git pull -> cargo/anchor build and test -> print results
laptop:   read results, fix, repeat
```
Helper: `scripts/cs.ps1` wraps this:
- `./scripts/cs.ps1 sync` : push locally, `git pull` on the box.
- `./scripts/cs.ps1 run "<command>"` : run a command in `/workspaces/monvex` on the box.
- `./scripts/cs.ps1 start|stop|status` : manage the box (stop it when finished to save quota).
- `./scripts/cs.ps1 pull-artifact <remote> <local>` : copy a file (for example the built `.so` or IDL) back.

### 3. Speed tricks (all of these are in use or planned)

1. **Pure-Rust math crate** (`anchor/crates/pmc-risk`, no Solana deps). Risk math is tested with plain `cargo test` in seconds, and also in CI. Only the thin program glue needs the SBF toolchain.
2. **Python golden vectors** (`risk-sim/`). The reference model and 10,000 vectors are produced and checked locally with Python; Rust and TypeScript tests consume the same JSON.
3. **Incremental builds on the box.** Keep the Codespace running while working so `target/` stays warm; first SBF build is slow, later ones are incremental. Do not `cargo clean`.
4. **Build the one crate you changed:** `cargo build-sbf --manifest-path programs/pm_credit/Cargo.toml`; run `cargo test -p pmc-risk` for math-only changes (seconds).
5. **Skip IDL generation when not needed:** `anchor build --no-idl` while iterating on logic; run the full build before touching the SDK.
6. **Fast chain tests:** LiteSVM (in-process VM) for most program tests; `anchor test` with a validator only for the few integration checks that need real RPC behaviour. pm-AMM is loaded from `anchor/fixtures/pm_amm.so` (dumped from devnet by `scripts/dump-pmamm.sh`).
7. **Test against devnet's real pm-AMM** where possible instead of rebuilding market state locally (spike S1 can run against devnet with a deployed spike program).
8. **Cache in CI:** `Swatinem/rust-cache` keyed on `anchor/`.
9. **Do heavy edits in few, large commits** to limit round trips (each cloud build has fixed overhead).
10. **Stop the Codespace** when not building: `./scripts/cs.ps1 stop` (the 30-hour budget is for the whole month and the whole project; a full day of active building is about 10-12 hours).
11. **Fallback box:** a second Codespace on another account, or GitHub Actions with `workflow_dispatch` and `gh run watch`, if the quota runs out.
12. **Public repo gives unlimited Actions minutes.** The repo is private for now; private repos get a monthly free allowance. Flip to public at submission (it must be public anyway) or earlier if minutes run low.

### 4. What stays local

- TypeScript: SDK, keeper, web (Next.js dev server), Playwright tests.
- Python: reference model, vectors, Monte Carlo (numpy/scipy; install with `pip install numpy scipy`).
- Documentation, plan, tracker.
- Devnet funding and simple scripts with `@solana/web3.js` (no Solana CLI needed locally).

### 5. What never runs locally

`cargo build-sbf`, `anchor build/test`, `solana-test-validator`, `surfpool`, Docker. If something here is needed, run it on the box.

## Budget (rough)

| Activity | Hours of 4-core box |
|---|---|
| Toolchain install (once) | ~0.5 |
| Spikes S1-S5 | ~2 |
| Phase 1-2 build and test loops | ~8-10 |
| Phase 3 scripts, devnet deploys | ~2 |
| Phase 5 evidence run, fork run | ~2 |
| Buffer | ~5 |
| **Total** | **about 20 of 30** |

If the budget runs short, drop to a 2-core box (twice the hours) once the toolchain is warm and only tests are running.

## Risks of this workflow and mitigations

| Risk | Mitigation |
|---|---|
| Codespace quota exhausted | Track usage with `gh api /user/codespaces`; stop when idle; fall back to Actions |
| Codespace deleted after 30 days idle or on error | Everything is in git; `scripts/setup-dev.sh` rebuilds the box in ~15 minutes |
| `gh codespace ssh` hangs on background jobs | Start long jobs with `setsid nohup ... < /dev/null > log 2>&1 &` and poll the log |
| Secrets on the box | Use devnet-only keys; never put mainnet keys on a Codespace; keep keys out of git |
| Slow iteration (push/pull per change) | Batch edits; use `gh codespace cp` for single files when needed |
