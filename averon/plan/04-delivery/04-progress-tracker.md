# Progress tracker

Legend: `[ ]` not started, `[~]` in progress, `[x]` done and verified, `[!]` blocked, `[-]` cut (write the reason).
Update at every checkpoint. Columns: ID, task, status, started, done, evidence (commit, signature, file or note).

## 1. Open questions

| ID | Question | Status | Answer |
|---|---|---|---|
| Q1 | Who submits Averon (one submission per team) | [x] | Someone else submits it (separate team) |
| Q2 | Mainnet budget | [x] | None: mainnet read-only, devnet trades |
| Q3 | API keys | [x] | Free only: keyless Jupiter, no DFlow |
| Q4 | Region | [x] | Not in the US |

## 2. Wallets

| Wallet | Pubkey | Funded | Notes |
|---|---|---|---|
| averon-operator | `44bax2KwBBHKFiiehjoPrhrKe24vKr3bsvrWg496g1ET` | no | not the Monvex operator |
| averon-test | `G8gMTkU5ofSuyCQj2bckCyVuZCpng6s75S58AFUJPXRK` | no | excluded from traction stats |

## 3. Gates

| Gate | Time (CET) | Condition | Status | Actual | Notes |
|---|---|---|---|---|---|
| G0 | Mon 14:00 | Spikes answered, wallets created | [ ] | | |
| G1 | Mon 20:00 | Core green, adapters live, ≥ 5 matched events | [ ] | | |
| G2 | Tue 02:00 | Deployed; pm-AMM trade E2E; one Jupiter fill | [ ] | | |
| G3 | Tue 10:00 | 3 mirrors, portfolio, judge path < 90 s | [ ] | | |
| G4 | Tue 15:00 | Feature freeze | [ ] | | |
| G5 | Tue 19:00 | Repo, README, video, text ready | [ ] | | |
| G6 | Tue 21:00 | Submitted (if Q1 resolved) | [ ] | | |

## 4. Tasks

### Phase 0: spikes and setup
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P0.0 | Plan written (`averon/plan/`) | [x] | Mon 10:20 | Mon 11:30 | this folder |
| S1 | pm-AMM mainnet: markets, create cost, resolve authority | [ ] | | | |
| S2 | Jupiter API: events, book, fees | [x] | Mon 16:30 | Mon 16:55 | keyless works; orderbook = YES/NO bids ascending; fee = Polymarket fee + 2% builder; `evidence/spikes.json` |
| S3 | DFlow | [-] | Mon 16:30 | Mon 16:40 | cut: prod 403 without key, dev host ENOTFOUND |
| S4 | Pascal read API | [x] | Mon 16:35 | Mon 16:50 | `/api/v1/markets` (5,202), `/api/v1/books?symbols=` (≤50) |
| S5 | Overlap count | [x] | Mon 16:40 | Mon 16:55 | **2,779** markets liquid on Jupiter and Pascal, exact conditionId join; `evidence/s5-overlap.json` |
| P0.1 | `.gitignore` + wallets created, pubkeys recorded | [x] | Mon 11:30 | Mon 11:35 | keys in `averon/keys/` (git-ignored) on Codespace + laptop; Codespace default keypair unchanged (Monvex) |
| P0.2 | Scaffold core + web | [ ] | | | |
| P0.3 | Vercel project `averon` | [ ] | | | |

### Phase 1: core and adapters
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P1.1 | Types, fee models, book-walk quote + tests | [ ] | | | |
| P1.2 | pm-AMM quote + devnet truth test | [ ] | | | |
| P1.3 | Parser, matcher, rules diff + fixtures | [ ] | | | |
| P1.4 | Adapters: jupiter, dflow, pascal, pmamm | [ ] | | | |
| P1.5 | build-catalog script | [ ] | | | |
| P1.6 | Router best single venue + savings | [ ] | | | |

### Phase 2: app and first trades
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P2.1 | Brand, layout, wallet; logo + hero (fal) | [ ] | | | |
| P2.2 | /compare | [ ] | | | |
| P2.3 | /event/[id] quote panel, venue table, rules diff | [ ] | | | |
| P2.4 | Read proxies (cache, validation, rate limit) | [ ] | | | |
| P2.5 | pm-AMM executor (Memo, minOut) | [ ] | | | |
| P2.6 | Jupiter executor + tx allow-list | [ ] | | | |
| P2.7 | Deploy; first Jupiter + pm-AMM trades | [ ] | | | |

### Phase 3: mirrors, portfolio, polish
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P3.1 | create-mirror + 3 mirrors | [ ] | | | |
| P3.2 | /portfolio | [ ] | | | |
| P3.3 | Landing, recent trades, /venues | [ ] | | | |
| P3.4 | stats.ts | [ ] | | | |
| P3.5 | Playwright judge path | [ ] | | | |
| P3.6 | Split routing (stretch) | [ ] | | | |

### Phase 4: traction and submission
| ID | Task | Status | Started | Done | Evidence |
|---|---|---|---|---|---|
| P4.1 | Traction push | [ ] | | | |
| P4.2 | Resolve due mirrors | [ ] | | | |
| P4.3 | Public repo split + README | [ ] | | | |
| P4.4 | Video | [ ] | | | |
| P4.5 | Submit | [ ] | | | |

## 5. Traction log

| Time | Routed trades | Unique wallets (excl. ours) | Volume (USD) | pm-AMM volume | Creator fees | Source |
|---|---|---|---|---|---|---|

## 6. Log

- Mon 7 Dec 11:30: plan written. Waiting on Q1–Q4.
- Mon 7 Dec 17:00: Q1–Q4 answered; spikes done; DFlow cut; matching by conditionId (D-A06r).
