#!/usr/bin/env bash
# Start the persistent Bittensor Localnet. Ports bind to loopback only.
set -euo pipefail

IMAGE="${TAO_LOCALNET_IMAGE:-ghcr.io/raofoundation/subtensor-localnet:devnet}"
VOLUME="${TAO_LOCALNET_VOLUME:-taoworld-chain}"
CONTAINER="${TAO_LOCALNET_CONTAINER:-taoworld-chain}"

if ! docker info >/dev/null 2>&1; then
  echo "Docker daemon is not running. Start Docker Desktop first." >&2
  exit 1
fi

docker volume create "$VOLUME" >/dev/null
if docker ps -a --format '{{.Names}}' | grep -qx "$CONTAINER"; then
  echo "Starting existing container $CONTAINER"
  docker start "$CONTAINER" >/dev/null
else
  echo "Creating container $CONTAINER from $IMAGE"
  docker run -d --name "$CONTAINER" \
    -p 127.0.0.1:9944:9944 -p 127.0.0.1:9945:9945 \
    -v "$VOLUME:/tmp" \
    "$IMAGE" True --no-purge
fi

echo "Waiting for ws://127.0.0.1:9944 ..."
for _ in $(seq 1 60); do
  if docker logs --tail 20 "$CONTAINER" 2>&1 | grep -qiE "running|listening|ws://"; then
    break
  fi
  sleep 2
done
docker ps --filter "name=$CONTAINER"
echo "Localnet startup requested. If it does not answer, run: bash infra/doctor.sh"
