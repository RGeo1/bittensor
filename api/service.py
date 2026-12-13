from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Callable

from api.canonical import draft_hash, frozen_submission_bytes
from api.config import Settings
from api.errors import ApiError, ChainUnavailable, SignatureInvalid, SigningUnavailable
from api.store import Store
from api.timeutil import iso_now, parse_iso, to_iso, utcnow
from validator.scoring import score_submission

ACTIVE_STATUSES = {"accepted", "running", "no_evidence", "review", "validating"}
DRAFT_FIELDS = ("company", "product", "eventDate", "sourceId", "quote")

DEFAULT_TEMPLATE = {
    "title": "情报工厂 · 第一条可信情报",
    "description": "选择能证明产品已正式发布的来源，提交公司、产品、日期及证据原句。",
    "type": "product_launch",
    "ttlSeconds": 120,
    "rewardXp": 100,
    "sources": [
        {
            "id": "wire",
            "label": "科技周报 · 新品前瞻",
            "text": "消息人士称，星港科技预计发布星环一号，具体时间尚未确认。",
        },
        {
            "id": "press",
            "label": "星港科技 · 新闻室",
            "text": "星港科技于2026年12月12日正式发布星环一号。该设备将于下周开放体验。",
        },
    ],
    "answerKey": {
        "company": "星港科技",
        "product": "星环一号",
        "eventDate": "2026-12-12",
    },
}


def _json_loads(value: str | None, default: Any) -> Any:
    if not value:
        return default
    try:
        return json.loads(value)
    except Exception:
        return default


