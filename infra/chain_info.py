"""Read genesis hash and current block from the local Substrate RPC."""

from __future__ import annotations

import asyncio
import json
import sys

import websockets


async def _rpc(ws, method: str, params: list):
    await ws.send(json.dumps({"id": 1, "jsonrpc": "2.0", "method": method, "params": params}))
    while True:
        message = json.loads(await ws.recv())
        if message.get("id") == 1:
            if "error" in message:
                raise RuntimeError(message["error"])
            return message["result"]


async def main() -> None:
    endpoint = sys.argv[1] if len(sys.argv) > 1 else "ws://127.0.0.1:9944"
    async with websockets.connect(endpoint) as ws:
        genesis = await _rpc(ws, "chain_getBlockHash", [0])
        header = await _rpc(ws, "chain_getHeader", [])
    print(json.dumps({"genesisHash": genesis, "block": int(header["number"], 16)}))


if __name__ == "__main__":
    asyncio.run(main())
