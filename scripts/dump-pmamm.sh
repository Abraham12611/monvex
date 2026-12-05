#!/usr/bin/env bash
# Dump the live pm-AMM program from devnet so local validators can load it at the same ID.
set -euo pipefail
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"
mkdir -p "$(dirname "$0")/../anchor/fixtures"
solana program dump GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y \
  "$(dirname "$0")/../anchor/fixtures/pm_amm.so" --url devnet
ls -l "$(dirname "$0")/../anchor/fixtures/pm_amm.so"
# pm-AMM creates Metaplex metadata for YES/NO mints, so the local validator needs that program too.
solana program dump metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s "$(dirname "$0")/../anchor/fixtures/mpl_token_metadata.so" --url devnet
ls -l "$(dirname "$0")/../anchor/fixtures/"
