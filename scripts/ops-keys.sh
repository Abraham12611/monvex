#!/usr/bin/env bash
# Create (if missing) and fund the devnet operational wallets: dripper (SOL for demo users) and keeper.
set -euo pipefail
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"
cd "$(dirname "$0")/../keys"
for k in dripper keeper; do
  [ -f "$k.json" ] || solana-keygen new --no-bip39-passphrase -s -o "$k.json" >/dev/null
done
fund() { # name min target
  local pk bal; pk=$(solana-keygen pubkey "$1.json"); bal=$(solana balance --url devnet "$pk" | awk '{print $1}')
  if awk "BEGIN{exit !($bal < $2)}"; then solana transfer --url devnet --allow-unfunded-recipient "$pk" "$3" >/dev/null; fi
}
fund dripper 1 2
fund keeper 0.3 0.8
for k in dripper keeper chaos-whale guardian; do
  pk=$(solana-keygen pubkey "$k.json"); echo "$k $pk $(solana balance --url devnet "$pk")"
done
echo "operator $(solana address) $(solana balance --url devnet)"
