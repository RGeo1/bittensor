#!/usr/bin/env bash
# One-time Localnet bootstrap for TAO World.
# Verified command names target bittensor 11.3.x; re-check `btcli --help`
# after upgrading the SDK.
set -euo pipefail
cd "$(dirname "$0")/.."

export BT_WALLET_PATH="${BT_WALLET_PATH:-$PWD/wallets}"
mkdir -p "$BT_WALLET_PATH"

PY=./.venv/Scripts/python.exe
[ -x "$PY" ] || PY=./.venv/bin/python
export PATH="$PWD/.venv/Scripts:$PWD/.venv/bin:$PATH"

echo "[1/8] Checking Docker..."
docker info >/dev/null 2>&1 || {
  echo "Docker daemon is not running. Start Docker Desktop, then rerun." >&2
  exit 1
}

echo "[2/8] Starting Localnet..."
bash infra/localnet.sh

echo "[3/8] Creating demo wallets..."
for wallet in tw-owner tw-validator tw-miner; do
  if [ ! -f "$BT_WALLET_PATH/$wallet/coldkey" ]; then
    btcli -n local wallet new-coldkey -w "$wallet" --no-password
  fi
  if [ ! -f "$BT_WALLET_PATH/$wallet/hotkeys/default" ]; then
    btcli -n local wallet new-hotkey -w "$wallet" --no-password
  fi
done

echo "[4/8] Creating the public //Alice development account (local only)..."
if [ ! -f "$BT_WALLET_PATH/alice/coldkey" ]; then
  "$PY" - <<'PY'
import bittensor as bt
from bittensor.sp_core import Keypair

kp = Keypair.create_from_uri("//Alice")
private_key = kp.private_key
if isinstance(private_key, (bytes, bytearray)):
    private_key = private_key.hex()
wallet = bt.Wallet(name="alice", path="wallets")
wallet.regenerate_coldkey(
    private_key=private_key,
    use_password=False,
    overwrite=True,
    suppress=True,
)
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
read -r -p "Enter the netuid created just now: " NETUID
if ! [[ "$NETUID" =~ ^[0-9]+$ ]]; then
  echo "netuid must be numeric" >&2
  exit 1
fi
btcli -n local hparams check-start --netuid "$NETUID"
echo "If the start block has been reached, activate now:"
btcli -n local hparams start --netuid "$NETUID" -w tw-owner --yes

echo "[7/8] Registering validator and miner..."
btcli -n local subnets burn-cost --netuid "$NETUID"
btcli -n local subnets register --netuid "$NETUID" -w tw-validator --yes
btcli -n local subnets register --netuid "$NETUID" -w tw-miner --yes
btcli -n local subnets metagraph --netuid "$NETUID"

echo "[8/8] Writing .env.chain..."
"$PY" infra/write_chain_env.py "$NETUID"

echo "Done. Start the API with: bash scripts/dev.sh"
