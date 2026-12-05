# Hackathon brief

Source: https://hackathons.solana.com/hackathons/perps-and-prediction-markets (fetched 4 Dec 2026).

## Dates

| Event | When |
|---|---|
| Submissions close | Tue 8 Dec 2026, 4:00 pm ET (= 22:00 CET) |
| Judging | through 15 Dec 2026 |
| Edits | allowed until submissions close |

## Prize structure

**Main track, $50,000 from the Solana Foundation, six places:**
$9,900, $9,000, $8,500, $8,000, $7,500, $7,100.

**Sponsor bounty (separate judging, separate payout): "Best use of the pm-AMM by PREDICTSpark", $1,000.**
- It is an **investment** in the project (not a grant), plus Spark support to raise up to $25,000 on Backable.
- Eligibility: the pm-AMM must be a **core part** of the product, not a side feature or a mock. Working code, a **public repo**, and a **short demo**.
- If nobody clears the eligibility bar, no winner is picked.
- Judging criteria, in the sponsor's stated order of weight:
  1. **Traction (biggest weight):** real on-chain users, trades, volume, fees on the pm-AMM.
  2. **Why the pm-AMM:** show you understand it; explain why it beats order book, LMSR, constant-product AMM, parimutuel.
  3. **Narrative:** why this matters, why now.
  4. **Depth of pm-AMM integration.**
  5. **Product today:** works end to end.
  6. **Standalone potential.**
- The sponsor's builder kit says the jury wants "a working app anyone can open and use (a deployed URL on devnet, ideally with burner wallets so the jury can trade in one tap), plus its repo. A demo video is a bonus, not a substitute."

**Free infrastructure (not judged, mention in submission if used):**
- Helius: Developer plan, 1 month. Sign up at dashboard.helius.dev, then message @bradyowen on Telegram.
- OrbitFlare: Developer plan, 7 days. Sign up, then open a Discord support ticket.

## Main-track judging (one question)

> "Could this be a real product that people will actually use?"

Judges look for: a real user and problem, a working end-to-end demo, a reason it belongs on Solana, quality of execution. If extending an existing project, say what is new.

## Submission requirements

- Register, then "Submit Project" before the deadline.
- At least one link: GitHub, live demo, or video. **We provide all three.**
- One submission per team. Teammates invited from the submit form.
- Work must be built **during** the hackathon. Open-source components are fine if disclosed (we disclose: pm-AMM program and SDK, Anchor, SPL, Pyth is not used).
- Winners are contacted through the site.

## Submission checklist (copy into the tracker; details in `04-delivery/03-submission-kit.md`)

- [ ] Registered on the hackathon site
- [ ] Public GitHub repo, README with architecture, run instructions, and honest limits
- [ ] Deployed devnet web app, burner-wallet mode so judges can try it in one tap
- [ ] Demo video (target 3 minutes) plus a short technical video (target 3 minutes)
- [ ] Risk disclosure document (unaudited, caps, inherited pm-AMM risks)
- [ ] Evidence dataset: transaction signatures for deposit, borrow, repay, liquidation, maturity close
- [ ] "Why pm-AMM" write-up (one page, compares order book, LMSR, CPMM, parimutuel)
- [ ] Traction numbers (users, trades, volume, fees on pm-AMM) with the query that produced them
- [ ] What-is-new statement (everything is new; pm-AMM program and SDK are third-party and credited)
- [ ] Mention Helius/OrbitFlare if used

## The benchmark bar (from the Stocklana winners in `Sample/`)

What the winning submissions did that we must match or beat:

| Practice | Roster Finance (1st) | Draw (2nd) | Cresco (3rd) | What we do |
|---|---|---|---|---|
| One structural insight stated plainly | "Nobody borrowed, so nobody can be liquidated" | "Draw turns a borrow into a checkout" | "The UI is not the guard; the capital path is" | "The pool that prices the collateral is the pool that liquidates it; and no loan outlives its market" |
| Outside numbers in the problem statement | 19% of the week; $376B perps vs $7.5B spot | securities-backed lending is private-bank only | n/a | UMA concentration, $285M Drift, six EVM lending teams, see research brief |
| On-chain proof | 14 live markets; invariant tests after each tx | mainnet-fork signatures; 29 tests on the risk file | devnet program with confirmed receipts | Devnet and mainnet-fork signatures for every lifecycle event; Rust + Python cross-check; Monte Carlo bad-debt results |
| Risk as a product decision | writers lock collateral; fees at buy only | lends 35% where Kamino allows 55% | refuse by default | LTV derived from the pm-AMM's own volatility and time to expiry; borrow cutoff and forced maturity close |
| "What is real vs not" section | yes | yes (documented inherited freeze authority) | "what is proven today" | yes, see submission kit |
| Integration surface | quote + buy API | two-line JS embed | n/a | TypeScript SDK and a quote endpoint |
| Fail-closed demos | `QuoteMoved` | peg guard refuses | `REFUSE` | borrow refused near expiry; stale-accrual refusal; over-limit refusal; all shown in video |
