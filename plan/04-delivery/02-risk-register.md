# Risk register, assumptions, spikes, pivots

## 1. Assumptions that must be verified (Phase 0)

| ID | Assumption | Why it matters | Spike | If false |
|---|---|---|---|---|
| A1 | pm-AMM's IDL JSON is obtainable (npm package or build output) and works with `declare_program!` | typed CPI | S1 | hand-rolled `invoke_signed` with discriminator `sha256("global:swap")[..8]` and the account order in `04-pm-amm-integration.md` |
| A2 | A PDA can be the `signer` of `swap` with PDA-owned `user_collateral`, `user_yes`, `user_no` ATAs, and `creator_usdc` provided | whole liquidation design | S1 | Fallback F1 (flash-style liquidation with sysvar introspection) |
| A3 | `swap` CU fits with our logic under the 1.4M limit at P = 0.1/0.5/0.9 | liquidation must land | S2 | split valuation from swap; Plan B only; flash fallback |
| A4 | The vendored exact quote is affordable in CU (or Plan B bound holds `E_B <= E_A`) | valuation accuracy | S2 | default Plan B |
| A5 | `accrue` sets `last_accrual_ts = now` even without trades and is idempotent within a second | freshness rule | S5 | use a different freshness proxy (reserve recomputation) or require a swap/poke in the same tx |
| A6 | `Market` decodes with the mirror struct (443 bytes, discriminator) | listing and valuation | S5 | use generated types from IDL |
| A7 | Selling YES or NO for USDC works at P in [0.05, 0.95] without hitting the pm-AMM solvency guard for our position sizes | liquidation executability | S2/S3 | lower depth cap; partial liquidation; narrower price range |
| A8 | The pm-AMM faucet and organisers allow enough mUSDC for pool + markets (about 10k) | demo scale | S4 | smaller caps; fewer markets |
| A9 | Devnet `claim_winnings` works with a PDA signer and settles the custody's balance | `settle_resolved` | S1 follow-up | cut line 8 |
| A10 | pm-AMM uses classic SPL Token (not Token-2022) for YES/NO mints and USDC | account and ATA creation | S1 | adapt token program accounts |
| A11 | Anchor version used supports `declare_program!` and the CPI context signature shown in docs | build | S0/S1 | pin a compatible version |
| A12 | Outcome token decimals are 6, matching USDC | unit math | S1 | adjust scaling constants |

## 2. Spikes (each has an exit criterion and a time box)

| Spike | Question | Time box | Exit criterion |
|---|---|---|---|
| S0 | Does the toolchain build on this machine? | 45 min | `anchor build/test` hello world |
| S1 | Can a PDA call pm-AMM `swap` and `claim_winnings`? | 60 min | CPI test passes; or fallback F1 chosen |
| S2 | CU of swap CPI and quote; bound validity | 45 min | table recorded; D-009 decided |
| S3 | Local harness with pm-AMM binary | 45 min | single script reproduces |
| S4 | Funding for demo scale | 30 min | amounts and plan recorded |
| S5 | Market decode and accrue semantic | 20 min | unit test |

## 3. Project risks

Scale: likelihood and impact are Low / Medium / High.

