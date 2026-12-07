# Environments and wallets

## Wallets

Averon must not use any Monvex key (`keys/pm_credit-keypair.json`, operator `4ACQRc…`, keeper, guardian, chaos-whale, dripper, faucet-*).

| Wallet | File | Purpose | Funding |
|---|---|---|---|
| `averon-operator` | `averon/keys/averon-operator.json` (git-ignored) | Creates, seeds and resolves pm-AMM mirror markets; receives creator fees; deploys the router program if that stretch happens | Mainnet: Q2 budget (0.3 SOL + ~$150 USDC) sent by the user. Devnet: pm-AMM faucet + devnet airdrop |
| `averon-test` | `averon/keys/averon-test.json` (git-ignored) | Our own test trades through the UI (kept separate so traction numbers can exclude it) | Small mainnet USDC from the operator |

Creation (on the Codespace, laptop gets a copy):

```bash
mkdir -p /workspaces/monvex/averon/keys
solana-keygen new --no-bip39-passphrase -s -o /workspaces/monvex/averon/keys/averon-operator.json
solana-keygen new --no-bip39-passphrase -s -o /workspaces/monvex/averon/keys/averon-test.json
solana-keygen pubkey /workspaces/monvex/averon/keys/averon-operator.json
```

Rules:
- Never set either key as the Codespace's default `solana config` keypair (that stays Monvex's). Always pass `--keypair` / load the file explicitly in scripts.
- `averon/keys/` is in `.gitignore` before the files are created.
- Back up both files to the laptop (`scripts/cs.ps1 pull-artifact`) and to the user's password manager.
- The public keys are recorded in the progress tracker.

## Environments

| Env | Network | Venues live | Used for |
|---|---|---|---|
| `dev` | devnet for pm-AMM, mainnet read APIs for others | quotes from all; trades on pm-AMM devnet only | building, tests |
| `prod` | mainnet | quotes from all; trades on pm-AMM + Jupiter | demo and traction |

## Env vars (Vercel project `averon`)

| Var | Public? | Example |
|---|---|---|
| `NEXT_PUBLIC_CLUSTER` | yes | `mainnet-beta` |
| `NEXT_PUBLIC_RPC_URL` | yes (Helius URL with a key restricted by domain) | |
| `NEXT_PUBLIC_USDC_MINT` | yes | mainnet `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`; devnet mUSDC `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` |
| `JUPITER_API_KEY` | no | optional (Q3) |
| `DFLOW_API_KEY` | no | optional (Q3) |
| `HELIUS_API_KEY` | no | server-side reads |

No operator key in Vercel.
