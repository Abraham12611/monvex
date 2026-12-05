# System overview

## 1. Components

| ID | Component | Tech | Responsibility |
|---|---|---|---|
| C1 | **pm_credit program** | Rust, Anchor | Custody of collateral, pool accounting, valuation, borrow/repay, liquidation, maturity close, settlement |
| C2 | **pm-AMM program** (third party) | Rust, Anchor (deployed, MIT) | Prices YES/NO tokens, executes swaps, resolves, pays winnings. Program ID `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` on devnet and mainnet |
| C3 | **SDK** `@pmcredit/sdk` | TypeScript | Typed account readers, instruction builders, **risk math port** (bit-compatible with the program), pm-AMM quote helpers, error decoding |
| C4 | **Web app** | Next.js | Markets, borrow flow, positions, earn, liquidations, risk calculator, evidence, demo controls |
| C5 | **Keeper** | Node/TypeScript | Pokes markets (EMA), liquidates, force-closes, writes heartbeat and events |
| C6 | **Indexer/DB** | Postgres (Supabase) + parser in keeper | Event history, evidence counters, price series |
| C7 | **Risk simulator** | Python (numpy/scipy) | Golden test vectors for the math; Monte Carlo of bad-debt frequency; parameter calibration |
| C8 | **Demo services** | Next.js route handlers | Faucet proxy, chaos "whale" trader, fast-market bootstrap (devnet only) |
| C9 | **Scripts** | TypeScript/Node | Deploy, init config and pool, list markets, seed liquidity, evidence run, ALT creation |

## 2. Component map

```mermaid
flowchart LR
  subgraph Users
    H[Holder / Borrower]
    L[Lender]
    J[Judge]
    X[Liquidator]
  end
  subgraph Web[Web app C4 on Vercel]
    UI[Pages + components]
    API[Route handlers: quote, stats, faucet, chaos]
  end
  SDK[SDK C3: builders + risk math + readers]
  subgraph Chain[Solana]
    PC[pm_credit C1]
    PM[pm-AMM C2]
    TOK[SPL Token program]
    ATA[Associated Token program]
  end
  KP[Keeper C5]
  DB[(Postgres C6)]
  SIM[Risk simulator C7]
  RPC[(RPC: Helius / public)]

  H --> UI
  L --> UI
  J --> UI
  X --> UI
  UI --> SDK
  API --> SDK
  SDK --> RPC
  RPC --> PC
  PC -- CPI swap / accrue / claim_winnings --> PM
  PC --> TOK
  PC --> ATA
  KP --> SDK
  KP --> RPC
  KP --> DB
  API --> DB
  SIM -. golden vectors .-> SDK
  SIM -. golden vectors .-> PC
```

## 3. Relationships (who depends on whom)

- **C1 depends on C2** at runtime (CPI: `swap`, `claim_winnings`; account reads of `Market`). It depends on nothing else off-chain. There is **no oracle**.
- **C3 depends on** the generated IDL of C1 and C2, and re-implements the valuation math of C1 (`risk.ts`). Golden vectors from C7 keep them equal.
- **C4 depends on C3** and on the RPC. It never holds user keys except in burner mode (devnet).
- **C5 depends on C3** and on a funded key. It is optional for correctness (anyone can liquidate) but needed for liveness and the demo.
- **C6** is read-only for the app and write-only for the keeper. If C6 is down, the app still works from chain data.
- **C7** is build-time only.

## 4. Core data flows

### F1 Borrow (single transaction)

```
User signs tx:
  ix0 ComputeBudget (limit, price)
  ix1 pm_amm.accrue(market)                   // freshness: sets market.last_accrual_ts = now
  ix2 pm_credit.open_position(listing, side)   // only first time; creates custody + 3 ATAs
  ix3 pm_credit.deposit_collateral(amount)     // user ATA -> custody ATA
  ix4 pm_credit.borrow(amount)                 // reads Market, values collateral, pool -> user
```
`borrow` refuses unless `market.last_accrual_ts == clock.unix_timestamp` (freshness) and the valuation passes.

### F2 Liquidate / force close (single transaction)

```
Keeper or any user signs tx:
  ix0 ComputeBudget
  ix1 pm_amm.accrue(market)
  ix2 pm_credit.liquidate(amount, min_output)
        - re-check health from fresh state (or maturity window)
        - invoke_signed pm_amm.swap(side -> USDC) with custody PDA as signer
        - waterfall: debt, bonus/tip, remainder to borrower, bad debt if any
  (uses an Address Lookup Table to fit the account list)
```

### F3 Poke (keeper, every ~10-15 s per listing)

`pm_amm.accrue` then `pm_credit.poke_market`: reads spot price, updates the EMA with elapsed time.

### F4 Supply / Withdraw

`supply`: transfer USDC to pool vault, mint share tokens. `withdraw`: burn shares, transfer USDC. Both accrue pool interest first.

### F5 Resolved-market settlement (rare)

`settle_resolved`: CPI `claim_winnings` for the position's custody, repay debt, bad debt waterfall, remainder to borrower.

## 5. Trust boundaries

| Boundary | Trust | Mitigation |
|---|---|---|
| pm_credit trusts the pm-AMM **program code** | Single upgrade key, unaudited | Disclose; tiny caps; program ID pinned in `Config`; all pm-AMM accounts validated by owner and by stored mints |
| pm_credit trusts pm-AMM **Market account data** (reserves, l_zero, end_ts) | Data is written by pm-AMM only | Check account owner == pm-AMM program and discriminator; check mints/vault keys match the listing |
| Resolution | Manual, by market authority | Loans end before expiry; resolution never needed for solvency |
| Admin | Can add listings and queue changes | Risk-increasing changes timelocked; guardian can only reduce risk |
| Keeper | Untrusted | Anyone can liquidate; program re-checks everything; `min_output` and EMA floor protect borrower |
| Frontend | Untrusted for safety | Program enforces all rules; UI only simulates |
| RPC | Untrusted for correctness | Transactions simulate before send; state read again in-program |

## 6. Deployment topology

- **Devnet** (judged): program `pm_credit` (new program ID), pm-AMM program (existing), mock USDC `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`, web on Vercel, keeper on an always-on Node host, Postgres on Supabase.
- **Localnet/surfpool**: pm-AMM binary dumped from devnet and loaded as a built-in program; used by all automated tests.
- **Mainnet-fork** (surfpool): real pm-AMM mainnet markets, real USDC mint; used for the evidence run.
- **Mainnet pilot** (stretch): same program, real USDC, caps of a few hundred dollars.

## 7. Non-functional targets

| Property | Target |
|---|---|
| Borrow transaction size | under 1,232 bytes (use ALT if needed) |
| Borrow compute | measured in spike S2; set limit with 20% margin |
| Liquidation latency | keeper detects within 15 s of becoming unhealthy |
| Keeper RPC load | one `getMultipleAccounts` per loop for markets, one `getProgramAccounts` per minute for positions |
| App load | first contentful paint under 2 s; no wallet needed to browse |
| Failure behaviour | any stale or ambiguous state means the program refuses |
