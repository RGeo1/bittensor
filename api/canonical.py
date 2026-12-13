"""Canonical JSON bytes and hashes used by drafts and signed submissions."""

from __future__ import annotations

import hashlib
import json
from typing import Any


def canonical_bytes(value: Any) -> bytes:
    """Deterministic JSON encoding agreed in CONTRACT.md §3."""
    return json.dumps(
        value,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def draft_hash(draft: dict) -> str:
    return sha256_hex(canonical_bytes(draft))


def frozen_submission_bytes(
    *,
    genesis_hash: str,
    netuid: int,
    task_id: str,
    attempt_id: str,
    run_id: str,
    hotkey: str,
    draft: dict,
) -> bytes:
    """The exact bytes the Miner Hotkey signs (CONTRACT.md §3)."""
    return canonical_bytes(
        {
            "genesisHash": genesis_hash,
            "netuid": netuid,
            "taskId": task_id,
            "attemptId": attempt_id,
            "runId": run_id,
            "hotkey": hotkey,
            "draft": draft,
        }
    )
