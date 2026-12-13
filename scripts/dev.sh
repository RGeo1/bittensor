#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -f .env.chain ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env.chain
  set +a
fi
if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

PY=./.venv/Scripts/python.exe
[ -x "$PY" ] || PY=./.venv/bin/python

exec "$PY" -m uvicorn --factory api.main:create_app --host 127.0.0.1 --port 8000
