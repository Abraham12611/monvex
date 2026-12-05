# Security and threat model

Scope: `pm_credit` program, keeper, web app, admin keys. Out of scope: pm-AMM program internals (inherited, disclosed).

## 1. Assets and actors

Assets: lender USDC in the pool vault; borrowers' collateral tokens in custody; the reserve; admin and upgrade keys.
Actors: borrowers, lenders, liquidators (permissionless), keeper, admin, guardian, pm-AMM market authority (can resolve), pm-AMM upgrade authority, attackers (flash-capital traders, malicious liquidators, malicious market creators).

## 2. Threats and mitigations

| ID | Threat | Impact | Mitigation | Residual |
|---|---|---|---|---|
| T1 | **Price pump to borrow more** (buy YES, borrow, default) | Bad debt | Exit-value pricing (attacker pays fees + impact); `P_ref = min(spot, EMA)`; EMA lag 10 min; depth cap; listing caps; borrow cooldown optional | Slow sustained pumps in thin markets; whitelist and caps |
| T2 | **Price dump / crash** before liquidation | Bad debt | Stress haircut `H`, jump buffer `J`, borrow cutoff and force close; reserve; keeper | Jumps larger than `J + H`; quantified by Monte Carlo |
| T3 | **Expiry and resolution risk** | Collateral becomes untradeable; resolution manual and centralized | Loans closed before `end_ts - 60 s`; borrow cutoff; `settle_resolved` fallback | Failed liquidation near expiry; keeper alarm I6 |
| T4 | **Stale reserves** (pm-AMM accrual not applied) | Over-valued collateral | `last_accrual_ts == now` check; client/keeper prepend `accrue` | None known |
| T5 | **Account substitution in CPI** (fake market, fake program, wrong mints) | Theft | Pin `pm_amm_program` in `Config`; check owner, discriminator, stored mints and vault in `Listing`; PDA seeds include listing key | Review required |
| T6 | **Custody PDA misuse** | Theft of collateral | Custody PDA signs only inside our instructions; per-position isolation; CPI target program ID checked | |
| T7 | **Liquidation sandwich** (liquidator moves price, liquidates, rebalances) | Borrower equity loss | EMA floor in Regime A; keeper uses simulation; bonus cap | Regime B allows low proceeds when near/under water; documented |
| T8 | **Share-price inflation attack** on first lender | Lender theft | Dead shares + virtual offsets | |
| T9 | **Rounding drift** | Slow insolvency | Rounding rule (user-unfavourable); property tests; Python exact-rational cross-check | |
| T10 | **Admin abuse** (Drift-style) | Total loss | Listing and risk-increasing params timelocked; guardian can only reduce risk; whitelist per exact market + mints; global debt cap; no arbitrary collateral listing; multisig on mainnet | Single upgrade key during hackathon: **disclosed**; plan to multisig + timelock |
| T11 | **Durable-nonce pre-signed admin tx** (Drift vector) | Admin takeover | Admin ops require fresh signatures plus on-chain timelock; docs advise hardware signers; no instruction both lists a market and raises its caps in one step | Operational discipline |
| T12 | **pm-AMM bug or upgrade** | Mis-pricing, theft of collateral held by pm-AMM | Caps; disclosure; program ID pinned; kill switch (`paused_all`, `WindDown`) | Cannot be eliminated; inherited |
| T13 | **Market creator manipulation** (creator also trades, resolves wrongly) | Bad listings | Admin lists only vetted markets; creator-controlled markets flagged; our demo markets are created by the operator and disclosed | Mainnet pilot needs independent markets |
| T14 | **Oracle outage** | n/a | There is no oracle | |
| T15 | **Front-running of borrow** | Borrower gets worse terms | Borrow limit computed from fresh state in the same instruction; slippage not applicable | |
| T16 | **DoS via many tiny positions** | Keeper overload | `min_debt`, per-listing caps, rent paid by the borrower | |
| T17 | **Keeper key theft** | Griefing | Keeper holds no protocol authority; only a fee-paying wallet | |
| T18 | **Web phishing / wrong network** | User loss | Network badge, disclosure banner, simulation before signing | |
| T19 | **Token-2022 or hooks** | Unexpected behaviour | Classic SPL only; reject other token programs | |
| T20 | **Chaos endpoint abuse** | Demo manipulation | Devnet only, secret, rate limit, tagged | |

## 3. Safety invariants to enforce in code

See `03-risk-engine.md` section 9 (I1-I8). Add: **I9** no instruction can increase a position's debt after `end_ts - borrow_cutoff`; **I10** custody authority only signs for the exact CPIs listed (`swap`, `claim_winnings`, token transfers).

## 4. Admin and key management

| Key | Holder | Powers | Hackathon handling |
|---|---|---|---|
| Upgrade authority | single dedicated key | replace program code | disclosed; mainnet pilot: multisig or burn after audit |
| Admin | multisig (mainnet pilot); key (devnet) | list markets, propose params | timelocked for risk-increasing changes |
| Guardian | separate key | pause, wind down, reduce caps/LTV | cannot raise anything |
| Operator | wallet that creates demo markets | market authority for demo markets | disclosed |
| Keeper | hot wallet | pays fees only | funded minimally |

Recommended practice from the Drift post-mortem: signing on dedicated devices, verify transaction content outside the signing UI, disable durable nonces for signers, require timelocks and alerts on admin actions.

## 5. Testing for security

- Unit and property tests for every invariant.
- Negative tests for every account-substitution case (wrong market, wrong mint, wrong program, wrong custody).
- Fuzz: random sequences of supply/borrow/repay/withdraw/liquidate with random price paths; check invariants after each step (the Roster approach).
- Mainnet-fork evidence run before any mainnet deployment.
- Static: `cargo clippy -D warnings`, `cargo audit`, Anchor lints; manual review checklist (section 6).

## 6. Review checklist (run before every devnet deploy and before submission)

- [ ] Every account has owner, signer, mut and seed constraints; no unchecked `AccountInfo` used as authority.
- [ ] Every CPI target program ID is checked against `Config`.
- [ ] No arithmetic without checked ops in value paths.
- [ ] Rounding direction matches the rule.
- [ ] All time checks use `Clock::get()?.unix_timestamp`.
- [ ] Freshness rule applied wherever collateral is valued.
- [ ] Errors are specific; no panics.
- [ ] Events emitted for each state transition.
- [ ] Keys and secrets absent from the repo and the build output.

## 7. Disclosures to publish (also in the submission kit)

1. Unaudited; use only test funds on devnet; mainnet pilot capped at the stated amount.
2. Inherits pm-AMM risks: unaudited, single upgrade key, centralized resolution, math optimal for random-walk-like markets.
3. The risk model assumes diffusion plus a fixed jump term; large jumps can cause bad debt; lenders bear residual loss after the reserve.
4. Time decay can make a position liquidatable with no price change; the app shows the date.
5. Demo tooling (faucet, chaos bot) exists on devnet only.
6. Traction numbers exclude team wallets and chaos trades; both totals are shown.
