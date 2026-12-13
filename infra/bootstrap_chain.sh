#!/usr/bin/env bash
# One-time Localnet bootstrap for TAO World.
# Verified command names target bittensor 11.3.x; re-check `btcli --help`
# after upgrading the SDK.
set -euo pipefail
cd "$(dirname "$0")/.."

export BT_WALLET_PATH="${BT_WALLET_PATH:-$PWD/wallets}"
mkdir -p "$BT_WALLET_PATH"

if [ "$(uname -s)" = "Linux" ]; then
  PY=./.venv312/bin/python
  [ -x "$PY" ] || PY=./.venv/bin/python
  [ -x "$PY" ] || PY=python3
else
  PY=./.venv312/Scripts/python.exe
  [ -x "$PY" ] || PY=./.venv/Scripts/python.exe
  [ -x "$PY" ] || PY=python3
fi
export PATH="$(dirname "$PY"):$PATH"

echo "[1/8] Checking Docker..."
if [ "${SKIP_LOCALNET:-0}" = "1" ]; then
  echo "Skipping Docker check (SKIP_LOCALNET=1)"
else
  docker info >/dev/null 2>&1 || {
    echo "Docker daemon is not running. Start Docker Desktop, then rerun." >&2
    exit 1
  }
fi

if [ "${SKIP_LOCALNET:-0}" = "1" ]; then
  echo "[2/8] Skipping Localnet startup (SKIP_LOCALNET=1)"
else
  echo "[2/8] Starting Localnet..."
  bash infra/localnet.sh
fi

echo "[3/8] Creating demo wallets..."
for wallet in tw-owner tw-validator tw-miner; do
  if [ ! -f "$BT_WALLET_PATH/$wallet/coldkey" ]; then
    btcli -n local wallet new-coldkey -w "$wallet" --no-password
  fi
  if [ ! -f "$BT_WALLET_PATH/$wallet/hotkeys/default" ]; then
    btcli -n local wallet new-hotkey -w "$wallet"
  fi
done

echo "[4/8] Creating the public //Alice development account (local only)..."
if [ ! -f "$BT_WALLET_PATH/alice/coldkey" ]; then
  "$PY" - <<'PY'
import bittensor as bt
from bittensor.sp_core import Keypair

# The public //Alice development key only exists on Localnet. Import it as a
# coldkey so the demo can fund the three throwaway wallets.
kp = Keypair.create_from_uri("//Alice")
wallet = bt.Wallet(name="alice", path="wallets")
wallet._set_coldkey(kp, False, True, False, None)
print("alice:", wallet.coldkeypub.ss58_address)
PY
fi

echo "[5/8] Funding demo wallets from Alice..."
btcli -n local wallet transfer --dest tw-owner --amount-tao 2000 -w alice --yes
btcli -n local wallet transfer --dest tw-validator --amount-tao 100 -w alice --yes
btcli -n local wallet transfer --dest tw-miner --amount-tao 100 -w alice --yes
btcli -n local wallet balance -w tw-owner

echo "[6/8] Creating and activating the team subnet..."
btcli -n local subnets create -w tw-owner --yes
btcli -n local subnets list
if [ -n "${TAO_NETUID:-}" ]; then
  NETUID="$TAO_NETUID"
else
  NETUID="$("$PY" infra/find_netuid.py 2>/dev/null | tail -n 1 || true)"
fi
if [ -z "${NETUID:-}" ]; then
  read -r -p "Enter the netuid created just now: " NETUID
fi
if ! [[ "$NETUID" =~ ^[0-9]+$ ]]; then
  echo "netuid must be numeric" >&2
  exit 1
fi
btcli -n local hparams check-start --netuid "$NETUID"
echo "If the start block has been reached, activate now:"
btcli -n local hparams start --netuid "$NETUID" -w tw-owner --yes

echo "[7/8] Registering validator and miner..."
btcli -n local subnets burn-cost "$NETUID"
btcli -n local subnets register --netuid "$NETUID" -w tw-validator --yes
btcli -n local subnets register --netuid "$NETUID" -w tw-miner --yes
btcli -n local subnets metagraph "$NETUID"

echo "[8/8] Writing .env.chain..."
"$PY" infra/write_chain_env.py "$NETUID"

echo "Done. Start the API with: bash scripts/dev.sh"
