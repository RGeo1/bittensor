from __future__ import annotations

import pytest

bt = pytest.importorskip("bittensor")

from api.config import Settings
from api.errors import SignatureInvalid
from bridge.signing import BittensorBridge


def make_wallet(path, name: str):
    wallet = bt.Wallet(name=name, path=str(path))
    wallet.create_new_coldkey(use_password=False, suppress=True, overwrite=True)
    wallet.create_new_hotkey(use_password=False, suppress=True, overwrite=True)
    return wallet


def test_real_btauth_roundtrip_and_tamper(tmp_path) -> None:
    miner = make_wallet(tmp_path, "tw-miner")
    verifier = make_wallet(tmp_path, "tw-validator")

    settings = Settings(
        wallet_path=str(tmp_path),
        miner_wallet="tw-miner",
        verifier_wallet="tw-validator",
        verifier_hotkey=verifier.hotkey.ss58_address,
    )
    bridge = BittensorBridge(settings)
    payload = b'{"taskId":"TW-TASK-001","draft":{"product":"star-ring"}}'

    sender = bridge.sign_and_verify(payload)
    assert sender == miner.hotkey.ss58_address

    headers = bridge.sign_payload(payload)
    assert bridge.verify_payload(headers, payload) == miner.hotkey.ss58_address

    # Replaying the same signed request inside the freshness window must fail.
    with pytest.raises(SignatureInvalid):
        bridge.verify_payload(headers, payload)

    # Changing the body after signing must fail the body-hash check.
    fresh = bridge.sign_payload(payload)
    with pytest.raises(SignatureInvalid):
        bridge.verify_payload(fresh, payload + b" ")
