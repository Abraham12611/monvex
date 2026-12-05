# On-chain program spec: `pm_credit`

Language: Rust, Anchor (latest stable at install; lock it in `Cargo.lock`). Token program: classic SPL Token (pm-AMM uses `anchor_spl::token`; confirm in spike). All amounts: USDC and outcome tokens use **6 decimals** (pm-AMM: "USDC 6 decimals"; outcome mints are created by pm-AMM; confirm decimals in spike S1).

> Anchor note: the current docs show `CpiContext::new(program_key, accounts)` (a `Pubkey`, not an `AccountInfo`) and `declare_program!(name)` loading `idls/name.json`. Follow the installed version's API; the concept is stable.

## 1. Module layout

```
anchor/programs/pm_credit/src/
  lib.rs                 // program entry, instruction dispatch
  constants.rs           // seeds, scales, bounds
  errors.rs              // PmCreditError
  events.rs              // emitted events
  state/
    config.rs            // Config, Params, PendingParams
    pool.rs              // Pool
    listing.rs           // Listing
    position.rs          // Position
  pmamm/
    mod.rs               // declare_program!(pm_amm) + helpers
    market_view.rs       // MarketView: validated read of the pm-AMM Market account
    quote.rs             // Plan A: vendored pm_math exit quote (optional)
  risk/
    gtable.rs            // const G_TABLE: phi(PhiInv(p)) lookup
    value.rs             // valuation: reference price, exit value, stress, limits, health
    interest.rs          // kinked rate, index accrual
    ema.rs               // EMA update
  instructions/
    admin/               // init_config, init_pool, propose_params, apply_pending, set_guardian_flags,
                         // list_market, set_listing_status, update_listing_caps
    lender/              // supply, withdraw
    borrower/            // open_position, deposit_collateral, borrow, repay, withdraw_collateral, close_position
    keeper/              // poke_market, accrue_interest, liquidate, settle_resolved
    stretch/             // boost (P2)
```

## 2. PDAs

| Account | Seeds | Notes |
|---|---|---|
| `Config` | `["cfg"]` | singleton |
| `Pool` | `["pool"]` | singleton; owns vault and share mint authority |
| Pool USDC vault | ATA of `Pool` PDA for `usdc_mint` | or a token account at `["vault"]` |
| Share mint | `["shares"]` | authority = `Pool` PDA |
| `Listing` | `["list", pm_amm_market]` | one per whitelisted pm-AMM market |
| `Position` | `["pos", listing, owner, side_u8]` | side 0 = YES, 1 = NO |
| Custody authority | `["cust", position]` | PDA that owns the position's token accounts; signs pm-AMM CPIs |
| Custody token accounts | ATAs of the custody authority for YES mint, NO mint, USDC mint | created at `open_position` |

## 3. Accounts (state)

Sizes are estimates; compute the exact `INIT_SPACE` in code.

### `Config` (~600 bytes with padding)
```rust
pub struct Config {
    pub admin: Pubkey,
    pub guardian: Pubkey,
    pub usdc_mint: Pubkey,
    pub pm_amm_program: Pubkey,
    pub params: Params,
    pub pending: Option<PendingParams>,   // params + eta
    pub paused_borrow: bool,
    pub paused_all: bool,
    pub devnet_mode: bool,                // skips the listing timelock; never true on mainnet
    pub bump: u8,
}
pub struct Params {
    // risk
    pub max_ltv_bps: u16,           // default 6000 (60% of stressed exit value)
    pub liq_ltv_bps: u16,           // default 8000
    pub k_x100: u16,                // default 400 (k = 4.0)
    pub horizon_secs: u32,          // default 3600
    pub jump_bps: u16,              // default 500
    pub max_depth_bps: u16,         // collateral <= max_depth_bps/10000 * L_eff (default 500)
    pub price_min_bps: u16,         // 100: refuse if P_side < 1% or > 99%
    pub max_liq_slippage_bps: u16,  // default 1500 (EMA floor on liquidation proceeds)
    // incentives
    pub liq_bonus_bps: u16,         // default 300
    pub maturity_tip_bps: u16,      // default 50
    pub keeper_min_tip: u64,        // default 50_000 (0.05 USDC) from reserve if underwater
    // interest
    pub base_apr_bps: u16,          // default 200
    pub slope1_bps: u16,            // default 800
    pub slope2_bps: u16,            // default 4000
    pub kink_bps: u16,              // default 8000
    pub reserve_factor_bps: u16,    // default 1000
    pub max_util_bps: u16,          // default 9000 (borrow refused above this)
    // limits
    pub ema_tau_secs: u32,          // default 600
    pub min_poke_interval_secs: u32,// default 10
    pub min_debt: u64,              // default 1_000_000 (1 USDC); dust guard
    pub global_debt_cap: u64,       // set small and disclose
    pub supply_cap: u64,
    pub timelock_secs: u32,         // devnet 600, mainnet 86_400
}
```

