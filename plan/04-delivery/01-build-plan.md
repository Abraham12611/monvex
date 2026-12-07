# Build plan

Clock: all times are **CET (UTC+1)**, plan written Sat 5 Dec 2026, 15:15. Hard deadline Tue 8 Dec, 22:00 CET (16:00 ET). **Target submission Tue 14:00 CET.**
IDs (`P1.6`, `G1`, `S2`) are used by the tracker, commit messages, and the risk register. Mark progress in `04-progress-tracker.md`.

## 0. Timeline at a glance

| Block | When (CET) | Phase | Gate at end |
|---|---|---|---|
| Sat | 15:15-19:00 | **P0** Setup and spikes | **G0** (19:00) spikes resolved or pivot decided |
| Sat | 19:00-01:00 | **P1** Vertical slice (program) | **G1** (01:00) lifecycle works on local and devnet |
| Sun | 09:00-15:00 | **P2** Risk engine and safety | **G2** (15:00) vectors green, Monte Carlo v1 |
| Sun | 15:00-20:00 | **P3** SDK, keeper, scripts, indexer | **G3** (20:00) keeper liquidates on devnet |
| Sun-Mon | 20:00-02:00 and Mon 09:00-12:00 | **P4** Web app | **G4** (Mon 12:00) judge golden path under 60 s |
| Mon | 12:00-17:00 | **P5** Deploy, seed, evidence run | **G5** (17:00) feature freeze, stretch decision |
| Mon | 17:00-24:00 | **P6** Hardening, docs, simulation report, videos | **G6** (00:00) submission-ready draft |
| Tue | 08:00-14:00 | **P7** Final checks and submission | **G7** (14:00) submitted |
| Tue | 14:00-22:00 | buffer | |
| after | to 15 Dec | upkeep (keeper, markets) | |

Sleep is planned (Sat 01:00-09:00, Sun ~02:00-09:00 or Mon 02:00-09:00). If you are two or more people, see section 9.

## 1. Rules of engagement

- Work in the order below. Each phase has a **Definition of Done** (DoD).
- If a task overruns its estimate by 50%, stop and consult the **cut lines** (section 10).
- Every merged task: tests green, tracker updated, commit message references the ID.
- Never start a stretch item until G5 says yes.

---

## Phase 0: Setup and spikes (Sat 15:15-19:00, 3h45)

Purpose: retire the facts the design depends on. Details of each assumption in `02-risk-register.md`.

- [ ] **P0.1 Toolchain** (45 min). Under WSL2: rustup stable, Solana CLI (Agave), Anchor via `avm`, Node LTS, pnpm, Python3 with numpy/scipy, surfpool. Build and test an `anchor init` hello program on localnet. *AC:* `anchor build` and `anchor test` pass. Record versions in the tracker.
- [ ] **P0.2 Repo scaffold** (30 min). Folders from `02-repo-structure-and-conventions.md`, pnpm workspace, `.gitignore`, `.env.example`, MIT licence, `THIRD_PARTY.md`, CI skeleton, first commit. Private repo until P7. *AC:* `pnpm install` works.
- [ ] **P0.3 Spike S1: IDL and CPI swap from a PDA** (60 min). Obtain pm-AMM IDL (npm `@pm-amm/sdk` package or repo build). Put it in `anchor/idls/pm_amm.json`; `declare_program!(pm_amm)`. Write a throwaway instruction that signs as a PDA and calls `swap(YesToUsdc)` against a pm-AMM market on localnet. *AC:* tokens held by PDA-owned ATAs are sold; creator and DAO fee accounts work; result recorded.
  - **Fallback F1** if CPI fails: flash-style liquidation (`liquidate_begin` sends collateral to the liquidator; `liquidate_end` verifies USDC repayment via the instructions sysvar in the same transaction).
- [ ] **P0.4 Spike S3: local harness** (45 min, parallel with S1). `solana program dump GV1F... anchor/fixtures/pm_amm.so --url devnet`; load at the same ID in surfpool/LiteSVM; create a USDC mint, a pm-AMM market, LP deposit, and a swap via `@pm-amm/sdk`. *AC:* one script reproduces it from scratch.
- [ ] **P0.5 Spike S2: compute and exit quote** (45 min). Measure CU of (a) pm-AMM `swap` via CPI at P = 0.5, 0.1, 0.9; (b) a vendored `compute_swap_output` quote; (c) a Plan B bound. Property test `E_B <= E_A` on a grid. *AC:* CU table in the tracker; **decision D-009** recorded (default Plan B).
- [ ] **P0.6 Spike S5: Market decode and accrue** (20 min). Decode a real `Market` account into a mirror struct (443 bytes); verify `last_accrual_ts == now` after `accrue`; verify two accrues in a row are fine. *AC:* unit test with a dumped account.
- [ ] **P0.7 Spike S4: devnet funding** (30 min, can run in background). Claim mUSDC through the pm-AMM faucet from several wallets; ask @mathis_btc about a larger allocation; request organiser help for devnet SOL if airdrops fail. *AC:* at least 10,000 mUSDC and 15 SOL available to the operator or a clear plan.
- [ ] **P0.8 Name** (15 min, user). Name chosen: **Monvex**. Remaining: quick collision check, domain, X handle.
- [ ] **P0.9 Reference model start** (30 min). `risk-sim/ref_model.py` skeleton (sections 3 and 7 of the risk engine) and `gen_gtable.py`.

