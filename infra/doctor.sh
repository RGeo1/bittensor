#!/usr/bin/env bash
# Diagnose the local chain without mutating it.
set -u
cd "$(dirname "$0")/.."

echo "== Docker =="
docker --version 2>&1 || true
docker info --format '{{.ServerVersion}}' 2>&1 || echo "daemon: not running"

echo "== Container =="
docker ps -a --filter name=taoworld-chain 2>&1 || true

echo "== Recent logs =="
docker logs --tail 40 taoworld-chain 2>&1 || true

echo "== RPC probe =="
PY=./.venv/Scripts/python.exe
[ -x "$PY" ] || PY=./.venv/bin/python
"$PY" infra/chain_info.py 2>&1 || echo "RPC not reachable"

echo "== Python packages =="
"$PY" -c "import fastapi, uvicorn; print('fastapi', fastapi.__version__)" 2>&1 || true
"$PY" -c "import bittensor; print('bittensor', bittensor.__version__)" 2>&1 || true
