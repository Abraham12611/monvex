# Progress tracker

Legend: `[ ]` not started, `[~]` in progress, `[x]` done and verified, `[!]` blocked, `[-]` cut (write the reason).
Update this file at every checkpoint. Columns: ID, task, status, started, done, evidence (commit, signature, or note).

## 1. Gates

| Gate | Time (CET) | Condition | Status | Actual time | Notes |
|---|---|---|---|---|---|
| G0 | Sat 19:00 | Spikes S1, S2, S3, S5 resolved; D-009 recorded | [x] | Sun 08:10 | late (overnight) |
| G1 | Sun 01:00 | Vertical slice works on local and devnet; tag v0.1-slice | [~] | Sun 09:30 | local 30/30 PASS; devnet blocked on SOL |
| G2 | Sun 15:00 | Vectors green; fuzz green; Monte Carlo v1 | [~] | | vectors green (Rust+TS); Monte Carlo running; no fuzz yet |
| G3 | Sun 20:00 | Keeper liquidates on devnet; heartbeat | [ ] | | |
| G4 | Mon 12:00 | Judge path under 60 s on deployed devnet app | [ ] | | |
| G5 | Mon 17:00 | Feature freeze; stretch decision | [ ] | | |
| G6 | Mon 24:00 | Submission-ready draft | [ ] | | |
| G7 | Tue 14:00 | Submitted | [ ] | | |

## 2. Tasks

### Phase 0: setup and spikes
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P0.1 | Toolchain on GitHub Codespace (not WSL2; laptop too weak) | [x] | 15:20 | 16:40 | rustc 1.100.1, solana-cli 4.4.2 (Agave), anchor-cli 1.2.2, node 26.14, pnpm 12.26; `scripts/setup-dev.sh` |
| P0.2 | Repo scaffold | [x] | 15:30 | 16:20 | private repo github.com/Abraham12611/monvex; CI for pmc-risk + reference model |
| P0.3 | S1 IDL + CPI swap from PDA (or Fallback F1) | [x] | 16:30 | 17:05 | **PASS.** `declare_program!(pm_amm)` from IDL in `@pm-amm/sdk@0.2.0`; PDA signer must be `mut`; `tests/s1-spike.ts`; commit 741a054 |
| P0.4 | S3 local harness with pm-AMM binary | [x] | 16:40 | 17:05 | `anchor test --validator legacy`; pm-AMM + Metaplex metadata dumped from devnet into `anchor/fixtures/` (surfpool not installed) |
| P0.5 | S2 CU measurements and D-009 | [x] | | Sun 08:10 | superseded by D-018 (exact closed-form sale bound) |
| P0.6 | S5 Market decode and accrue semantic | [x] | | Sun 08:00 | accrue sets last_accrual_ts=now when shares>0 (source read); decode via declare_program types |
| P0.7 | S4 devnet funding | [x] | Sun 09:40 | Mon 04:08 | user sent 8 SOL; 12 faucet claims = 12,000 mUSDC |
| P0.8 | Name decision | [x] | | 15:15 | **Monvex** (user). Note: unrelated retail "Monvex" trading sites exist (monvex.net, monvexapp.com); pick a distinct domain |
| P0.9 | Reference model + tables | [x] | | Sun 08:20 | int_model.py (source of truth), gen_tables.py, gen_vectors.py (5,000 vectors) |

### Phase 1: vertical slice
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P1.1 | Program skeleton compiles | [x] | | Sun 08:50 | full program compiled first try |
| P1.2 | init_config, init_pool (T-001) | [x] | | Sun 09:30 | evidence/local-lifecycle.json E00 |
| P1.3 | supply/withdraw (T-010..012) | [x] | | Sun 09:30 | E02, E15 (withdraw with interest) |
| P1.4 | list_market + MarketView (T-002) | [x] | | Sun 09:30 | E01, E17 |
| P1.5 | custody + collateral ix | [x] | | Sun 09:30 | E04, E05, E10, E11 |
| P1.6 | borrow/repay (real valuation, not v0) | [x] | | Sun 09:30 | E06-E09, refusal E07 |
| P1.7 | liquidate (T-030, T-031) | [x] | | Sun 09:30 | E12 refused healthy, E14 unhealthy liquidation via pm-AMM CPI |
| P1.8 | scenario script (local) | [x] | | Sun 09:30 | anchor/tests/lifecycle.ts 30/30 |
| P1.9 | devnet deploy + smoke | [x] | | Mon 04:15 | program 4LFeZaPt9HTiMHTCmbwE9D1K6RmuTP32Bsr4Cx6um44f |