| ID | Risk | L | I | Mitigation | Trigger / owner |
|---|---|---|---|---|---|
| R1 | Schedule: 3 days is tight for program + keeper + web + evidence | H | H | Phases with gates; cut lines; vertical slice first; stretch frozen | any gate missed by 2 h |
| R2 | Windows toolchain friction | M | H | WSL2 or Codespaces; S0 first | S0 not done in 45 min |
| R3 | CPI to pm-AMM fails (S1) | M | H | Fallback F1; pivot decision | G0 |
| R4 | `liquidate` transaction too large or too heavy | M | M | ALT; v0 tx; Plan B valuation; split | S2/P1.7 |
| R5 | pm-AMM bug or upgrade changes behaviour | L | H | Pin tested behaviour; disclose; caps; kill switch | upstream issue/PR |
| R6 | Devnet instability or RPC rate limits | M | M | Dedicated RPC (Helius/OrbitFlare); retries; polling discipline | 429s in logs |
| R7 | Not enough mUSDC/SOL on devnet | M | M | Early S4; many faucet wallets; ask organisers | G0 |
| R8 | Demo markets expire before judges try (judging to 15 Dec) | H | H | Markets expire after 20 Dec; automated refresh of fast markets; upkeep plan | calendar |
| R9 | Keeper dies after submission | M | H | Restart policy; heartbeat alert; manual Liquidate button; upkeep plan | heartbeat age |
| R10 | Time-decay liquidations surprise users and look like bugs | M | M | Runway chart; hold-to-cutoff amount; copy; docs | UX test |
| R11 | Model under-prices jump risk | M | M | `J` term; caps; Monte Carlo with jumps; disclose; guardian wind-down | simulation |
| R12 | Thin markets make liquidation lossy | H | M | Depth cap; whitelist; partial liquidation; reserve | evidence run |
| R13 | Price manipulation in demo makes numbers look wrong | M | L | Chaos tagged; exclude from traction; label tooling | review |
| R14 | Traction low (devnet) for the sponsor bounty | H | M | Invite testers early; Boost stretch; be honest; focus on depth/why-pm-AMM criteria | G5 |
| R15 | Name collision/legal | M | L | Vet name; neutral code identifiers | before video |
| R16 | Key leakage in public repo | L | H | Secret scan; ignore keys; rotate | P7.2 |
| R17 | Misleading claims in submission | L | H | Every claim tied to a signature/test/number; "what is real" section | P6 review |
| R18 | Another team ships the same idea | M | M | Differentiate on risk engine, expiry-awareness, on-chain exit; ship early and polish evidence | n/a |
| R19 | pm-AMM bounty ineligible (pm-AMM not "core") | L | M | Depth of integration is structural (valuation and liquidation are the pm-AMM) | n/a |
| R20 | Burnout / sleep debt | H | H | Planned sleep blocks; stop rules; checkpoints | any |

## 4. Pivot rules

1. **At G0 (Sat 19:00):** if S1 failed *and* Fallback F1 looks infeasible in the next 2 hours, tell the user. Options: (a) accept F1 with more time; (b) pivot to **Referee** (resolver + factory) with about 50 hours left; (c) reduce Lien to "isolated collateral + borrow with off-chain liquidation bot" and be explicit that the structural insight is not delivered (not recommended).
2. **At G1 (Sun 01:00):** if the vertical slice is not working, cut lines 1-3 and continue; no pivot yet.
3. **At G2 (Sun 15:00):** if the risk engine is incomplete, ship **Plan B valuation + cutoff + force close + caps** and drop the rest; these four are the product's identity.
4. **At G4 (Mon 12:00):** if the web app is not usable by a judge, replace pages with the minimum: Markets detail (borrow panel), Positions, Liquidations. Everything else is documentation.
5. **At G5 (Mon 17:00):** any red test blocks the stretch decision.

## 5. Fallback F1: flash-style liquidation (design sketch)

Used if the program cannot CPI into `swap` with a PDA signer.

```
tx = [
  pm_credit.liquidate_begin(position, amount)   // checks health; moves collateral to liquidator's ATA; records expected_proceeds in a temp PDA
  pm_amm.swap(YesToUsdc, amount, min_output)     // signed by liquidator
  pm_credit.liquidate_end(position)              // reads instructions sysvar, checks begin/end are in the same tx;
                                                  // pulls USDC from liquidator ATA: debt first, then bonus split, remainder to borrower
]
```
Requirements: instructions-sysvar introspection to enforce `liquidate_end` presence; the liquidator pre-approves a delegate or transfers proceeds into a PDA-controlled account in the swap step. Cost: more complexity and trust in transaction composition; benefit: no CPI dependency on pm-AMM's signer rules.

## 6. Open questions for the user

1. Brand name choice (D-001).
2. Team size and who else can build (affects section 9 of the build plan).
3. Whether a mainnet pilot is acceptable at all (needs real USDC and an explicit risk acceptance).
4. Whether the user already holds devnet SOL / has an RPC key, and is the user comfortable running WSL2.
5. Whether to publicise the repo before submission for early testers (leaks the idea) or keep private until P7.
