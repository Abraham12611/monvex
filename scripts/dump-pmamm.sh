#!/usr/bin/env bash
# Dump the live pm-AMM program from devnet so local validators can load it at the same ID.
set -euo pipefail
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"
mkdir -p "$(dirname "$0")/../anchor/fixtures"
solana program dump GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y \
  "$(dirname "$0")/../anchor/fixtures/pm_amm.so" --url devnet
ls -l "$(dirname "$0")/../anchor/fixtures/pm_amm.so"