### Phase 2: risk engine and safety
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P2.1 | normal tables + tests | [x] | | Sun 08:20 | |
| P2.2 | reference model + vectors | [x] | | Sun 08:20 | 5,000 vectors; Rust 5/5 suites, TS 6/6 |
| P2.3 | risk valuation vs vectors | [x] | | Sun 08:45 | bit-exact |
| P2.4 | EMA + poke | [x] | | Sun 09:30 | |
| P2.5 | phases + maturity close | [x] | | Sun 09:30 | E20 cutoff refusal, E21 maturity close, E22 after-end refusal |
| P2.6 | limits: depth, range, caps, util | [~] | | | implemented; no dedicated negative tests yet |
| P2.7 | interest + bad-debt waterfall | [~] | | | interest verified (lender withdraw > principal); bad-debt path not exercised on-chain yet |
| P2.8 | EMA-floor regimes (T-035) | [ ] | | | |
| P2.9 | admin safety | [-] | | | cut line 4: no timelock queue (D-021); guardian pause implemented |
| P2.10 | partial liquidation (T-034) | [ ] | | | |
| P2.11 | settle_resolved (T-036) | [x] | | Sun 09:30 | E23 resolve via pm-AMM, E24 settle: 957.84 proceeds |
| P2.12 | fuzz + property tests (T-050, T-051) | [ ] | | | |
| P2.13 | Monte Carlo v1 + parameter selection | [ ] | | | |

### Phase 3: SDK, keeper, scripts, indexer
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P3.1 | SDK client | [x] | | Sun 10:30 | packages/sdk/src/client.ts |
| P3.2 | risk.ts port + vectors | [x] | | Sun 10:00 | vitest 6/6 |
| P3.3 | tx builders | [x] | | Sun 10:30 | no ALT needed (liquidate fits a legacy tx) |
| P3.4 | scripts (deploy, init, ALT, markets, seed, faucet-many) | [ ] | | | |
| P3.5 | keeper | [~] | | | apps/keeper + GitHub Action; untested until devnet deploy |
| P3.6 | indexer v1 (optional) | [ ] | | | |

### Phase 4: web
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P4.1 | scaffold, brand, wallets, rpc | [x] | | Sun 11:30 | burner + wallet-adapter |
| P4.2 | markets list + detail | [x] | | Sun 11:30 | |
| P4.3 | BorrowPanel | [x] | | Sun 11:30 | |
| P4.4 | positions + actions + runway | [x] | | Sun 11:30 | |
| P4.5 | earn | [x] | | Sun 11:30 | |
| P4.6 | liquidations board | [x] | | Sun 11:30 | |
| P4.7 | risk page + calculator | [x] | | Sun 11:30 | |
| P4.8 | demo page + API routes | [x] | | Sun 11:30 | faucet proxy, chaos |
| P4.9 | landing | [x] | | Sun 11:30 | live https://monvex-two.vercel.app |
| P4.10 | evidence + admin pages (optional) | [ ] | | | |
| P4.11 | e2e + accessibility | [ ] | | | |

### Phase 5: deploy, seed, evidence
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P5.1 | final devnet deploy + init | [x] | | Mon 04:20 | evidence/devnet-state.json |
| P5.2 | markets (expiry after 20 Dec) | [x] | | Mon 04:20 | 3 long markets (end 2 Jan / 16 Jan) + 1 fast |
| P5.3 | pool seed | [x] | | Mon 04:20 | 2,200 mUSDC |
| P5.4 | keeper live | [x] | | Mon 04:25 | GitHub Actions, keeper ECmCZWU6... sending pokes |
| P5.5 | web live (judge path) | [x] | | Mon 04:58 | headless browser e2e: 116 s end to end |
| P5.6 | evidence run (devnet) | [x] | | Mon 04:40 | 19/19 |
| P5.7 | testers invited | [ ] | | | |

### Phase 6: hardening, docs, videos
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P6.1 | security checklist pass | [ ] | | | |
| P6.2 | Monte Carlo final + risk report | [ ] | | | |
| P6.3 | README, RISKS.md, THIRD_PARTY.md, diagram | [ ] | | | |
| P6.4 | why-pm-AMM one-pager | [ ] | | | |
| P6.5 | demo + technical videos | [ ] | | | |
| P6.6 | traction numbers + evidence page | [ ] | | | |
| P6.7 | clean-clone test | [ ] | | | |
| P6.8 | brand finalize | [ ] | | | |

### Phase 7: submission
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P7.1 | freeze + verify | [ ] | | | |
| P7.2 | repo public + secret scan | [ ] | | | |
| P7.3 | submission form | [ ] | | | |
| P7.4 | incognito link check | [ ] | | | |
| P7.5 | sponsor criteria addressed | [ ] | | | |
| P7.6 | upkeep plan | [ ] | | | |

### Phase 8: stretch (only after G5)
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P8.1 | Boost (T-060) | [ ] | | | |
| P8.2 | mainnet pilot | [ ] | | | |
| P8.3 | alerts | [ ] | | | |

## 3. Test matrix status

Mark each when green. Link the run log or commit.

`T-001 [ ]  T-002 [ ]  T-003 [ ]  T-010 [ ]  T-011 [ ]  T-012 [ ]  T-020 [ ]  T-021 [ ]  T-022 [ ]  T-023 [ ]  T-024 [ ]  T-025 [ ]  T-026 [ ]  T-027 [ ]  T-028 [ ]  T-029 [ ]  T-030 [ ]  T-031 [ ]  T-032 [ ]  T-033 [ ]  T-034 [ ]  T-035 [ ]  T-036 [ ]  T-037 [ ]  T-040 [ ]  T-041 [ ]  T-042 [ ]  T-043 [ ]  T-050 [ ]  T-051 [ ]  T-060 [ ]`

