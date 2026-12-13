from __future__ import annotations

from api.timeutil import iso_now


class FakeChain:
    def __init__(
        self,
        netuid: int = 2,
        hotkey: str = "5FakeMinerHotkey",
        uid: int = 0,
        registered: bool = True,
    ) -> None:
        self.netuid = netuid
        self.hotkey = hotkey
        self.uid = uid
        self.registered = registered
        self.owner = "5FakeOwnerHotkey"
        self.genesis_hash = "0xgenesis"
        self.block = 42

    def network_state(self) -> dict:
        return {
            "network": "local",
            "connected": True,
            "genesisHash": self.genesis_hash,
            "netuid": self.netuid,
            "owner": self.owner,
            "active": True,
            "block": self.block,
            "lastSyncAt": iso_now(),
        }

    def miner_status(self, wallet_alias: str | None = None) -> dict:
        return {
            "walletAlias": wallet_alias or "tw-miner",
            "hotkey": self.hotkey,
            "uid": self.uid if self.registered else None,
            "registered": self.registered,
            "registrationCost": 0.0,
        }

    def membership(self, hotkey: str) -> dict | None:
        if not self.registered or hotkey != self.hotkey:
            return None
        return {"uid": self.uid, "block": self.block, "hotkey": hotkey}

    def register_miner(self, wallet_alias: str) -> dict:
        return {"status": "registered", "uid": self.uid}


class FakeBridge:
    def __init__(self, hotkey: str, sender: str | None = None) -> None:
        self.hotkey = hotkey
        self.sender = sender or hotkey
        self.payloads: list[bytes] = []

    def sign_and_verify(self, payload: bytes) -> str:
        self.payloads.append(payload)
        return self.sender
