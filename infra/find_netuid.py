"""Print the netuid of the subnet owned by the tw-owner wallet."""

from __future__ import annotations

import os
import sys

import bittensor as bt

ENDPOINT = (
    os.getenv("TAO_CHAIN_ENDPOINT")
    or os.getenv("BT_CHAIN_ENDPOINT")
    or "ws://127.0.0.1:9944"
)
WALLET_PATH = os.getenv("BT_WALLET_PATH", "wallets")


def main() -> None:
    owner = bt.Wallet(name="tw-owner", path=WALLET_PATH).coldkeypub.ss58_address
    sub = bt.Subtensor(network=ENDPOINT)
    matches: list[tuple[int, str]] = []
    for info in sub.subnets.all():
        try:
            metagraph = sub.subnets.metagraph(info.netuid)
        except Exception:
            continue
        if metagraph is not None and metagraph.owner_coldkey == owner:
            matches.append((int(info.netuid), str(getattr(info, "state", ""))))
    if not matches:
        print(f"no subnet owned by {owner}", file=sys.stderr)
        raise SystemExit(1)
    print(max(matches)[0])


if __name__ == "__main__":
    main()