**G0 (Sat 19:00):** S1, S2, S3, S5 resolved. If S1 fails and F1 is not viable by 21:00, hold a **pivot decision** with the user (see `02-risk-register.md`, Pivot rules).
**DoD:** toolchain works; harness runs; CPI swap proven or fallback chosen; D-009 recorded.

---

## Phase 1: Vertical slice (Sat 19:00-01:00, 6h)

Goal: crude but complete lifecycle on localnet and devnet. Valuation is **v0**: `value = c * P_spot * (1 - f)`, `limit = 50% of value`, `liquidatable if debt > 80% of value`. Replaced in P2.

- [ ] **P1.1 Skeleton** (30 min): `state/*`, `constants`, `errors`, `events`, empty instruction modules; compiles.
- [ ] **P1.2 Config and Pool** (40 min): `init_config`, `init_pool` (vault, share mint); T-001.
- [ ] **P1.3 Lender** (45 min): `supply`, `withdraw` with dead-share protection; T-010..012.
- [ ] **P1.4 Listing** (45 min): `list_market` with full `MarketView` validation; T-002.
- [ ] **P1.5 Custody and collateral** (60 min): `open_position`, `deposit_collateral`, `withdraw_collateral`, `close_position`; per-position custody ATAs.
- [ ] **P1.6 Borrow and repay v0** (45 min): freshness check, v0 valuation, `borrow`, `repay`, simple fixed-APR accrual; T-020, T-021, T-022.
- [ ] **P1.7 Liquidate v0** (60 min): CPI swap, balance-delta proceeds, waterfall, bonus; T-030, T-031.
- [ ] **P1.8 Scenario script** (30 min): borrow, shock price via pm-AMM swap, liquidate (local).
- [ ] **P1.9 Devnet deploy and smoke test** (30 min): new program ID, init, list one market, one full cycle. Tag `v0.1-slice`.

**G1 (Sun 01:00):** golden path and liquidation work on local and devnet. If P1 is not done at 01:00, sleep and continue first thing; apply cut line 1-3 (section 10) to protect G2.
**DoD:** T-001..T-002, T-010..T-012, T-020..T-022, T-030..T-031 green.

---

## Phase 2: Risk engine and safety (Sun 09:00-15:00, 6h)

Replace v0 valuation with the real model and add every protection.

- [ ] **P2.1 g-table** (30 min): `gen_gtable.py` produces `gtable.rs`; interpolation and clamp tests vs scipy.
- [ ] **P2.2 Reference model and vectors** (60 min): finish `ref_model.py` (valuation, waterfall, interest); generate 10,000 vectors.
- [ ] **P2.3 `risk::value` (Plan B, or A if D-009 says so)** (75 min): full pipeline of risk engine section 3; Rust test against vectors.
- [ ] **P2.4 EMA and `poke_market`** (30 min); T-003, T-028.
- [ ] **P2.5 Phases and maturity close** (45 min): cutoff, force close, `Maturity` liquidation; T-023, T-033, T-037.
- [ ] **P2.6 Limits** (30 min): depth cap, price range, listing/global caps, utilization cap; T-024, T-025, T-029.
- [ ] **P2.7 Interest and bad debt** (45 min): kinked rates, reserve, waterfall shortfall; T-027, T-032.
- [ ] **P2.8 EMA-floor regimes** (30 min); T-035.
- [ ] **P2.9 Admin safety** (45 min): `propose_params` with safe-direction rule, `apply_pending`, guardian flags; T-042, T-043. *(cut line 4)*
- [ ] **P2.10 Partial liquidation** (30 min); T-034. *(cut line 5)*
- [ ] **P2.11 `settle_resolved`** (45 min); T-036. *(cut line 8)*
- [ ] **P2.12 Fuzz and property tests** (45 min): T-050, T-051 basic version.
- [ ] **P2.13 Monte Carlo v1** (60 min, can overlap): diffusion plus jump; select parameters; update defaults; commit `risk-sim/results/*.md`.

**G2 (Sun 15:00):** Rust and Python agree on all vectors; invariants hold in fuzz; Monte Carlo v1 meets acceptance or parameters adjusted. 
**DoD:** all T-0xx except Boost green; parameters in `03-environments-and-config.md` updated with a justification line in the tracker.

