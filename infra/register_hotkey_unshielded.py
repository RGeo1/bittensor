"""Register a demo hotkey directly with SubtensorModule.register_limit.

Why this exists: bittensor 11.3.x marks burned registration as
``mev_shield_required``, but the Localnet image does not expose
``MevShield.NextKey``. The chain itself accepts the signed ``register_limit``
call unshielded; this helper submits that real extrinsic without the shield
wrapper. Use only on the disposable Localnet demo chain.
"""

from __future__ import annotations

import asyncio
import os
import sys

import bittensor as bt
from bittensor._generated import calls
from bittensor.signing import resolve_signer

ENDPOINT = (
    os.getenv("TAO_CHAIN_ENDPOINT")
    or os.getenv("BT_CHAIN_ENDPOINT")
    or "ws://127.0.0.1:9944"
)
WALLET_PATH = os.getenv("BT_WALLET_PATH", "wallets")


async def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: python infra/register_hotkey_unshielded.py <wallet> <netuid>")
    alias, netuid = sys.argv[1], int(sys.argv[2])

    wallet = bt.Wallet(name=alias, path=WALLET_PATH)
    hotkey = wallet.hotkey.ss58_address

    async with bt.Subtensor(network=ENDPOINT) as client:
        metagraph = await client.subnets.metagraph(netuid)
        existing = metagraph.by_hotkey(hotkey) if metagraph is not None else None
        if existing is not None:
            print(f"already registered uid={existing.uid} hotkey={hotkey}")
            return

        burn = await client.subnets.burn(netuid)
        limit = int(burn.rao * 105 // 100)
        call = calls.SubtensorModule.register_limit(
            netuid=netuid,
            hotkey=hotkey,
            limit_price=limit,
        )
        composed = await client._substrate.compose(call)
        signer = resolve_signer(wallet, role="coldkey")
        result = await client._substrate.submit(composed, signer)
        print(result)

        metagraph = await client.subnets.metagraph(netuid)
        neuron = metagraph.by_hotkey(hotkey) if metagraph is not None else None
        if neuron is None:
            raise SystemExit("registration submitted but no UID appeared")
        print(f"registered uid={neuron.uid} hotkey={hotkey}")


if __name__ == "__main__":
    asyncio.run(main())
