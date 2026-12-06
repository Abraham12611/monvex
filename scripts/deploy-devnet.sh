#!/usr/bin/env bash
# Deploy (or upgrade) pm_credit to devnet from the build box. Needs ~3.5 SOL (rent) plus a
# temporary buffer of similar size on the deployer (~/.config/solana/id.json).
set -euo pipefail
cd "$(dirname "$0")/../anchor"
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"
solana config set --url "${PMC_RPC_URL:-https://api.devnet.solana.com}" >/dev/null
echo "deployer: $(solana address)  balance: $(solana balance)"
anchor build
solana program deploy target/deploy/pm_credit.so \
  --program-id target/deploy/pm_credit-keypair.json \
  --with-compute-unit-price 10000 \
  --max-sign-attempts 30
solana program show "$(solana-keygen pubkey target/deploy/pm_credit-keypair.json)"
