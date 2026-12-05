# Submission kit

Everything needed to submit, drafted in advance so Monday night is assembly, not writing.

## 1. README skeleton (public repo)

```
# <Brand>: borrow against your prediction. Keep your position.

[Live demo (devnet)] [Demo video] [Technical video] [Risk report] [Evidence]

## What it is
Two sentences. Then the structural insight in three bullets (pool = price source = liquidation venue; loans end before markets do; borrowing power is a schedule).

## Try it in 60 seconds
Steps for a judge (burner wallet), with a screenshot.

## Why pm-AMM
Five bullets (see 04-pm-amm-integration.md section 10) and a table comparing order book, LMSR, CPMM, parimutuel.

## How it works
Architecture diagram; components; lifecycle diagram (BorrowOpen -> BorrowClosed -> ForceClose -> Ended).

## The risk engine in one screen
Formula block, the 7d/2d/1d/6h table, link to the calculator page.

## What is real, and what is not
Real: <list with tx links>. Not: audited, mainnet, resolution independence of pm-AMM itself, full liquidity depth.

## Evidence
Link to evidence.json and the table of signatures; test counts; Monte Carlo summary.

## Run it locally
Commands; expected output.

## Security and disclosures
Link to RISKS.md.

## What we built during the hackathon / credits
Everything in this repo is new. Third-party: pm-AMM program and SDK (MIT, PREDICT/SparkFun Labs), Anchor, SPL, Next.js, shadcn/ui. Infrastructure credit: Helius and/or OrbitFlare if used.

## Roadmap
Kalshi/DFlow tokens; multisig and timelock; audit; Boost; mainnet pilot.
```

## 2. "What is real vs not" (draft, edit with facts at the end)

**Real (with proof):** deployed `pm_credit` on devnet; supply, deposit, borrow, repay, withdraw, close; liquidation through CPI into the pm-AMM; maturity close; refusals; keeper; app; N tests; Monte Carlo of M paths; Rust-Python agreement on 10,000 vectors; signatures in `evidence.json`.
**Not real yet:** audit; mainnet deployment (unless P8.2); independent resolution (pm-AMM resolves by its market authority); depth for large positions; multi-collateral.
**Inherited risks:** pm-AMM is unaudited, has a single upgrade key, centralized resolution; math optimal for random-walk markets, weaker for one-off jumps.

## 3. Demo video storyboard (target 3:00)

| Time | Scene | Voiceover (short) | Proof on screen |
|---|---|---|---|
| 0:00-0:15 | Hook: "You are right about the outcome but need cash today." | One sentence problem | Split: sell vs borrow |
| 0:15-0:35 | Problem and gap | Six EVM teams, none on Solana | Slide with names (from landscape) |
| 0:35-0:55 | Insight | "The pool that prices it also liquidates it. Loans end before markets do." | Diagram |
| 0:55-1:35 | **Live borrow** | Burner wallet; buy YES; borrow; one atomic transaction | Position page, explorer tx |
| 1:35-2:05 | **The schedule** | Borrow limit shrinks over time; runway; margin-call date | Runway chart, `/risk` calculator |
| 2:05-2:35 | **Shock and liquidation** | Chaos push; keeper liquidates; waterfall | Liquidations board, tx, waterfall panel |
| 2:35-2:50 | **Refusals** | Over limit; after cutoff | Error messages |
| 2:50-3:00 | Close | Tagline, links, honesty line | "Unaudited. Devnet." |

## 4. Technical video storyboard (target 3:00)

1. (0:00) Architecture in one slide: program, pm-AMM CPI, SDK, keeper.
2. (0:25) The freshness rule and why (`accrue` first); show the stale refusal.
3. (0:50) Valuation pipeline: reference price, exit value, stress haircut; show vectors test passing.
4. (1:30) Liquidation transaction anatomy: accounts, ALT, CPI swap, balance-delta proceeds, waterfall.
5. (2:10) Monte Carlo result table and the parameter choice.
6. (2:40) Threat model highlights and what is disclosed.

## 5. Submission form text (drafts; edit lengths to the form's limits)

