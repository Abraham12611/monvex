# Frontend architecture (`apps/web`)

## 1. Stack

Next.js (App Router) + TypeScript (strict) + Tailwind + shadcn/ui + lucide icons. Solana: `@solana/web3.js`, `@solana/wallet-adapter-react` (+ UI), `@anchor-lang/core`, `@pm-amm/sdk`, `@pmcredit/sdk`. Data fetching: TanStack Query. Charts: Recharts (or visx). Forms: react-hook-form + zod. Tests: Vitest (units), Playwright (e2e, includes a mobile viewport). Package manager: pnpm. Versions: latest stable at install, locked by lockfile.

pm-AMM's own app uses the same stack (Next.js, Tailwind, shadcn/ui, wallet-adapter), so its reference code is directly reusable.

## 2. Directory layout

```
apps/web/src/
  app/
    layout.tsx, globals.css, page.tsx                 // landing
    markets/page.tsx, markets/[listing]/page.tsx
    positions/page.tsx, positions/[position]/page.tsx
    earn/page.tsx, liquidations/page.tsx, risk/page.tsx
    evidence/page.tsx, docs/page.tsx, demo/page.tsx, admin/page.tsx
    boost/[listing]/page.tsx                          // P2
    api/{quote,stats,positions,history,faucet,chaos,keeper/status,health}/route.ts
  brand.ts
  polyfills.ts                                        // Buffer; imported first, then dynamic import("./App")
  lib/
    config.ts                // cluster, program ids, mint, ALT, brand
    rpc.ts                   // connection, retry, batching, visibility-aware polling
    wallet/                  // adapter provider + burner provider (devnet only)
    tx/                      // builders: borrowFlow, repayFlow, withdrawFlow, liquidateFlow, supplyFlow, takePosition
    errors.ts                // decode Anchor/program errors -> UX strings
    format.ts                // USDC, %, durations, addresses
  components/
    layout/{TopBar,Footer,NetworkBadge,WalletChip,DisclosureBanner}.tsx
    market/{MarketCard,MarketTable,PriceChart,ScheduleChart,DepthPanel,PoolPanel,StatusBadge}.tsx
    borrow/{BorrowPanel,TakePositionStep,DepositBorrowStep,LimitSlider,TxSummary,RefusalNotice}.tsx
    position/{PositionCard,HealthBar,RunwayChart,ActionModal,WaterfallPanel,HistoryTable}.tsx
    earn/{SupplyForm,WithdrawForm,PoolStats,LiquidityReturnSchedule}.tsx
    liquidations/{LiquidationTable,KeeperStatus,LiquidateButton}.tsx
    risk/{Explainer,Calculator,ParamsTable,SimulationSummary}.tsx
    demo/{Faucet,ChaosPanel,FastMarketLink}.tsx
    ui/                       // shadcn primitives
  hooks/
    useListings, useMarketState, usePositions, usePool, useQuote, useTx, useNow
  styles/
```

## 3. State and data rules

- **Source of truth is the chain.** Reads go through one `rpc.ts` with: `getMultipleAccounts` batching, 15 s polling, pause when the tab is hidden, exponential backoff on 429. Server `api/*` routes may cache reads; they must never cache data that feeds a transaction.
- **`useNow()`** ticks every second for countdowns; all time-based UI derives from it so the schedule chart and phase badges stay consistent.
- **Risk math** comes only from `@pmcredit/sdk` (`risk.ts`). UI never reimplements formulas.
- **Optimistic UI is off.** Show "pending", then refetch affected accounts after confirmation.

## 4. Transaction building (all flows)

Every flow follows the same pipeline in `lib/tx`:

1. Fetch fresh accounts (market, listing, pool, position).
2. Prepend `ComputeBudget` (limit from SDK constants, price from RPC).
3. Prepend `pm_amm.accrue(market)` where the program needs freshness.
4. Add program instructions in order (`open_position` only if the position does not exist).
5. **Simulate** (`simulateTransaction`); on failure decode the error with `errors.ts` and show the human message plus logs in an expander.
6. Sign (wallet adapter or burner) and send; confirm at `confirmed`; refetch.

Flows: `takePosition` (pm-AMM swap, app-tagged memo), `borrowFlow`, `repayFlow`, `addCollateralFlow`, `withdrawFlow`, `closeFlow`, `supplyFlow`, `withdrawSupplyFlow`, `liquidateFlow`, (P2) `boostFlow`.

## 5. Wallet modes

| Mode | When | Details |
|---|---|---|
| **Burner** | Devnet only, default for first visit | Browser-generated key in `localStorage`, auto-funded via `/api/faucet` (mUSDC + SOL); reuse pm-AMM `burner.ts` and `useBurnerWallet.ts`. A clear "demo wallet" chip; export key button. Never compiled into mainnet builds (`NEXT_PUBLIC_CLUSTER` guard + dead-code elimination). |
| **Phantom/Solflare** | Always | wallet-adapter. |

## 6. Key components (behaviour contracts)

### `BorrowPanel` (market detail, right column)
- **Step 1, Get a position:** shows the user's YES/NO balance; "Buy YES with X USDC" uses pm-AMM `quoteSwap` for exact output and fee; builds the swap with a 1% min-out; tagged memo.
- **Step 2, Deposit and borrow:** side picker, collateral input (max button), `LimitSlider` from 0 to `borrowLimit`, with two markers: **hold-to-cutoff** and **maximum**. Below: liquidation price, margin-call date, interest APR, fees. Primary button text includes the amount ("Borrow 120.00 USDC"). Disabled reasons shown under it.
- Calls `/api/quote` or the SDK directly (client-side) with debounce 300 ms; re-quotes every 15 s; shows a "quote refreshed" flash.

### `HealthBar`
Segmented bar with labelled thresholds (see UX doc for states), tooltip with the numbers; includes the HF value and the text label (never color only).

### `RunwayChart` / `ScheduleChart`
Time on x (now to `end_ts`), borrow limit and liquidation value on y (USDC), debt as a horizontal line, vertical markers for cutoff and force close. The point where `liq_value` crosses debt is annotated "margin call (at constant price)". Data: `risk.runway()`. Text alternative below the chart lists the three key dates.

### `LiquidateButton`
Builds exactly the keeper's transaction. If simulation shows the position is healthy it is disabled with the reason. On success shows the waterfall and the bonus earned.

### `ChaosPanel` (devnet)
Buttons "Push price down 10%" / "Push price up 10%"; calls `/api/chaos`; shows resulting price and the position's new health. Labelled "Test tooling".

## 7. Performance and RPC discipline

- Use a dedicated RPC for production (Helius/OrbitFlare free plans are offered by the hackathon); public devnet RPC rate-limits.
- Batch reads; do not poll per component; central query cache keys per account.
- Charts use memoized series; computing `risk.runway` is O(steps) with steps <= 200.

## 8. Testing

- **Unit (Vitest):** formatters, error decoding, `risk.ts` against `risk-sim/vectors.json`.
- **Component:** HealthBar thresholds, LimitSlider markers.
- **E2E (Playwright)** against devnet or a local validator: golden path J-01, refusals (over-limit, after cutoff), liquidation via chaos, position close. One mobile viewport pass.
- **Accessibility:** automated axe check on the main pages.

## 9. Deployment

- Vercel project; env vars from `03-tech/03-environments-and-config.md`; preview deployments per branch; production alias set at submission time; **freeze deploys 2 hours before submitting**.
- OG image and metadata generated from `brand.ts`.