### `Pool` (~300 bytes)
```rust
pub struct Pool {
    pub usdc_vault: Pubkey,
    pub share_mint: Pubkey,
    pub total_shares: u128,
    pub total_borrow_scaled: u128,   // sum of position debt_scaled
    pub borrow_index: u128,          // scale 1e12, starts 1e12
    pub last_accrual_ts: i64,
    pub reserve: u64,                // logical insurance (USDC), part of vault balance
    pub bad_debt_written_off: u64,   // lifetime
    pub total_interest_accrued: u64, // lifetime, for stats
    pub bump: u8,
}
```
Derived: `borrows = total_borrow_scaled * borrow_index / 1e12`; `assets = vault_balance + borrows - reserve`; `share_price = assets / total_shares`; `util = borrows / (vault_balance + borrows)`.

Share-inflation protection: mint a dust amount of shares (for example 1,000 raw) to a dead address at first supply, and use `assets + 1`, `shares + 1000` virtual offsets in the conversion.

### `Listing` (~350 bytes)
```rust
pub struct Listing {
    pub market: Pubkey,            // pm-AMM Market PDA
    pub yes_mint: Pubkey,
    pub no_mint: Pubkey,
    pub pm_vault: Pubkey,          // pm-AMM market USDC vault
    pub market_authority: Pubkey,  // creator-fee recipient (needed for swap CPI)
    pub end_ts: i64,
    pub status: ListingStatus,     // Pending | Active | BorrowClosed (derived) | WindDown | Closed
    pub borrow_cutoff_secs: u32,   // before end_ts
    pub force_close_secs: u32,     // before end_ts; must be < borrow_cutoff_secs
    pub max_collateral: u64,       // total tokens across positions (per side combined)
    pub max_debt: u64,
    pub collateral_yes: u64,       // running totals
    pub collateral_no: u64,
    pub debt_scaled: u128,
    pub ema_yes_1e9: u64,          // EMA of YES price, scale 1e9
    pub ema_ts: i64,
    pub bump: u8,
}
```
Derived state (computed, not stored): `phase(now) = BorrowOpen | BorrowClosed (now >= end - cutoff) | ForceClose (now >= end - force_close) | Ended (now >= end)`.

Constraint: `end_ts - force_close_secs - 60 > now` at listing, and `force_close_secs >= 600` on mainnet (devnet fast market uses 1,200 s with a 2-hour market). Rationale: pm-AMM refuses `swap` at or after `end_ts`.

### `Position` (~200 bytes)
```rust
pub struct Position {
    pub owner: Pubkey,
    pub listing: Pubkey,
    pub side: u8,                  // 0 YES, 1 NO
    pub collateral: u64,           // tokens in custody
    pub debt_scaled: u128,         // debt = debt_scaled * pool.borrow_index / 1e12
    pub opened_ts: i64,
    pub last_action_ts: i64,
    pub status: PositionStatus,    // Open | Closed | Liquidated | MaturityClosed | Settled
    pub bump: u8,
    pub custody_bump: u8,
}
```

## 4. Instructions

Common checks for every instruction touching a listing: `listing.market == market.key()`, `market.owner == config.pm_amm_program`, mint accounts equal the stored `yes_mint`/`no_mint`/`pm_vault`, token program is the SPL Token program, not `paused_all`.

**Freshness rule:** instructions that value collateral require `market.last_accrual_ts == Clock.unix_timestamp`. The client (or keeper) prepends `pm_amm.accrue`. If not fresh: `StaleMarketState`.

### 4.1 Admin

| Ix | Who | Effect | Key checks |
|---|---|---|---|
| `init_config(params, guardian)` | deployer once | create `Config`; admin = signer | usdc mint exists, params in bounds |
| `init_pool()` | admin once | create `Pool`, vault, share mint; set metadata via Metaplex (optional) | |
| `propose_params(new)` | admin | If every changed field moves in the **safe direction**, apply now; else store `pending` with `eta = now + timelock_secs` | direction table below |
| `apply_pending()` | anyone | apply if `now >= eta` | |
| `cancel_pending()` | admin or guardian | clear | |
| `set_flags(paused_borrow, paused_all)` | guardian may only set to `true`; admin may set either | | |
| `list_market(args)` | admin | Create `Listing` in `Pending` (or `Active` if `devnet_mode`); validates the pm-AMM market | owner, discriminator and length 443; `!resolved`; `l_zero > 0`; `!is_attached_to_group` (group == default); `collateral_mint == usdc_mint`; `end_ts - now >= cutoff + 2h` (devnet fast market exempt via smaller cutoff); creator USDC ATA exists |
| `set_listing_status(status)` | admin: any; guardian: only `WindDown`/`Closed` | | |
| `update_listing_caps(...)` | admin (increases timelocked), guardian (decreases only) | | |