**Title:** `<Brand>`: borrow against your prediction market position.
**One-liner:** Borrow USDC against YES/NO tokens of pm-AMM markets. Loans are priced and liquidated by the same on-chain pool, and every loan ends before its market does.
**Problem:** Prediction-market holders must sell to raise cash and lose the exposure they believed in. Polymarket holders have credit protocols; Solana holders have none.
**What we built:** (bullets from the README). **What is new:** everything; pm-AMM is a third-party dependency, credited.
**Why Solana:** atomic multi-instruction transactions (accrue, deposit, borrow in one), cheap enough for a keeper to run continuously, SPL composability so positions are plain tokens.
**Honesty:** devnet demo; unaudited; caps; inherited pm-AMM risks.

## 6. pm-AMM bounty write-up (one page; the sponsor's criteria in their order)

1. **Traction.** Numbers from the Evidence page with the query/script; wallets, trades, volume, fees on pm-AMM attributable to the app; chaos and team wallets excluded and listed. (State devnet where it is devnet. Do not inflate.)
2. **Why pm-AMM.** The five reasons and the comparison table: order book (no on-chain exit; Gondor needs a centralized engine), LMSR (no expiry-aware volatility term; bounded loss subsidy design), constant-product (LP loss and liquidity not tied to expiry), parimutuel (positions are not tradeable tokens, nothing to collateralize).
3. **Narrative.** Why now: record prediction-market volume; positions are dead capital; EVM credit teams funded; Solana has none.
4. **Depth of integration.** CPI `swap` as the liquidation path; `Market` reads for valuation; `claim_winnings` for settlement; reliance on the dynamic liquidity schedule; fee interplay (2% fee priced into exit value).
5. **Product today.** Link to demo, evidence, tests.
6. **Standalone potential.** Roadmap and market size; extension to Kalshi tokens; revenue (interest spread, liquidation fees).

## 7. Risk report (`docs/risk-report.md`) outline

Model and assumptions; parameters and justification; Monte Carlo method, scenarios, and results tables; sensitivity (latency, jump rate); known limits; operational controls (caps, guardian, force close); disclosure list.

## 8. Evidence dataset spec (`evidence/evidence.json`)

```json
{
  "generatedAt": "...", "cluster": "devnet", "programId": "...", "pmAmmProgramId": "...",
  "steps": [
    { "id": "E01-supply", "signature": "...", "explorer": "...", "tests": ["T-010"],
      "numbers": { "amount": 500.0, "shares": 500.0 } },
    { "id": "E05-borrow", ... },
    { "id": "E09-liquidation", "numbers": { "proceeds": ..., "debtPaid": ..., "bonus": ..., "returned": ... } },
    { "id": "E10-maturity-close", ... },
    { "id": "E11-refusal-over-limit", "error": "ExceedsBorrowLimit", "signatureOrSim": "..." }
  ],
  "counts": { "wallets": 0, "positions": 0, "liquidations": 0, "pmAmmSwaps": 0, "pmAmmVolumeUsdc": 0, "pmAmmFeesUsdc": 0 },
  "excluded": { "teamWallets": [], "chaosSwaps": 0 }
}
```

## 9. Tester outreach (to build real traction)

- Short post: what it is, the 60-second link, ask for one borrow and one repay; offer a quick feedback form.
- Channels: the pm-AMM/Spark Telegram (t.me/sparkdotfun/4496, per the hackathon page), X, friends.
- Provide a "how to get devnet funds" note (burner mode handles it).
- Track by wallet; never ask people to wash trade; record organic vs team.

## 10. Final pre-submit checklist (Tue 08:00-14:00)

- [ ] Repo public; secrets scanned; licence; credits.
- [ ] README, RISKS.md, risk report, evidence, one-pager present.
- [ ] Demo and technical videos public (unlisted is fine if links work logged-out).
- [ ] Live app works in incognito on desktop and phone.
- [ ] Keeper heartbeat fresh; at least one unexpired market with 5+ days left; one fast market live.
- [ ] Wallets topped up for the upkeep period.
- [ ] Form filled; teammates invited; sponsor criteria addressed.
- [ ] Submission confirmation screenshot saved.

## 11. Upkeep through judging (to 15 Dec)

Daily: heartbeat check; create a new fast market if none is live; confirm no position is stuck past `end - 60 s`; top up SOL. Do not deploy risky changes; hotfix only. After judging: decide on mainnet or shutdown plan; publish the retrospective.
