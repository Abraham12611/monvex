# Environments and configuration

## 1. Environments

| Env | Chain | pm-AMM | USDC | Used for |
|---|---|---|---|---|
| `local` | surfpool/LiteSVM localnet | `.so` dumped from devnet, loaded at the same program ID | a mint we create (6 decimals) | all automated tests |
| `fork` | surfpool mainnet fork | real mainnet pm-AMM and markets | real USDC mint | evidence run against real markets |
| `devnet` | Solana devnet | `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y` | mock `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` | **judged demo** |
| `mainnet` (stretch) | mainnet-beta | same program ID | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` | tiny-cap pilot only |

pm-AMM uses the **same program ID on devnet and mainnet**; it is selected by the cluster. Always pass the collateral mint matching the cluster. Never paste a mainnet secret key into a devnet tool.

## 2. Wallets and keys (devnet)

| Key | Purpose | Funding | Stored |
|---|---|---|---|
| `deployer` | deploys and upgrades `pm_credit`; **upgrade authority** | 5-10 SOL devnet | `keys/deployer.json` (git-ignored) |
| `admin` | `Config.admin` | 1 SOL | `keys/admin.json` |
| `guardian` | `Config.guardian` | 0.5 SOL | `keys/guardian.json` |
| `operator` | creates demo pm-AMM markets (is `market.authority`), seeds depth; must hold a USDC ATA | 2 SOL + mUSDC | `keys/operator.json` |
| `lender-seed` | supplies initial pool USDC | mUSDC | `keys/lender.json` |
| `keeper` | liquidations and pokes | 2 SOL | host secret |
| `whale` | chaos bot trades | mUSDC | server secret |
| `faucet-wallets/*` | many generated wallets to claim 1,000 mUSDC each per hour | 0.02 SOL each (or the pm-AMM drip) | `keys/faucet/` |

Devnet SOL: public airdrops are rate-limited per IP; use `solana airdrop` sparingly, a web faucet, or ask organisers (the pm-AMM kit says to ask, not loop). Rent for a pm-AMM market is about 0.05 SOL each.

## 3. Environment variables

`.env.example` (names only; real values never committed):

```
# --- shared ---
PMC_CLUSTER=devnet                       # local | devnet | mainnet-beta
PMC_RPC_URL=                             # dedicated RPC (Helius/OrbitFlare); fallback public
PMC_PROGRAM_ID=                          # pm_credit program id
PM_AMM_PROGRAM_ID=GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y
PMC_USDC_MINT=3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ   # devnet mock; mainnet EPjFWdd5...
PMC_ALT_ADDRESS=                         # address lookup table

# --- web (browser-safe) ---
NEXT_PUBLIC_CLUSTER=devnet
NEXT_PUBLIC_RPC_URL=
NEXT_PUBLIC_PROGRAM_ID=
NEXT_PUBLIC_USDC_MINT=
NEXT_PUBLIC_BRAND_NAME=Monvex
NEXT_PUBLIC_DEMO_MODE=1                  # burner wallets, /demo page; must be 0 on mainnet

# --- web (server only) ---
DATABASE_URL=
SUPABASE_SERVICE_KEY=
FAUCET_OPERATOR_KEYPAIR=                 # SOL drip
CHAOS_WHALE_KEYPAIR=
CHAOS_SECRET=

# --- keeper ---
KEEPER_KEYPAIR=
KEEPER_DRY_RUN=0
POLL_MS=10000
MAX_PRIORITY_FEE=
```

## 4. Protocol configuration (initial values; see risk engine for rationale)

| Param | Devnet | Mainnet pilot |
|---|---|---|
| `max_ltv_bps` | 6000 | 5000 |
| `liq_ltv_bps` | 8000 | 7500 |
| `k_x100` | 400 | 500 |
| `horizon_secs` | 3600 | 7200 |
| `jump_bps` | 500 | 1000 |
| `max_depth_bps` | 500 | 300 |
| `liq_bonus_bps` | 300 | 300 |
| `maturity_tip_bps` | 50 | 50 |
| `reserve_factor_bps` | 1000 | 1000 |
| `ema_tau_secs` | 600 | 900 |
| `min_debt` | 1 USDC | 5 USDC |
| `global_debt_cap` | 5,000 mUSDC | **200 USDC** |
| `supply_cap` | 10,000 mUSDC | **300 USDC** |
| `timelock_secs` | 600 | 86,400 |
| `devnet_mode` | true | false |

Per-listing (devnet fast market): `borrow_cutoff = 1,800 s`, `force_close = 1,200 s`, 2-hour life. Per-listing (normal): `borrow_cutoff = 86,400 s`, `force_close = 21,600 s`. Mainnet-pilot values are proposals to revisit after calibration.

## 5. Addresses to record on day one (fill in `04-progress-tracker.md`)

`pm_credit` program ID, Config PDA, Pool PDA, share mint, ALT, each Listing PDA and its pm-AMM market, operator and keeper public keys, Vercel URLs, Supabase project ref, keeper host URL.

## 6. Reproducibility

`scripts/` plus `.env.example` must let a stranger go from clone to a running local stack:
```
pnpm install
pnpm run build:program
pnpm run test
pnpm run dev:web
```
`README` documents each step and the expected output; it is tested once from a clean machine (or clean container) before submission.