**Safe-direction table** (applied immediately): `max_ltv` down, `liq_ltv` down, `k` up, `horizon` up, `jump` up, `max_depth` down, caps down, `liq_bonus` unchanged-or-down, `max_util` down, `price_min` up. Anything else is timelocked.

### 4.2 Lender

- `supply(amount)`: accrue pool; `shares = amount * (total_shares + OFFSET) / (assets + 1)`; transfer USDC user to vault; mint shares. Checks: `amount > 0`, `supply_cap`, not `paused_all`.
- `withdraw(shares)`: accrue pool; `amount = shares * (assets + 1) / (total_shares + OFFSET)`; require `amount <= vault_balance - 0`; burn shares; transfer USDC vault to user (Pool PDA signs). Error `PoolLiquidityLow` if not enough cash.

### 4.3 Borrower

- `open_position(side)`: init `Position`, custody authority PDA is derived (no account data), init three custody ATAs (yes, no, usdc). Payer = owner. Checks: listing `Active`, phase `BorrowOpen`.
- `deposit_collateral(amount)`: transfer `side` tokens from user ATA to custody ATA; `position.collateral += amount`; `listing.collateral_{side} += amount`. Checks: phase not `ForceClose`/`Ended`; `listing.max_collateral`; depth cap (see 03-risk-engine); not `paused_all`.
- `borrow(amount)`: checks in order:
  1. not `paused_borrow`/`paused_all`; listing `Active`; phase `BorrowOpen` (else `BorrowWindowClosed`);
  2. market not resolved; freshness rule;
  3. accrue pool and read `Market` via `MarketView`;
  4. `valuation = risk::value::evaluate(...)` (see 03-risk-engine); require `P_side` within `[price_min, 1 - price_min]` (`PriceOutOfRange`);
  5. `new_debt = current_debt + amount >= min_debt`; `new_debt <= valuation.borrow_limit` (`ExceedsBorrowLimit`);
  6. `listing.debt + amount <= listing.max_debt`; pool `global_debt_cap`; utilization after borrow `<= max_util`; vault cash `>= amount` (`PoolLiquidityLow`);
  7. effects: `debt_scaled += amount * 1e12 / index` rounded **up**; `pool.total_borrow_scaled` and `listing.debt_scaled` updated; transfer USDC pool to user (Pool PDA signs); emit `Borrowed`.
- `repay(amount)`: accrue; `amount = min(amount, debt)` (use `u64::MAX` for all); transfer USDC user to vault; reduce scaled debt rounding **down** the reduction in the user's disfavour. Always allowed except `paused_all`.
- `withdraw_collateral(amount)`: accrue; if `debt > 0`, require freshness and `debt <= borrow_limit_after` (stricter than liquidation threshold) and phase not `ForceClose`; custody PDA signs transfer to user ATA.
- `close_position()`: requires `debt == 0` and `collateral == 0`; closes custody ATAs (rent to owner) and the `Position`.

### 4.4 Keeper (permissionless)

- `accrue_interest()`: updates `Pool.borrow_index`, `reserve`, `last_accrual_ts`.
- `poke_market()`: requires freshness; `P = price_from_reserves`; `dt = now - ema_ts`, require `dt >= min_poke_interval`; `alpha = dt / (dt + ema_tau)`; `ema += alpha * (P - ema)`; store. First poke sets `ema = P`.
- `liquidate(amount, min_output)` (reason chosen by program):
  - `Unhealthy` when `debt > liq_value` (fresh valuation).
  - `Maturity` when `now >= end_ts - force_close_secs` and `now < end_ts - 60`.
  - Else `PositionHealthy`.
  - Steps: accrue pool; fetch fresh valuation; `amount <= position.collateral`; CPI `pm_amm.swap(direction = {YesToUsdc|NoToUsdc}, amount_in = amount, min_output)` signed by custody PDA (accounts per 04-pm-amm-integration); compute proceeds as the **balance delta** of the custody USDC ATA (never trust the instruction argument); **EMA floor**: require `proceeds >= amount * P_side_ema * (1 - fee) * (1 - max_liq_slippage)` unless position is underwater by more than the floor (then allow, see risk engine); waterfall (below); update totals; if collateral hits 0 close the economic position (`status` set) and sweep.
  - **Waterfall** (all USDC, rounded against the borrower):
    1. `debt_paid = min(proceeds_net_of_tip, debt)`; transfer to pool vault; reduce `debt_scaled`.
    2. `Unhealthy`: `bonus = min(liq_bonus_bps * proceeds / 1e4, proceeds - debt_paid)` to the liquidator. `Maturity`: `tip = maturity_tip_bps * proceeds / 1e4` to the caller (taken first).
    3. Remainder to the owner's USDC ATA (created if needed, rent paid by caller).
    4. If `proceeds < debt`: shortfall `S = debt - debt_paid`; if `bonus == 0` and `keeper_min_tip > 0` pay the tip from `reserve`; write off `S`: `reserve -= min(S, reserve)`; remainder reduces `assets` via `bad_debt_written_off += rest`; emit `BadDebt`.
