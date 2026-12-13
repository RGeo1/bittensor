"""Real hotkey signing and verification through bittensor's btauth/1 module.

The P0 demo keeps the "internal HTTP hop" in-process: the Bridge signs the
frozen bytes with the Miner Hotkey and the verifier validates the same headers
with the validator Hotkey. The signature, receiver binding, freshness and
nonce checks are the official SDK implementation.
"""

from __future__ import annotations

import threading
from typing import Any

from api.config import Settings
from api.errors import SignatureInvalid, SigningUnavailable

SIGNED_PATH = "/internal/submissions"


class BittensorBridge:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._lock = threading.RLock()
        self._nonce_store: Any | None = None

    def _bt(self):
        try:
            import bittensor as bt
        except Exception as exc:  # pragma: no cover - depends on host install
            raise SigningUnavailable("bittensor SDK 未安装，无法生成真实签名") from exc
        return bt

    def _wallet(self, bt, alias: str):
        if self.settings.wallet_path:
            return bt.Wallet(name=alias, path=self.settings.wallet_path)
        return bt.Wallet(name=alias)

    def _receiver_hotkey(self, bt) -> str:
        if self.settings.verifier_hotkey:
            return self.settings.verifier_hotkey
        return self._wallet(bt, self.settings.verifier_wallet).hotkey.ss58_address

    def sign_payload(
        self,
        payload: bytes,
        *,
        method: str = "POST",
        path: str = SIGNED_PATH,
    ) -> dict[str, str]:
        bt = self._bt()
        try:
            with self._lock:
                miner = self._wallet(bt, self.settings.miner_wallet)
                return bt.http_auth.sign(
                    miner,
                    method=method,
                    path=path,
                    body=payload,
                    receiver_ss58=self._receiver_hotkey(bt),
                )
        except Exception as exc:
            raise SigningUnavailable(f"本机 Hotkey 签名失败: {exc}") from exc

    def verify_payload(
        self,
        headers: dict[str, str],
        payload: bytes,
        *,
        method: str = "POST",
        path: str = SIGNED_PATH,
    ) -> str:
        bt = self._bt()
        try:
            with self._lock:
                miner = self._wallet(bt, self.settings.miner_wallet)
                receiver = self._receiver_hotkey(bt)
                if self._nonce_store is None:
                    self._nonce_store = bt.http_auth.InMemoryNonceStore()
                caller = bt.http_auth.verify(
                    headers,
                    payload,
                    method=method,
                    path=path,
                    self_hotkey_ss58=receiver,
                    expected_crypto_type=getattr(miner.hotkey, "crypto_type", bt.CRYPTO_SR25519),
                    max_age=10.0,
                    nonce_store=self._nonce_store,
                )
                return caller.hotkey_ss58
        except Exception as exc:
            raise SignatureInvalid(f"签名验签失败: {exc}") from exc

    def sign_and_verify(self, payload: bytes) -> str:
        headers = self.sign_payload(payload)
        return self.verify_payload(headers, payload)
