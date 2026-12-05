# pm-AMM integration notes

Everything below comes from the pm-AMM repo files read during planning (sparkfun-labs/pm-amm, MIT) unless marked **ASSUMED**. Anything marked ASSUMED has a spike in Phase 0.

## 1. Identifiers

| | Devnet | Mainnet |
|---|---|---|
| pm-AMM program | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` | same ID |
| USDC | mock `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` (6 dec) | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` |
| Protocol DAO (fee half) | `4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph` (owner of `dao_usdc`) | same |
| Faucet | `POST https://pm-amm-devnet.vercel.app/api/faucet {"wallet": "<addr>"}` returns 1,000 mUSDC (1 claim per wallet per hour) | disabled |
| Reference app | https://pm-amm-devnet.vercel.app/ | |
| Builder kit | https://predict-pm-amm.dev/hackathon.md, llms.txt | |
| Contact | Telegram @mathis_btc | |

Mock USDC mint authority is **not ours**; large devnet liquidity must come from many faucet claims (1,000 per wallet per hour) or a request to the pm-AMM team. Plan for it (spike S4).

## 2. The `Market` account (443 bytes)

Fields we use: `authority`, `market_id`, `collateral_mint`, `yes_mint`, `no_mint`, `vault`, `start_ts`, `end_ts`, `l_zero`, `reserve_yes`, `reserve_no` (Q64.64 / I80F48 stored as u128), `last_accrual_ts`, `cum_*_per_share`, `total_lp_shares`, `resolved`, `winning_side` (0 unresolved, 1 YES, 2 NO), `bump`, `name[64]`, `initial_price_bps`, `group`, `unclaimed_excess_yes/no`.
PDA: `["market", market_id_le_u64]` under the pm-AMM program. Reserves are **virtual** curve counters; real YES/NO SPL tokens exist only in user and LP hands.

### How `MarketView` reads it
- Check `account.owner == config.pm_amm_program`, length 443, Anchor discriminator matches `Market`.
- Deserialize with Anchor `Account<Market>` from a **mirror struct** (copy the field order from `state.rs`; add a unit test that decodes a real devnet account dump) or via `declare_program!` generated types.
- Derive `l_eff = l_zero * sqrt(end_ts - now)` using the same function as pm-AMM (`pm_math::l_effective`; Plan A vendors it, Plan B reimplements `sqrt` in fixed point).
- `P = price_from_reserves(x, y, l_eff) = Phi((y - x) / l_eff)`. Needs `Phi`; implement by table + interpolation (Plan B) or vendored `capital_phi_fixed` (Plan A).

## 3. Freshness: `accrue`

pm-AMM's `swap` calls `accrual::accrue_first(market, now)` and **stored reserves are stale until accrual runs** (the pm-AMM helper notes quoting stale reserves "over-promises +15-80% on a market idle for a day"). `accrue()` is permissionless and sets `last_accrual_ts = now`. **Our rule:** value collateral only when `market.last_accrual_ts == Clock.unix_timestamp`; clients and keepers prepend `pm_amm.accrue`.
**ASSUMED (S1):** `accrue` writes `last_accrual_ts = now` even if no reserves change; two calls in one second are idempotent.

## 4. `swap` (the liquidation and Boost primitive)

Directions: `UsdcToYes`, `UsdcToNo`, `YesToUsdc`, `NoToUsdc`, `YesToNo`, `NoToYes`. Args: `(direction, amount_in: u64, min_output: u64)`.

Account order (from `swap.rs`; use exactly this order in a hand-rolled CPI):
1. `signer` (mut, signer): **our custody PDA**
2. `market` (mut)
3. `collateral_mint`
4. `yes_mint` (mut)
5. `no_mint` (mut)
6. `vault` (mut): pm-AMM market USDC vault
7. `user_collateral` (mut): custody USDC ATA
8. `user_yes` (mut): custody YES ATA
9. `user_no` (mut): custody NO ATA
10. `dao_usdc` (mut): ATA owned by `PROTOCOL_DAO`
11. `creator_usdc` (mut, optional): ATA owned by `market.authority`. **Must be provided unless signer == `market.authority`** (otherwise `Unauthorized`); it must exist (otherwise the fee transfer fails).
12. `token_program`

