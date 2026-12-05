#!/usr/bin/env bash
# One-shot toolchain setup for a Linux box (GitHub Codespace, WSL2, CI image).
# Idempotent: safe to re-run. Logs to ~/setup-dev.log when run by the helper.
set -euo pipefail

echo "== system packages"
sudo apt-get update -y
sudo apt-get install -y pkg-config build-essential libudev-dev libssl-dev llvm clang cmake python3-pip

echo "== rust"
if ! command -v cargo >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain stable
fi
# shellcheck disable=SC1091
source "$HOME/.cargo/env"

echo "== solana (agave) via the Anza installer"
if ! command -v solana >/dev/null 2>&1; then
  sh -c "$(curl -sSfL https://release.anza.xyz/stable/install)"
fi
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"

echo "== anchor via avm (version pinned in anchor/Anchor.toml)"
if ! command -v avm >/dev/null 2>&1; then
  cargo install --git https://github.com/solana-foundation/anchor avm --force
fi
avm install 1.2.2
avm use 1.2.2

echo "== node tooling"
corepack enable || true
corepack prepare pnpm@latest --activate || npm i -g pnpm

echo "== python deps for the risk simulator"
pip3 install --user numpy scipy

if ! grep -q 'solana/install/active_release' "$HOME/.bashrc"; then
  {
    echo 'export PATH="$HOME/.local/share/solana/install/active_release/bin:$HOME/.cargo/bin:$HOME/.avm/bin:$PATH"'
  } >> "$HOME/.bashrc"
fi

echo "== versions"
rustc --version
cargo --version
solana --version
anchor --version
node --version
pnpm --version
echo "SETUP_DONE"