---

## Phase 3: SDK, keeper, scripts, indexer (Sun 15:00-20:00, 5h)

- [ ] **P3.1 SDK scaffold** (45 min): generate client from IDLs; account decoders; PDA derivations; instruction builders; `errors.ts`.
- [ ] **P3.2 `risk.ts` port** (45 min): same API as risk engine section 11; vector tests green.
- [ ] **P3.3 Tx builders** (45 min): borrow, repay, add/withdraw collateral, close, supply, withdraw, liquidate, take-position; simulate-first; v0 transactions with ALT.
- [ ] **P3.4 Scripts** (60 min): `deploy`, `init-protocol`, `create-alt`, `create-markets`, `list-markets`, `seed-pool`, `faucet-many`.
- [ ] **P3.5 Keeper** (75 min): loop, poke, planner, partial retry, dry-run, heartbeat, logging.
- [ ] **P3.6 Indexer v1** (45 min, optional): log parser to Supabase (`events`, `pm_amm_swaps`, `keeper_status`). *(cut line 6)*

**G3 (Sun 20:00):** with the program on devnet, the keeper detects and liquidates a position created by script after a chaos trade; heartbeat visible.
**DoD:** SDK published locally (`pnpm -r build`), vectors green in TS, keeper dry-run and live runs logged.

---

## Phase 4: Web app (Sun 20:00-Mon 02:00, then Mon 09:00-12:00, 9h)

Order by value; stop and polish at G4.

- [ ] **P4.1 Scaffold** (45 min): Next.js, Tailwind, shadcn, brand, polyfills, wallet providers (adapter + burner), `rpc.ts`, hooks, layout, disclosure banner.
- [ ] **P4.2 Markets** (60 min): list and detail page with price, phase, limit, depth panel, pool panel.
- [ ] **P4.3 BorrowPanel** (90 min): take position step; deposit-and-borrow step; `LimitSlider` with hold-to-cutoff and max; simulation; refusal messages.
- [ ] **P4.4 Positions** (75 min): list; detail with `HealthBar`, `RunwayChart`, actions (add, repay, withdraw, close), waterfall panel.
- [ ] **P4.5 Earn** (30 min).
- [ ] **P4.6 Liquidations** (45 min): board, button, keeper status.
- [ ] **P4.7 Risk page** (45 min): explainer, calculator, parameters, simulation summary.
- [ ] **P4.8 Demo and API** (45 min): `/demo` (faucet, chaos), `/api/quote`, `/stats`, `/faucet`, `/chaos`, `/keeper/status`.
- [ ] **P4.9 Landing and docs** (45 min).
- [ ] **P4.10 Evidence and admin pages** (45 min, optional). *(cut lines 2, 3)*
- [ ] **P4.11 E2E and accessibility** (60 min): Playwright golden path, refusals, mobile; axe pass.

**G4 (Mon 12:00):** a person who has never seen the app completes J-01 (first borrow) on the deployed devnet app in under 60 seconds.
**DoD:** pages in the sitemap P0 list work; no console errors on main flows; mobile viewport usable.

---

## Phase 5: Deploy, seed, evidence (Mon 12:00-17:00, 5h)

- [ ] **P5.1 Final devnet deploy** (30 min): program, init with devnet params, ALT, share token metadata.
- [ ] **P5.2 Markets** (45 min): create 3 normal markets with different prices and **expiries after 20 Dec** (so judging up to 15 Dec still works), plus one **fast market** (2 h). Operator seeds depth. List all; first pokes. Add a **market-refresh script** that creates a new fast market every few hours (cron or keeper task).
- [ ] **P5.3 Pool seed** (30 min): supply initial USDC from the lender-seed wallet; confirm utilization displays.
- [ ] **P5.4 Keeper live** (30 min): deploy to host; verify heartbeat on `/liquidations`; set a restart policy and an alert if the heartbeat is older than 2 minutes.
- [ ] **P5.5 Web live** (30 min): Vercel production env; test burner path from a fresh browser and a phone.
- [ ] **P5.6 Evidence run** (75 min): `scripts/evidence-run.ts` on devnet; commit `evidence/evidence.json`; run once on the mainnet fork against real pm-AMM markets if time allows.
- [ ] **P5.7 Testers** (30 min, in parallel): invite 10-30 real people (friends, pm-AMM Telegram, X). Track unique wallets. No wash trading; team wallets are listed and excluded.

**G5 (Mon 17:00): FEATURE FREEZE.** Decision: stretch (P8) yes/no. Yes only if P5 is complete, tests are green, and at least 6 hours of buffer remain.
**DoD:** live URL works; keeper alive; evidence file committed.

---

## Phase 6: Hardening, docs, report, videos (Mon 17:00-24:00, 7h)