- `settle_resolved()`: requires `market.resolved`; CPI `pm_amm.claim_winnings` signed by custody (it settles the custody's whole YES+NO balance, which is that position only); proceeds then the same waterfall (no bonus, small tip); close the position.

### 4.5 Stretch: `boost`

`boost(side, margin_usdc, target_x100)`: pool lends `extra = margin * (target - 1)`; one CPI swap `UsdcToYes/No` for `margin + extra`; collateral = tokens received; debt = `extra`; require `debt <= borrow_limit` after; atomic. Needs one valuation and one swap in one instruction; budget compute accordingly.

## 5. Events (Anchor `emit!`)

`ConfigInitialized`, `ParamsProposed{eta}`, `ParamsApplied`, `ListingCreated`, `ListingStatusChanged`, `Supplied{owner, amount, shares}`, `Withdrawn`, `PositionOpened`, `CollateralDeposited`, `Borrowed{owner, amount, debt_after, limit, hf_bps}`, `Repaid`, `CollateralWithdrawn`, `PositionClosed`, `Liquidated{reason, proceeds, debt_paid, bonus_or_tip, returned, shortfall}`, `MarketPoked{p, ema}`, `BadDebt{shortfall, from_reserve, from_lenders}`, `SettledResolved`.
All amounts are raw u64 USDC. The indexer relies on these names; do not rename without updating C5/C6.

## 6. Errors (`PmCreditError`)

`Unauthorized`, `Paused`, `InvalidMarket`, `MarketResolved`, `MarketAttachedToGroup`, `ListingNotActive`, `BorrowWindowClosed`, `ForceCloseWindow`, `MarketEnded`, `StaleMarketState`, `PriceOutOfRange`, `ExceedsBorrowLimit`, `DepthCapExceeded`, `ListingDebtCap`, `GlobalDebtCap`, `SupplyCap`, `PoolLiquidityLow`, `UtilizationTooHigh`, `PositionHealthy`, `NotMatured`, `DebtOutstanding`, `CollateralOutstanding`, `Dust`, `SlippageFloor`, `MathOverflow`, `InvalidParams`, `TimelockActive`, `NothingToDo`.
Map each to a human string in the SDK (`errors.ts`) and the UX doc.

## 7. Transaction size and compute

- A `liquidate` transaction carries about 25 accounts. Use a v0 transaction with an **Address Lookup Table** holding static accounts (config, pool, vault, share mint, programs, mints). The ALT is created by `scripts/create-alt.ts`; its address is in config.
- Compute limit: set per instruction from measured values (spike S2); add 20% margin; set a priority fee from the RPC's recommended fee.
- pm-AMM `swap` is "heavy" in its own SDK (1.4M compute budget); the real figure is unknown until measured. If `swap + valuation` exceeds 1.4M, use Plan B valuation and a lighter `liquidate` that skips the exact quote (it does not need one: it only needs the swap).

## 8. Math conventions

- Scales: price `1e9` (u64), index `1e12` (u128), bps `1e4`. Intermediate products in `u128`; use checked ops; `MathOverflow` on failure.
- **Rounding rule:** anything that increases what the user can take (value, limit, withdrawal) rounds **down**; anything that increases what the user owes rounds **up**.
- `g(P)` table: 1,025 entries on a uniform grid of `P` in `[0, 1]`, linear interpolation, values scaled `1e9`; generated by `risk-sim/gen_gtable.py` and checked in; golden test compares to scipy at 10,000 random points (tolerance stated in the test). Clamp use to `P in [price_min, 1 - price_min]` where the table is accurate.
- `sqrt`: integer square root on scaled values (Newton), tested against Python.

## 9. Build, IDL, and CPI wiring

1. `anchor build` produces the IDL for `pm_credit` (feeds the SDK).
2. The pm-AMM IDL goes in `anchor/idls/pm_amm.json` and is loaded with `declare_program!(pm_amm)`. Source of the IDL: the published `@pm-amm/sdk` package or the repo build output (spike S1). Fallback: hand-roll the CPI with `invoke_signed` using the `swap` discriminator `sha256("global:swap")[0..8]` and the account order from `swap.rs` (listed in `04-pm-amm-integration.md`).
3. Program IDs: new keypair for `pm_credit`; never reuse the pm-AMM ID.
4. Upgrade authority: a dedicated key; document it in the risk disclosure.
