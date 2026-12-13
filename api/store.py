from __future__ import annotations

import sqlite3
import threading
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from db import SCHEMA_PATH

ATTEMPT_FIELDS = {
    "hotkey",
    "status",
    "accepted_at",
    "expires_at",
    "current_run_id",
    "draft_json",
    "draft_hash",
    "score",
    "checks_json",
    "receipt_id",
    "error_json",
    "updated_at",
}


class Store:
    """Small SQLite repository. One process-wide connection guarded by a lock."""

    def __init__(self, db_path: str) -> None:
        self._lock = threading.RLock()
        self.path = Path(db_path)
        if str(self.path) != ":memory:":
            self.path.parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(
            str(self.path),
            check_same_thread=False,
            isolation_level=None,
        )
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("PRAGMA foreign_keys=ON")
        self.conn.execute("PRAGMA busy_timeout=5000")
        self.conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))

    def close(self) -> None:
        with self._lock:
            self.conn.close()

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        with self._lock:
            self.conn.execute("BEGIN IMMEDIATE")
            try:
                yield self.conn
            except BaseException:
                self.conn.rollback()
                raise
            else:
                self.conn.commit()

    # Reads -----------------------------------------------------------------

    def _one(self, sql: str, params: tuple = ()) -> dict | None:
        with self._lock:
            row = self.conn.execute(sql, params).fetchone()
            return dict(row) if row is not None else None

    def _all(self, sql: str, params: tuple = ()) -> list[dict]:
        with self._lock:
            return [dict(row) for row in self.conn.execute(sql, params).fetchall()]

    def next_task_seq(self) -> int:
        row = self._one(
            "SELECT COALESCE(MAX(CAST(SUBSTR(task_id, 9) AS INTEGER)), 0) + 1 AS n FROM tasks"
        )
        return int(row["n"]) if row else 1

    def next_receipt_seq(self) -> int:
        row = self._one(
            "SELECT COALESCE(MAX(CAST(SUBSTR(receipt_id, 4) AS INTEGER)), 0) + 1 AS n FROM receipts"
        )
        return int(row["n"]) if row else 1

    def insert_task(self, data: dict) -> None:
        with self._lock:
            self.conn.execute(
                """
                INSERT INTO tasks (
                    task_id, genesis_hash, netuid, title, description, type,
                    ttl_seconds, reward_xp, sources_json, answer_json, published_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    data["task_id"],
                    data["genesis_hash"],
                    data["netuid"],
                    data["title"],
                    data["description"],
                    data["type"],
                    data["ttl_seconds"],
                    data["reward_xp"],
                    data["sources_json"],
                    data["answer_json"],
                    data["published_at"],
                ),
            )

    def get_task(self, task_id: str) -> dict | None:
        return self._one("SELECT * FROM tasks WHERE task_id = ?", (task_id,))

    def list_tasks(self, netuid: int | None = None) -> list[dict]:
        if netuid is None:
            return self._all("SELECT * FROM tasks ORDER BY published_at DESC, rowid DESC")
        return self._all(
            "SELECT * FROM tasks WHERE netuid = ? ORDER BY published_at DESC, rowid DESC",
            (netuid,),
        )

    def insert_player(self, data: dict) -> None:
        with self._lock:
            self.conn.execute(
                "INSERT INTO players (player_id, nickname, avatar_json, created_at) VALUES (?, ?, ?, ?)",
                (data["player_id"], data["nickname"], data["avatar_json"], data["created_at"]),
            )

    def get_player(self, player_id: str) -> dict | None:
        return self._one("SELECT * FROM players WHERE player_id = ?", (player_id,))

    def insert_attempt(self, data: dict) -> None:
        with self._lock:
            self.conn.execute(
                """
                INSERT INTO attempts (
                    attempt_id, task_id, player_id, hotkey, status, accepted_at,
                    expires_at, current_run_id, draft_json, draft_hash, score,
                    checks_json, receipt_id, error_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    data["attempt_id"],
                    data["task_id"],
                    data["player_id"],
                    data["hotkey"],
                    data["status"],
                    data["accepted_at"],
                    data["expires_at"],
                    data.get("current_run_id"),
                    data.get("draft_json"),
                    data.get("draft_hash"),
                    data.get("score"),
                    data.get("checks_json", "[]"),
                    data.get("receipt_id"),
                    data.get("error_json"),
                    data["updated_at"],
                ),
            )

    def get_attempt(self, attempt_id: str) -> dict | None:
        return self._one("SELECT * FROM attempts WHERE attempt_id = ?", (attempt_id,))

    def latest_attempt(self, task_id: str, player_id: str | None = None) -> dict | None:
        if player_id is None:
            return self._one(
                "SELECT * FROM attempts WHERE task_id = ? ORDER BY accepted_at DESC, rowid DESC LIMIT 1",
                (task_id,),
            )
        return self._one(
            """
            SELECT * FROM attempts
            WHERE task_id = ? AND player_id = ?
            ORDER BY accepted_at DESC, rowid DESC LIMIT 1
            """,
            (task_id, player_id),
        )

    def update_attempt(self, attempt_id: str, **fields: object) -> None:
        allowed = {key: value for key, value in fields.items() if key in ATTEMPT_FIELDS}
        if not allowed:
            return
        assignments = ", ".join(f"{key} = ?" for key in allowed)
        with self._lock:
            self.conn.execute(
                f"UPDATE attempts SET {assignments} WHERE attempt_id = ?",
                (*allowed.values(), attempt_id),
            )

    def run_count(self, attempt_id: str) -> int:
        row = self._one("SELECT COUNT(*) AS n FROM runs WHERE attempt_id = ?", (attempt_id,))
        return int(row["n"]) if row else 0

    def insert_run(self, data: dict) -> None:
        with self._lock:
            self.conn.execute(
                """
                INSERT INTO runs (
                    run_id, attempt_id, source_id, status, engine,
                    draft_json, draft_hash, events_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    data["run_id"],
                    data["attempt_id"],
                    data["source_id"],
                    data["status"],
                    data.get("engine"),
                    data.get("draft_json"),
                    data.get("draft_hash"),
                    data.get("events_json", "[]"),
                    data["created_at"],
                ),
            )

    def get_run(self, run_id: str | None) -> dict | None:
        if not run_id:
            return None
        return self._one("SELECT * FROM runs WHERE run_id = ?", (run_id,))

    def find_receipt(self, genesis_hash: str, netuid: int, task_id: str, hotkey: str) -> dict | None:
        return self._one(
            """
            SELECT * FROM receipts
            WHERE genesis_hash = ? AND netuid = ? AND task_id = ? AND hotkey = ?
            """,
            (genesis_hash, netuid, task_id, hotkey),
        )

    def get_receipt(self, receipt_id: str) -> dict | None:
        return self._one("SELECT * FROM receipts WHERE receipt_id = ?", (receipt_id,))

    def get_receipt_for_attempt(self, attempt_id: str) -> dict | None:
        return self._one(
            "SELECT * FROM receipts WHERE attempt_id = ? ORDER BY created_at DESC LIMIT 1",
            (attempt_id,),
        )

    def insert_receipt(self, data: dict) -> None:
        with self._lock:
            self.conn.execute(
                """
                INSERT INTO receipts (
                    receipt_id, genesis_hash, netuid, task_id, attempt_id, run_id,
                    hotkey, miner_uid, membership_block, signature_verified, engine,
                    score, passed, xp_granted, settlement, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    data["receipt_id"],
                    data["genesis_hash"],
                    data["netuid"],
                    data["task_id"],
                    data["attempt_id"],
                    data["run_id"],
                    data["hotkey"],
                    data["miner_uid"],
                    data["membership_block"],
                    int(data["signature_verified"]),
                    data["engine"],
                    data["score"],
                    int(data["passed"]),
                    data["xp_granted"],
                    data["settlement"],
                    data["created_at"],
                ),
            )

    def insert_reward(self, data: dict) -> None:
        with self._lock:
            self.conn.execute(
                """
                INSERT INTO rewards (
                    reward_id, genesis_hash, netuid, task_id, hotkey,
                    player_id, xp, badge, receipt_id, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    data["reward_id"],
                    data["genesis_hash"],
                    data["netuid"],
                    data["task_id"],
                    data["hotkey"],
                    data["player_id"],
                    data["xp"],
                    data.get("badge"),
                    data["receipt_id"],
                    data["created_at"],
                ),
            )

    def count_rewards(self, player_id: str) -> int:
        row = self._one("SELECT COUNT(*) AS n FROM rewards WHERE player_id = ?", (player_id,))
        return int(row["n"]) if row else 0

    def list_rewards(self, player_id: str) -> list[dict]:
        return self._all(
            "SELECT * FROM rewards WHERE player_id = ? ORDER BY created_at ASC, rowid ASC",
            (player_id,),
        )

    def list_receipts(self, player_id: str) -> list[dict]:
        return self._all(
            """
            SELECT r.* FROM receipts r
            JOIN rewards w ON w.receipt_id = r.receipt_id
            WHERE w.player_id = ?
            ORDER BY w.created_at ASC, w.rowid ASC
            """,
            (player_id,),
        )