- [ ] **P6.1 Security pass** (60 min): run the checklist in `07-security-and-threat-model.md`; add missing negative tests; fix.
- [ ] **P6.2 Monte Carlo final and risk report** (45 min): final parameters; `docs/risk-report.md` with assumptions, results, limits.
- [ ] **P6.3 README and docs** (60 min): README from the submission kit; `RISKS.md`; `THIRD_PARTY.md`; architecture diagram image.
- [ ] **P6.4 Why-pm-AMM one-pager** (30 min).
- [ ] **P6.5 Videos** (120 min): demo (about 3 min) and technical (about 3 min); script in the submission kit; record, edit, upload.
- [ ] **P6.6 Traction numbers** (30 min): run the queries; update `/evidence`; list excluded wallets.
- [ ] **P6.7 Clean-clone test** (30 min): fresh clone, follow README, tests pass.
- [ ] **P6.8 Brand finalize** (15 min): apply name; OG image; share-token metadata.

**G6 (Mon 24:00):** everything needed for the submission form exists; only final checks remain.

---

## Phase 7: Submission (Tue 08:00-14:00)

- [ ] **P7.1 Freeze and verify** (45 min): no deploys after this point except fixes; re-run the golden path and the keeper health.
- [ ] **P7.2 Make repo public** (15 min): secret scan; confirm licence and credits.
- [ ] **P7.3 Submission form** (30 min): register (if not already), submit, include repo, live demo, videos; mention pm-AMM and the Helius/OrbitFlare credit if used; state what is new.
- [ ] **P7.4 Incognito check** (15 min): open every submitted link logged out.
- [ ] **P7.5 Sponsor bounty** (15 min): ensure the submission text addresses each pm-AMM criterion; add the "why pm-AMM" and traction links.
- [ ] **P7.6 Upkeep plan** (15 min): keeper stays up through 15 Dec; markets refresh; operator and keeper wallets topped up; calendar reminder.

**G7 (Tue 14:00): SUBMITTED.** Remaining time is buffer for form edits (allowed until close).

---

## Phase 8: Stretch (only after G5 says yes)

Order and gate by time left.
- [ ] **P8.1 Boost** (3-4 h): `boost` instruction, UI, tests T-060. Generates pm-AMM volume for the traction criterion.
- [ ] **P8.2 Mainnet pilot** (4+ h): deploy with mainnet params, caps $200 debt / $300 supply, create or select a liquid real market, evidence on mainnet. Only if multisig/timelock steps are acceptable; otherwise skip.
- [ ] **P8.3 Alerts** (1-2 h): Telegram/email for health.

---

## 9. If there are two or more people (parallel tracks)

| Track | Owner | Tasks | Interface |
|---|---|---|---|
| A: Program and risk | Dev A | P0.3-P0.6, P1, P2, Monte Carlo | Publishes the IDL and `risk-sim/vectors.json` at the end of P0.9 stubs and again at G2 |
| B: SDK, keeper, web | Dev B | P0.1-P0.2, P3 (SDK from a **stub IDL** first), P4 | Consumes IDL; builds UI against mock accounts until G1 |
| Shared | both | P5, P6, P7 | |

Agree on the account layouts (`02-onchain-program.md` section 3) before splitting; changing them later costs both tracks.

## 10. Cut lines (apply in this order when behind)

1. Drop **P8** (stretch) entirely.
2. Drop **P4.10** Evidence page; ship `evidence/evidence.json` and a static table in the README.
3. Drop `/admin` UI; use scripts.
4. Drop **P2.9** timelock queue; admin sets params directly (disclose); keep guardian pause.
5. Drop **P2.10** partial liquidation; full only; keeper retries later.
6. Drop **P3.6** Postgres indexer; traction numbers from a chain-scan script.
7. Force **Plan B** valuation (skip Plan A).
8. Drop **P2.11** `settle_resolved`; keep force close and document the gap (a position stuck past expiry is a disclosed edge case).
9. Simplify Monte Carlo to diffusion only; state the limitation loudly.
10. Merge `/docs` into `/risk`; drop `/boost`.

**Never cut:** freshness check; forced maturity close; caps; the disclosure text; tests T-020..T-033; the evidence signatures; the README and videos; the keeper's heartbeat.

## 11. Daily checkpoints

- **Sat 23:00:** P1.5-P1.6 done? If not, apply cut lines 1-3 tomorrow.
- **Sun 12:00:** P2.5 done? If not, cut 4 and 5.
- **Sun 20:00 (G3):** keeper works? If not, the Liquidate button on `/liquidations` is the demo path; fix the keeper Monday.
- **Mon 12:00 (G4):** judge path under 60 s? If not, cut polish, fix flow.
- **Mon 17:00 (G5):** freeze.
- **Tue 08:00:** verify, do not build.
