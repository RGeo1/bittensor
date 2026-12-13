"""Local Bittensor chain adapter.

All SDK calls live here so the rest of the service can be tested with a fake
chain. The adapter never fakes a UID, a block or a membership answer.
"""

from __future__ import annotations

import threading
from typing import Any

from api.config import Settings
from api.errors import ChainUnavailable
from api.timeutil import iso_now


class LocalChainAdapter:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._lock = threading.RLock()
        self._subtensor: Any | None = None
        self._register_threads: dict[str, threading.Thread] = {}
        self._register_errors: dict[str, str] = {}
        self._last_good: dict[str, Any] = {
            "network": "local",
            "connected": False,
            "genesisHash": settings.genesis_hash,
            "netuid": settings.netuid,
            "owner": settings.owner_ss58,
            "active": None,
            "block": None,
            "lastSyncAt": None,
        }

    # SDK plumbing ----------------------------------------------------------

    @staticmethod
    def _bt():
        try:
            import bittensor as bt
        except Exception as exc:  # pragma: no cover - depends on host install
            raise ChainUnavailable("bittensor SDK 未安装或不可导入") from exc
        return bt

    def _client(self):
        bt = self._bt()
        with self._lock:
            if self._subtensor is None:
                self._subtensor = bt.Subtensor(network=self.settings.chain_endpoint)
            return self._subtensor

    def _reset_client(self) -> None:
        with self._lock:
            if self._subtensor is not None:
                try:
                    self._subtensor.close()
                except Exception:
                    pass
                self._subtensor = None

    def _wallet(self, alias: str):
        bt = self._bt()
        if self.settings.wallet_path:
            return bt.Wallet(name=alias, path=self.settings.wallet_path)
        return bt.Wallet(name=alias)

    def _require_netuid(self) -> int:
        if self.settings.netuid is None:
            raise ChainUnavailable("TAO_NETUID 未配置；请先运行 infra/bootstrap_chain.sh")
        return self.settings.netuid

    # Reads -----------------------------------------------------------------

    def network_state(self) -> dict:
        try:
            with self._lock:
                sub = self._client()
                block = int(sub.block)
                netuid = self.settings.netuid
                owner = self.settings.owner_ss58
                active: bool | None = None
                if netuid is not None:
                    info = sub.subnets.subnet(netuid)
                    state = getattr(info, "state", None)
                    if state is not None:
                        active = "started" in str(state).lower()
                    metagraph = sub.subnets.metagraph(netuid)
                    if metagraph is not None:
                        owner = metagraph.owner_hotkey or owner
                        netuid = int(metagraph.netuid)
                state_dict = {
                    "network": "local",
                    "connected": True,
                    "genesisHash": self.settings.genesis_hash,
                    "netuid": netuid,
                    "owner": owner,
                    "active": active,
                    "block": block,
                    "lastSyncAt": iso_now(),
                }
                self._last_good = dict(state_dict)
                return state_dict
        except Exception:
            cached = dict(self._last_good)
            cached["connected"] = False
            return cached

    def miner_status(self, wallet_alias: str | None = None) -> dict:
        alias = wallet_alias or self.settings.miner_wallet
        hotkey: str | None = None
        try:
            with self._lock:
                bt = self._bt()
                netuid = self._require_netuid()
                sub = self._client()
                try:
                    wallet = self._wallet(alias)
                    hotkey = wallet.hotkey.ss58_address
                except Exception:
                    hotkey = None
                metagraph = sub.subnets.metagraph(netuid)
                neuron = metagraph.by_hotkey(hotkey) if (metagraph is not None and hotkey) else None
                try:
                    registration_cost = float(sub.subnets.burn(netuid).tao)
                except Exception:
                    registration_cost = 0.0
                return {
                    "walletAlias": alias,
                    "hotkey": hotkey,
                    "uid": int(neuron.uid) if neuron is not None else None,
                    "registered": neuron is not None,
                    "registrationCost": registration_cost,
                }
        except ChainUnavailable:
            raise
        except Exception as exc:
            self._reset_client()
            raise ChainUnavailable(f"无法读取 Miner 链上身份: {exc}") from exc

    def membership(self, hotkey: str) -> dict | None:
        try:
            with self._lock:
                netuid = self._require_netuid()
                sub = self._client()
                block = int(sub.block)
                metagraph = sub.subnets.metagraph(netuid)
                neuron = metagraph.by_hotkey(hotkey) if metagraph is not None else None
                if neuron is None:
                    return None
                return {"uid": int(neuron.uid), "block": block, "hotkey": hotkey}
        except ChainUnavailable:
            raise
        except Exception as exc:
            self._reset_client()
            raise ChainUnavailable(f"无法核验链上成员身份: {exc}") from exc

    # Writes ----------------------------------------------------------------

    def register_miner(self, wallet_alias: str) -> dict:
        status = self.miner_status(wallet_alias)
        if not status.get("hotkey"):
            raise ChainUnavailable("找不到配置的 Miner 钱包；请先创建 tw-miner。")
        if status["registered"]:
            return {"status": "registered", "uid": status["uid"]}

        with self._lock:
            thread = self._register_threads.get(wallet_alias)
            if thread is None or not thread.is_alive():
                thread = threading.Thread(
                    target=self._do_register,
                    args=(wallet_alias,),
                    name=f"register-{wallet_alias}",
                    daemon=True,
                )
                self._register_threads[wallet_alias] = thread
                thread.start()
        return {"status": "pending", "uid": None}

    def _do_register(self, wallet_alias: str) -> None:
        try:
            with self._lock:
                bt = self._bt()
                netuid = self._require_netuid()
                sub = self._client()
                wallet = self._wallet(wallet_alias)
                from bittensor.intents import BurnedRegister

                sub.execute(BurnedRegister(netuid=netuid), wallet)
                self._register_errors.pop(wallet_alias, None)
        except Exception as exc:  # pragma: no cover - requires live chain
            self._register_errors[wallet_alias] = str(exc)

    def last_register_error(self, wallet_alias: str) -> str | None:
        return self._register_errors.get(wallet_alias)