Behaviour that shapes our design:
- **Fee:** 2% on the USDC leg. For `YesToUsdc`/`NoToUsdc` the fee comes out of the curve output; the user receives `output - fee`; 50% DAO, 50% market authority. Pure YES<->NO swaps are free.
- **Expiry:** `time_remaining > 0` or `MarketExpired`. Reverts when `market.resolved`.
- **Slippage:** `user_receives >= min_output` or `SlippageExceeded`.
- **Solvency guard:** the swap reverts if after the trade `vault < max(yes_supply + reserve_yes, no_supply + reserve_no)`, and USDC-out needs `vault >= output`. A sale can therefore **fail** in unusual pool states; our liquidation must accept a smaller `amount` and retry.
- **Both** `user_yes` and `user_no` must exist and be owned by the signer, whatever the direction (pm-AMM kit gotcha). Hence three custody ATAs.
- **Compute:** pm-AMM's SDK uses a 1.4M budget for "heavy" instructions including swap, while its CLAUDE.md says 400k for mutative instructions. **Measure in S2.**
- **Open issue upstream:** `deposit_liquidity` exceeds 1.4M CU for pools far from 50% (sparkfun-labs/pm-amm#12). That is deposit, not swap, but it signals the math cost grows away from 50%; test swaps at P = 0.1 and 0.9.

## 5. `claim_winnings` and `resolve_market`

- `resolve_market(side)`: authority only, after `end_ts`. There is no oracle, no dispute window, no void path for binary markets (a `void_bet_vault` exists only for bet vaults).
- `claim_winnings`: post-resolution; **burns the signer's entire YES and NO balance** and pays 1 USDC per winning token (the `amount` arg is ignored). This is why Lien uses **per-position custody** (see D-005).
- Markets attached to a group (`market.group != default`) resolve only through the group cascade; Lien **rejects** them at listing.

## 6. What Lien must never do with pm-AMM

- Never rely on the market authority to resolve for Lien to be solvent.
- Never keep a loan open past `end_ts - 60s`.
- Never value collateral from stale reserves.
- Never list a market whose `collateral_mint != config.usdc_mint`.

## 7. How the app creates and seeds demo markets

Via `@pm-amm/sdk`:
```ts
const { marketPda } = await client.send.createMarket({
  name: "SOL above $X by <date>", endTs, initialPriceBps: 5000, depositUsdc: 250,
}); // creator wallet becomes market.authority and receives 1% fee on swaps
```
- Create markets from **our operator wallet** (the authority). Its USDC ATA must exist.
- Seed trading depth: first deposit calibrates `L_0` so `max(x, y) = deposit` (skewed seeds need more USDC for the same depth).
- Resolve demo markets after expiry with `resolveMarket(side)` from the operator wallet; document that this is manual.
- Durations: market >= 300 s. **Fast market:** 2 hours with `borrow_cutoff = 30 min`, `force_close = 20 min`.
- The pm-AMM reference app lists "~46 expired test markets" on devnet: filter to unresolved, future `end_ts`.

## 8. Plan A vs Plan B for the exit quote

| | Plan A (vendored quote) | Plan B (bound) |
|---|---|---|
| Exactness | exact for the current pool state | conservative bound |
| Code | copy `pm_math.rs`, `lut.rs`, relevant `accrual` parts (MIT; attribute) | small, own code |
| Compute | unknown, likely high | low |
| Risk | divergence if pm-AMM upgrades its math | bound might be too loose or too tight |
| Decision | S2 measures CU; if `quote <= 250k CU` and the full borrow tx stays under 1.4M, use A for `borrow`; else B | default |

Liquidation does **not** need a quote: it needs only the swap and its `min_output`.

## 9. TypeScript-side helpers to reuse from pm-AMM

- `@pm-amm/sdk` for `createMarket`, `swap`, `fetchAllMarkets(443)`, `marketState`, math (`priceFromReserves`, `poolValue`, `estimateSwapOutput`, `expectedDailyLvr`).
- `pm-amm-helpers.ts` `quoteSwap(market, direction, amountIn)` for **exact quotes in all six directions** (the app uses it for "Get a position" and for depth displays).
- Burner wallet kit (`burner.ts`, `useBurnerWallet.ts`): each visitor gets a funded devnet wallet. Use it for demo mode.
- Gotchas to respect: Node ESM vs CJS (`.cjs`), browser `Buffer` polyfill file imported first, one copy of `@solana/web3.js`, public devnet RPC 429s (poll every 15 s or more, pause when hidden, batch reads with `getMultipleParsedAccounts`), `send.*` units (human USDC) vs `swap`/`redeemPair` (raw 6-dp).

## 10. Why the pm-AMM (for the write-up)

1. **On-chain, deterministic exit:** the lender can compute exactly what selling collateral returns. An order book (Polymarket/Kalshi/Jupiter Forecast) cannot be consulted on-chain; Gondor needs a centralized engine for that reason.
2. **Built-in volatility term:** the AMM's own model gives `dP = g(P)/sqrt(tau) dW`, the exact object a lender needs for a time-aware haircut. LMSR and constant-product have no such closed form tied to expiry.
3. **Liquidity that decays as `sqrt(T - t)`** is not a nuisance; it is a **schedule** Lien prices into borrow limits ahead of time.
4. **Token pair redeems 1:1 for USDC** (`redeem_pair`), and the vault is solvency-guarded, which bounds what a sale can pull from the pool.
5. **Creator and DAO fees** make market creation economically meaningful, which supports listing real, liquid markets.
6. **Parimutuel/CPMM comparison:** parimutuel positions are not tradeable tokens (nothing to collateralize); CPMM LPs lose unevenly and liquidity does not respect expiry.

## 11. Spikes tied to this document

S1 (IDL + CPI swap from a PDA), S2 (compute + quote vs bound), S3 (localnet with pm-AMM loaded), S4 (devnet seeding), S5 (market decode and accrue semantic). See `04-delivery/02-risk-register.md`.