## 4. Environment record (fill on day one)

| Item | Value |
|---|---|
| Rust / Solana CLI / Anchor / Node / pnpm / Python versions | Codespace: rustc 1.100.1, solana 4.4.2, anchor 1.2.2, node 26.14, pnpm 12.26; laptop: node 24.14, python 3.12 (numpy 2.5.5, scipy 1.18.1) |
| `pm_credit` program ID (devnet) | `4LFeZaPt9HTiMHTCmbwE9D1K6RmuTP32Bsr4Cx6um44f` (keypair in `keys/`, git-ignored) |
| Config PDA / Pool PDA / share mint / ALT | |
| pm-AMM program ID | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` |
| Operator / keeper / admin / guardian pubkeys | |
| Listings (name, pm-AMM market, end time) | |
| Web URL (preview, production) | |
| Keeper host and URL | |
| Supabase project ref | |
| RPC provider and plan | |

## 5. Measurements (fill during P0.5 and later)

| Measurement | Value | Date | Note |
|---|---|---|---|
| CU: pm-AMM swap (YES->USDC) via PDA CPI at P=0.5 / 0.1 / 0.9 | 446,109 / 546,080 / 562,624 | 2026-12-05 | whole tx incl. our wrapper (~11.6k); 5,000 USDC pools, ~288 USDC sold |
| CU: vendored quote (Plan A) | | | |
| CU: Plan B valuation | | | |
| CU: borrow / liquidate totals | | | |
| Tx size: borrow / liquidate (bytes) | | | |
| Tests: Rust / TS / vectors / fuzz sequences | | | |
| Monte Carlo: paths, bad-debt frequency, p99 loss | | | |
| Traction: wallets / positions / pm-AMM swaps / volume / fees | | | |

## 6. Decisions and parameter changes

| Date/time | ID | Decision or change | Reason / evidence |
|---|---|---|---|
| 2026-12-05 15:15 | D-001..D-015 | Initial decisions (see decisions log) | Planning |

## 7. Daily log (append; newest last)

Template:
```
### <date time CET>
Done: ...
Blocked: ...
Next 2 hours: ...
Risks changed: ...
```

### 2026-12-05 15:15
Done: research, design, and this plan written.
Blocked: brand name (D-001), team size, WSL2 availability.
Next 2 hours: P0.1 toolchain, P0.2 scaffold, start S1.
Risks changed: none yet.

### 2026-12-05 17:05
Done: name Monvex; repo + CI; cloud build box (Codespace, 4c/16GB) driven by `scripts/cs.ps1`; toolchain; pm-AMM IDL; **S1 PASS** (PDA-signed pm-AMM swap via CPI); S2 compute: 446k-563k CU per CPI sale; reference model checks the plan's numbers.
Findings: (1) pm-AMM swap `signer` is writable, so custody PDAs must be `mut`. (2) PROTOCOL_DAO is off-curve. (3) pm-AMM needs Metaplex Token Metadata on local validators. (4) Anchor 1.2 defaults to surfpool; we use `--validator legacy`.
Next: S5 (Market decode + accrue), finish S2 (Plan B bound vs exact, CU of valuation), then Phase 1.

### 2026-12-06 12:00
Done: integer risk engine (Python truth, Rust + TS bit-exact on 5,000 vectors); full pm_credit program (17 instructions); local lifecycle 30/30 PASS against the real pm-AMM binary (borrow, refusals, liquidation via CPI, maturity close, settle after resolution); size-optimised build (468 KB); SDK client; web app live on Vercel; keeper + scheduled runner; devnet bootstrap script.
Blocked: devnet SOL (RPC airdrop closed; needs faucet.solana.com with the user's browser) for address `4ACQRcNSQjk2BZ8TCPxDtjDbk821yETQhmqu36UbERmc`.
Next: deploy to devnet as soon as SOL lands; run devnet-setup; evidence run on devnet; keeper secret; README/RISKS; videos.

### 2026-12-07 05:00
Done: devnet deploy, bootstrap (4 listings, pool 2,200), keeper in Actions, devnet evidence 19/19, live-site browser e2e, encoding fix, submission kit (docs/submission.md). Repo public.
Next: testers/traction, videos (user), optional Helius RPC key to remove public-RPC 429s.

- 2026-12-07: UI redesign shipped (light Reflect-style theme, dark hero, illustrated market cards, FAQ, CTA banner, new footer). Art from fal: logo + empty state (Recraft V4.1 Pro vector), hero + security art (GPT Image 2.6 Sunburst), market collages (Nano Banana 2.1), CTA banner (Nano Banana Pro). Faucet now falls back to 100 test USDC from the faucet wallet when the pm-AMM faucet hits its daily cap. E2E judge path passes (118 s); screenshots refreshed.