def _valid_date(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    try:
        return date.fromisoformat(value).isoformat() == value
    except ValueError:
        return False


def _date_variants(value: str) -> list[str]:
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        return []
    return [
        f"{parsed.year}年{parsed.month}月{parsed.day}日",
        f"{parsed.year}年{parsed.month:02d}月{parsed.day:02d}日",
        f"{parsed.year}-{parsed.month:02d}-{parsed.day:02d}",
    ]


class TaskService:
    def __init__(
        self,
        settings: Settings,
        store: Store,
        chain: Any,
        bridge: Any,
        extractor: Callable[[dict], dict],
    ) -> None:
        self.settings = settings
        self.store = store
        self.chain = chain
        self.bridge = bridge
        self.extractor = extractor

    # Helpers ---------------------------------------------------------------

    def _task_sources(self, task: dict) -> list[dict]:
        return _json_loads(task["sources_json"], [])

    def _task_answer(self, task: dict) -> dict:
        return _json_loads(task["answer_json"], {})

    def _require_task(self, task_id: str) -> dict:
        task = self.store.get_task(task_id)
        if task is None:
            raise ApiError("NOT_FOUND", f"任务 {task_id} 不存在。")
        return task

    def _refresh_attempt(self, attempt: dict | None) -> dict | None:
        if attempt is None or attempt["status"] not in ACTIVE_STATUSES:
            return attempt
        try:
            expired = utcnow() >= parse_iso(attempt["expires_at"])
        except Exception:
            expired = False
        if not expired:
            return attempt
        self.store.update_attempt(attempt["attempt_id"], status="expired", updated_at=iso_now())
        return self.store.get_attempt(attempt["attempt_id"])

    def _require_attempt(
        self,
        task_id: str,
        attempt_id: str,
        session: dict,
    ) -> dict:
        attempt = self.store.get_attempt(attempt_id)
        if attempt is None or attempt["task_id"] != task_id:
            raise ApiError("NOT_FOUND", f"尝试 {attempt_id} 不存在。")
        if session.get("role") == "player" and attempt["player_id"] != session.get("pid"):
            raise ApiError("FORBIDDEN", "不能操作其他玩家的尝试。")
        refreshed = self._refresh_attempt(attempt)
        assert refreshed is not None
        return refreshed

    def _latest_attempt_for(self, session: dict, task_id: str) -> dict | None:
        player_id = None if session.get("role") == "owner" else session.get("pid")
        return self._refresh_attempt(self.store.latest_attempt(task_id, player_id))

    def _receipt_dict(self, row: dict) -> dict:
        return {
            "receiptId": row["receipt_id"],
            "network": "local",
            "netuid": row["netuid"],
            "taskId": row["task_id"],
            "attemptId": row["attempt_id"],
            "runId": row["run_id"],
            "minerUid": row["miner_uid"],
            "membershipCheckedAtBlock": row["membership_block"],
            "signatureVerified": bool(row["signature_verified"]),
            "engine": row["engine"],
            "score": row["score"],
            "passed": bool(row["passed"]),
            "xpGranted": row["xp_granted"],
            "settlement": row["settlement"],
        }

    def _snapshot(self, task: dict, attempt: dict | None) -> dict:
        sources = self._task_sources(task)
        snapshot = {
            "taskId": task["task_id"],
            "attemptId": None,
            "runId": None,
            "status": "available",
            "expiresAt": None,
            "sources": sources,
            "sourceId": None,
            "engine": None,
            "events": [],
            "draft": None,
            "draftHash": None,
            "score": None,
            "checks": [],
            "receipt": None,
            "error": None,
        }
        if attempt is None:
            return snapshot

        attempt = self._refresh_attempt(attempt) or attempt
        run = self.store.get_run(attempt.get("current_run_id"))
        receipt = None
        if attempt.get("receipt_id"):
            receipt_row = self.store.get_receipt(attempt["receipt_id"])
            receipt = self._receipt_dict(receipt_row) if receipt_row else None

        snapshot.update(
            {
                "attemptId": attempt["attempt_id"],
                "runId": attempt.get("current_run_id"),
                "status": attempt["status"],
                "expiresAt": attempt["expires_at"],
                "sourceId": run["source_id"] if run else None,
                "engine": run.get("engine") if run else None,
                "events": _json_loads(run.get("events_json"), []) if run else [],
                "draft": _json_loads(attempt.get("draft_json"), None),
                "draftHash": attempt.get("draft_hash"),
                "score": attempt.get("score"),
                "checks": _json_loads(attempt.get("checks_json"), []),
                "receipt": receipt,
                "error": _json_loads(attempt.get("error_json"), None),
            }
        )
        return snapshot

    def _accept_response(self, task: dict, attempt: dict) -> dict:
        return {
            "attemptId": attempt["attempt_id"],
            "expiresAt": attempt["expires_at"],
            "sources": self._task_sources(task),
            "status": attempt["status"],
        }

    # Network ---------------------------------------------------------------

    def network_state(self) -> dict:
        return self.chain.network_state()

    # Owner -----------------------------------------------------------------

    def owner_template(self, task_id: str | None = None) -> dict:
        if task_id:
            task = self._require_task(task_id)
            return {
                "title": task["title"],
                "description": task["description"],
                "type": task["type"],
                "ttlSeconds": task["ttl_seconds"],
                "rewardXp": task["reward_xp"],
                "sources": self._task_sources(task),
                "answerKey": self._task_answer(task),
            }
        path = Path(self.settings.fixtures_dir) / "launch.json"
        if path.exists():
            try:
                return json.loads(path.read_text(encoding="utf-8"))
            except Exception:
                pass
        return json.loads(json.dumps(DEFAULT_TEMPLATE, ensure_ascii=False))

    def create_task(self, payload: dict) -> dict:
        sources = payload.get("sources") or []
        if not isinstance(sources, list) or len(sources) != 2:
            raise ApiError("INVALID_REQUEST", "P0 每份任务固定两条材料。")
        source_ids = [source.get("id") for source in sources]
        if any(not isinstance(source_id, str) or not source_id.strip() for source_id in source_ids):
            raise ApiError("INVALID_REQUEST", "每条材料必须有非空 id。")
        if len(set(source_ids)) != 2:
            raise ApiError("INVALID_REQUEST", "两条材料的 id 不能重复。")

        answer = payload.get("answerKey") or {}
        company = str(answer.get("company", "")).strip()
        product = str(answer.get("product", "")).strip()
        event_date = answer.get("eventDate")
        if not company or not product or not _valid_date(event_date):
            raise ApiError("INVALID_REQUEST", "answerKey 必须包含公司、产品与合法日期。")

        all_text = "\n".join(str(source.get("text", "")) for source in sources)
        if company not in all_text or product not in all_text:
            raise ApiError("INVALID_REQUEST", "标准答案的公司或产品无法在材料原文中找到。")
        if not any(variant in all_text for variant in _date_variants(event_date)):
            raise ApiError("INVALID_REQUEST", "标准答案的日期无法在材料原文中找到。")

        state = self.chain.network_state()
        if not state.get("connected"):
            raise ChainUnavailable("本地链不可用，无法发布属于当前子网的任务。")
        netuid = state.get("netuid")
        genesis_hash = state.get("genesisHash")
        if netuid is None or not genesis_hash:
            raise ChainUnavailable("缺少 netuid 或 genesisHash；请先完成建网与配置。")

        task_id = f"TW-TASK-{self.store.next_task_seq():03d}"
        published_at = iso_now()
        self.store.insert_task(
            {
                "task_id": task_id,
                "genesis_hash": genesis_hash,
                "netuid": int(netuid),
                "title": str(payload.get("title", "")).strip(),
                "description": str(payload.get("description", "")).strip(),
                "type": str(payload.get("type", "product_launch")),
                "ttl_seconds": int(payload.get("ttlSeconds", self.settings.default_ttl_seconds)),
                "reward_xp": int(payload.get("rewardXp", self.settings.default_reward_xp)),
                "sources_json": json.dumps(sources, ensure_ascii=False),
                "answer_json": json.dumps(answer, ensure_ascii=False),
                "published_at": published_at,
            }
        )
        return {"taskId": task_id, "netuid": int(netuid), "publishedAt": published_at}

    # Shared reads ----------------------------------------------------------

    def list_tasks(self, session: dict) -> dict:
        netuid = self.settings.netuid
        if netuid is None:
            netuid = self.chain.network_state().get("netuid")
        tasks = self.store.list_tasks(int(netuid) if netuid is not None else None)
        items = []
        for task in tasks:
            attempt = self._latest_attempt_for(session, task["task_id"])
            items.append(
                {
                    "taskId": task["task_id"],
                    "title": task["title"],
                    "description": task["description"],
                    "status": attempt["status"] if attempt else "available",
                    "ttlSeconds": task["ttl_seconds"],
                    "rewardXp": task["reward_xp"],
                    "publishedAt": task["published_at"],
                    "attemptId": attempt["attempt_id"] if attempt else None,
                }
            )
        return {"items": items}

    # Player ----------------------------------------------------------------

    def agent_connect(self, nickname: str, appearance: str) -> tuple[dict, dict]:
        player_id = uuid.uuid4().hex
        hair = "default"
        coat = "default"
        if "白" in appearance:
            hair = "white"
        elif "黑" in appearance:
            hair = "black"
        elif "金" in appearance:
            hair = "blonde"
        if "蓝" in appearance:
            coat = "blue"
        elif "红" in appearance:
            coat = "red"
        elif "绿" in appearance:
            coat = "green"
        avatar = {"name": nickname, "hair": hair, "coat": coat}
        self.store.insert_player(
            {
                "player_id": player_id,
                "nickname": nickname,
                "avatar_json": json.dumps(avatar, ensure_ascii=False),
                "created_at": iso_now(),
            }
        )
        response = {
            "sessionId": player_id,
            "avatar": avatar,
            "engine": "rules",
            "capabilities": ["read_sources", "request_signature"],
        }
        session = {
            "role": "player",
            "pid": player_id,
            "nickname": nickname,
            "avatar": avatar,
        }
        return response, session

    def miner_status(self) -> dict:
        try:
            return self.chain.miner_status()
        except ChainUnavailable as exc:
            raise ApiError("CHAIN_UNAVAILABLE", str(exc)) from exc

    def register_miner(self, wallet_alias: str, confirmed: bool) -> dict:
        if not confirmed:
            raise ApiError("INVALID_REQUEST", "注册前必须显式确认。")
        if wallet_alias != self.settings.miner_wallet:
            raise ApiError("INVALID_REQUEST", "P0 只允许注册配置的演示钱包。")
        try:
            return self.chain.register_miner(wallet_alias)
        except ChainUnavailable as exc:
            raise ApiError("CHAIN_UNAVAILABLE", str(exc)) from exc

    def accept(self, session: dict, task_id: str) -> dict:
        task = self._require_task(task_id)
        state = self.chain.network_state()
        if not state.get("connected"):
            raise ChainUnavailable("本地链不可用，无法核验 Miner 身份。")
        if state.get("netuid") is not None and int(state["netuid"]) != int(task["netuid"]):
            raise ApiError("INVALID_REQUEST", "任务不属于当前链上的子网。")

        try:
            miner = self.chain.miner_status()
        except ChainUnavailable as exc:
            raise ApiError("CHAIN_UNAVAILABLE", str(exc)) from exc
        if not miner.get("hotkey") or not miner.get("registered"):
            raise ApiError("NOT_REGISTERED", "当前 Miner Hotkey 在目标子网没有有效 UID。")

        player_id = session["pid"]
        latest = self._refresh_attempt(self.store.latest_attempt(task_id, player_id))
        if latest is not None and latest["status"] != "expired":
            return self._accept_response(task, latest)

        now = utcnow()
        attempt_id = f"a-{uuid.uuid4().hex[:8]}"
        try:
            self.store.insert_attempt(
                {
                    "attempt_id": attempt_id,
                    "task_id": task_id,
                    "player_id": player_id,
                    "hotkey": miner["hotkey"],
                    "status": "accepted",
                    "accepted_at": to_iso(now),
                    "expires_at": to_iso(now + timedelta(seconds=int(task["ttl_seconds"]))),
                    "checks_json": "[]",
                    "updated_at": to_iso(now),
                }
            )
        except sqlite3.IntegrityError:
            # A concurrent accept won the race; return the active attempt.
            latest = self._refresh_attempt(self.store.latest_attempt(task_id, player_id))
            if latest is not None:
                return self._accept_response(task, latest)
            raise

        attempt = self.store.get_attempt(attempt_id)
        assert attempt is not None
        return self._accept_response(task, attempt)

    def execute(self, session: dict, task_id: str, attempt_id: str, source_id: str) -> dict:
        task = self._require_task(task_id)
        attempt = self._require_attempt(task_id, attempt_id, session)
        if attempt["status"] == "expired":
            raise ApiError("EXPIRED", "本次尝试已过期，请重新领取。")
        if attempt["status"] == "passed":
            raise ApiError("INVALID_REQUEST", "该任务已通过，不能重复执行。")
        if attempt["status"] == "validating":
            raise ApiError("INVALID_REQUEST", "正在验收中，不能重复派发。")

        source = next((item for item in self._task_sources(task) if item.get("id") == source_id), None)
        if source is None:
            raise ApiError("INVALID_REQUEST", f"来源 {source_id} 不属于该任务。")

        run_id = f"r-{uuid.uuid4().hex[:10]}"
        now = iso_now()
        try:
            extracted = self.extractor(
                {"id": source["id"], "label": source["label"], "text": source["text"]}
            )
        except Exception as exc:
            events = [{"at": now, "message": f"提取失败：{exc}"}]
            error = {"code": "INTERNAL", "message": "提取器执行失败。"}
            self.store.insert_run(
                {
                    "run_id": run_id,
                    "attempt_id": attempt_id,
                    "source_id": source_id,
                    "status": "failed",
                    "engine": "rules",
                    "events_json": json.dumps(events, ensure_ascii=False),
                    "created_at": now,
                }
            )
            self.store.update_attempt(
                attempt_id,
                status="failed",
                current_run_id=run_id,
                draft_json=None,
                draft_hash=None,
                score=None,
                checks_json="[]",
                receipt_id=None,
                error_json=json.dumps(error, ensure_ascii=False),
                updated_at=now,
            )
            raise ApiError("INTERNAL", "提取器执行失败。") from exc

        draft: dict | None = None
        draft_hash_value: str | None = None
        error: dict | None = None
        if isinstance(extracted, dict) and extracted.get("error") == "NO_EVIDENCE":
            status = "no_evidence"
            message = "证据不足：材料只包含预计、传闻或未确认表述，不能证明已经发布。"
        elif isinstance(extracted, dict) and all(
            isinstance(extracted.get(key), str) and extracted[key].strip() for key in DRAFT_FIELDS
        ) and _valid_date(extracted.get("eventDate")):
            draft = {key: extracted[key].strip() for key in DRAFT_FIELDS}
            draft["sourceId"] = source_id
            draft_hash_value = draft_hash(draft)
            status = "review"
            message = "规则提取完成，等待玩家复核并确认签名。"
        else:
            status = "failed"
            error = {"code": "INTERNAL", "message": "提取器返回了无法识别的结果。"}
            message = "提取结果无法解析。"

        events = [{"at": now, "message": message}]
        self.store.insert_run(
            {
                "run_id": run_id,
                "attempt_id": attempt_id,
                "source_id": source_id,
                "status": status,
                "engine": "rules",
                "draft_json": json.dumps(draft, ensure_ascii=False) if draft else None,
                "draft_hash": draft_hash_value,
                "events_json": json.dumps(events, ensure_ascii=False),
                "created_at": now,
            }
        )
        self.store.update_attempt(
            attempt_id,
            status=status,
            current_run_id=run_id,
            draft_json=json.dumps(draft, ensure_ascii=False) if draft else None,
            draft_hash=draft_hash_value,
            score=None,
            checks_json="[]",
            receipt_id=None,
            error_json=json.dumps(error, ensure_ascii=False) if error else None,
            updated_at=now,
        )
        return {"runId": run_id, "status": status}

    def result(self, session: dict, task_id: str, attempt_id: str | None = None) -> dict:
        task = self._require_task(task_id)
        if attempt_id:
            attempt = self._require_attempt(task_id, attempt_id, session)
        else:
            attempt = self._latest_attempt_for(session, task_id)
        return self._snapshot(task, attempt)

    def submit(
        self,
        session: dict,
        task_id: str,
        attempt_id: str,
        run_id: str,
        draft_hash_value: str,
        confirmed: bool,
    ) -> dict:
        task = self._require_task(task_id)
        attempt = self._require_attempt(task_id, attempt_id, session)

        if not confirmed:
            raise ApiError("INVALID_REQUEST", "提交前必须显式确认签名。")

        # Idempotency: a previous successful submission wins, even after refresh.
        existing = None
        if attempt.get("receipt_id"):
            existing = self.store.get_receipt(attempt["receipt_id"])
        if existing is None:
            existing = self.store.find_receipt(
                task["genesis_hash"], int(task["netuid"]), task_id, attempt["hotkey"]
            )
        if existing is not None:
            self.store.update_attempt(
                attempt_id,
                status="passed",
                score=existing["score"],
                receipt_id=existing["receipt_id"],
                updated_at=iso_now(),
            )
            return self._snapshot(task, self.store.get_attempt(attempt_id))

        if attempt["status"] == "expired":
            raise ApiError("EXPIRED", "本次尝试已过期，请重新领取。")
        if attempt["status"] != "review":
            raise ApiError("INVALID_REQUEST", "当前状态不可提交；请先完成提取并复核。")
        if attempt.get("current_run_id") != run_id:
            raise ApiError("STALE_DRAFT", "该运行结果已被新的执行替换。")
        if attempt.get("draft_hash") != draft_hash_value:
            raise ApiError("STALE_DRAFT", "草稿摘要与服务器冻结的草稿不一致。")

        run = self.store.get_run(run_id)
        if run is None or run["attempt_id"] != attempt_id:
            raise ApiError("STALE_DRAFT", "找不到对应的运行结果。")
        draft = _json_loads(attempt.get("draft_json"), None)
        if not isinstance(draft, dict) or draft_hash(draft) != attempt.get("draft_hash"):
            raise ApiError("STALE_DRAFT", "草稿内容已被修改，请重新复核。")

        try:
            membership = self.chain.membership(attempt["hotkey"])
        except ChainUnavailable as exc:
            raise ApiError("CHAIN_UNAVAILABLE", str(exc)) from exc
        if membership is None:
            raise ApiError("NOT_REGISTERED", "提交时链上已查不到该 Hotkey 的有效 UID。")

        score_result = score_submission(
            answer_key=self._task_answer(task),
            sources=self._task_sources(task),
            selected_source_id=run["source_id"],
            draft=draft,
        )

        payload = frozen_submission_bytes(
            genesis_hash=task["genesis_hash"],
            netuid=int(task["netuid"]),
            task_id=task_id,
            attempt_id=attempt_id,
            run_id=run_id,
            hotkey=attempt["hotkey"],
            draft=draft,
        )
        try:
            sender = self.bridge.sign_and_verify(payload)
        except SigningUnavailable as exc:
            raise ApiError("CHAIN_UNAVAILABLE", f"本机签名服务不可用：{exc}") from exc
        except SignatureInvalid as exc:
            raise ApiError("INVALID_SIGNATURE", str(exc)) from exc
        if sender != attempt["hotkey"]:
            raise ApiError("INVALID_SIGNATURE", "签名人与领取记录的 Hotkey 不一致。")

        now = iso_now()
        if not score_result["passed"]:
            self.store.update_attempt(
                attempt_id,
                status="rejected",
                score=score_result["score"],
                checks_json=json.dumps(score_result["checks"], ensure_ascii=False),
                error_json=None,
                updated_at=now,
            )
            return self._snapshot(task, self.store.get_attempt(attempt_id))

        xp = int(task["reward_xp"])
        try:
            with self.store.transaction():
                receipt_id = f"TW-{self.store.next_receipt_seq():04d}"
                badge = (
                    "见习情报员"
                    if self.store.count_rewards(attempt["player_id"]) == 0
                    else None
                )
                self.store.insert_receipt(
                    {
                        "receipt_id": receipt_id,
                        "genesis_hash": task["genesis_hash"],
                        "netuid": int(task["netuid"]),
                        "task_id": task_id,
                        "attempt_id": attempt_id,
                        "run_id": run_id,
                        "hotkey": attempt["hotkey"],
                        "miner_uid": membership["uid"],
                        "membership_block": membership["block"],
                        "signature_verified": True,
                        "engine": "rules",
                        "score": score_result["score"],
                        "passed": True,
                        "xp_granted": xp,
                        "settlement": "app_only",
                        "created_at": now,
                    }
                )
                self.store.insert_reward(
                    {
                        "reward_id": f"XP-{uuid.uuid4().hex[:12]}",
                        "genesis_hash": task["genesis_hash"],
                        "netuid": int(task["netuid"]),
                        "task_id": task_id,
                        "hotkey": attempt["hotkey"],
                        "player_id": attempt["player_id"],
                        "xp": xp,
                        "badge": badge,
                        "receipt_id": receipt_id,
                        "created_at": now,
                    }
                )
                self.store.update_attempt(
                    attempt_id,
                    status="passed",
                    score=score_result["score"],
                    checks_json=json.dumps(score_result["checks"], ensure_ascii=False),
                    receipt_id=receipt_id,
                    error_json=None,
                    updated_at=now,
                )
        except sqlite3.IntegrityError:
            existing = self.store.find_receipt(
                task["genesis_hash"], int(task["netuid"]), task_id, attempt["hotkey"]
            )
            if existing is not None:
                self.store.update_attempt(
                    attempt_id,
                    status="passed",
                    score=existing["score"],
                    receipt_id=existing["receipt_id"],
                    updated_at=iso_now(),
                )
                return self._snapshot(task, self.store.get_attempt(attempt_id))
            raise

        return self._snapshot(task, self.store.get_attempt(attempt_id))

    def rewards(self, session: dict) -> dict:
        player_id = session["pid"]
        rewards = self.store.list_rewards(player_id)
        badges: list[str] = []
        for row in rewards:
            if row.get("badge") and row["badge"] not in badges:
                badges.append(row["badge"])
        receipts = [self._receipt_dict(row) for row in self.store.list_receipts(player_id)]
        return {
            "totalXp": sum(int(row["xp"]) for row in rewards),
            "badges": badges,
            "receipts": receipts,
        }
