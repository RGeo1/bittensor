from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from agent.extract import extract
from api.config import Settings
from api.main import create_app
from api.timeutil import iso_now
from tests.fakes import FakeBridge, FakeChain

ROOT = Path(__file__).resolve().parents[1]


def no_answer_key(value) -> bool:
    if isinstance(value, dict):
        return "answerKey" not in value and all(no_answer_key(item) for item in value.values())
    if isinstance(value, list):
        return all(no_answer_key(item) for item in value)
    return True


def make_app(tmp_path, chain: FakeChain | None = None, bridge: FakeBridge | None = None):
    settings = Settings(
        db_path=str(tmp_path / "test.db"),
        fixtures_dir=str(ROOT / "fixtures"),
        netuid=2,
        genesis_hash="0xgenesis",
        owner_ss58="5FakeOwnerHotkey",
        owner_code="test-owner-code",
        session_secret="test-secret",
        verifier_hotkey="5FakeValidatorHotkey",
        miner_wallet="tw-miner",
    )
    chain = chain or FakeChain(netuid=2)
    bridge = bridge or FakeBridge(chain.hotkey)
    application = create_app(settings, chain=chain, bridge=bridge, extractor=extract)
    application.state.fake_chain = chain
    application.state.fake_bridge = bridge
    return application


@pytest.fixture()
def app(tmp_path):
    application = make_app(tmp_path)
    yield application
    application.state.store.close()


def owner_login(client: TestClient) -> None:
    response = client.post("/api/owner/session", json={"code": "test-owner-code"})
    assert response.status_code == 200, response.text


def player_connect(client: TestClient) -> dict:
    response = client.post(
        "/api/agent/connect",
        json={"nickname": "浩邦", "appearance": "白发、蓝色外套"},
    )
    assert response.status_code == 200, response.text
    return response.json()


def publish(owner: TestClient, template: dict | None = None) -> dict:
    if template is None:
        template = owner.get("/api/owner/template")
        assert template.status_code == 200
        template = template.json()
    response = owner.post("/api/tasks", json=template)
    assert response.status_code == 201, response.text
    return response.json()


def accept(player: TestClient, task_id: str) -> dict:
    response = player.post(f"/api/tasks/{task_id}/accept", json={})
    assert response.status_code == 200, response.text
    return response.json()


def execute(player: TestClient, task_id: str, attempt_id: str, source_id: str) -> dict:
    response = player.post(
        f"/api/tasks/{task_id}/execute",
        json={"attemptId": attempt_id, "sourceId": source_id},
    )
    assert response.status_code == 202, response.text
    return response.json()


def review(player: TestClient, task_id: str) -> dict:
    response = player.get(f"/api/tasks/{task_id}/result")
    assert response.status_code == 200, response.text
    return response.json()


def submit(player: TestClient, task_id: str, snapshot: dict) -> dict:
    response = player.post(
        f"/api/tasks/{task_id}/submit",
        json={
            "attemptId": snapshot["attemptId"],
            "runId": snapshot["runId"],
            "draftHash": snapshot["draftHash"],
            "confirmed": True,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_full_flow_and_idempotent_reward(app):
    with TestClient(app) as owner, TestClient(app) as player:
        owner_login(owner)
        player_connect(player)

        template = owner.get("/api/owner/template")
        assert template.status_code == 200
        assert "answerKey" in template.json()

        published = publish(owner)
        task_id = published["taskId"]

        listed = player.get("/api/tasks")
        assert listed.status_code == 200
        items = listed.json()["items"]
        assert items[0]["taskId"] == task_id
        assert items[0]["status"] == "available"
        assert no_answer_key(items)

        status = player.get("/api/miner/status").json()
        assert status["registered"] is True
        assert status["uid"] == 0  # UID 0 is valid

        accepted = accept(player, task_id)
        assert accepted["status"] == "accepted"
        attempt_id = accepted["attemptId"]
        assert no_answer_key(accepted)

        executed = execute(player, task_id, attempt_id, "press")
        assert executed["status"] == "review"
        snapshot = review(player, task_id)
        assert snapshot["draft"]["product"] == "星环一号"
        assert snapshot["draftHash"]
        assert no_answer_key(snapshot)

        passed = submit(player, task_id, snapshot)
        assert passed["status"] == "passed"
        assert passed["score"] == 100
        assert passed["receipt"]["signatureVerified"] is True
        assert passed["receipt"]["xpGranted"] == 100
        assert passed["receipt"]["minerUid"] == 0
        assert no_answer_key(passed)
        receipt_id = passed["receipt"]["receiptId"]

        owner_view = owner.get(
            f"/api/tasks/{task_id}/result", params={"attemptId": attempt_id}
        )
        assert owner_view.status_code == 200
        assert owner_view.json()["receipt"]["receiptId"] == receipt_id

        again = submit(player, task_id, snapshot)
        assert again["receipt"]["receiptId"] == receipt_id
        assert again["receipt"]["xpGranted"] == 100

        rewards = player.get("/api/user/rewards")
        assert rewards.status_code == 200
        rewards_body = rewards.json()
        assert rewards_body["totalXp"] == 100
        assert rewards_body["badges"] == ["见习情报员"]
        assert len(rewards_body["receipts"]) == 1


def test_rumor_returns_no_evidence(app):
    with TestClient(app) as owner, TestClient(app) as player:
        owner_login(owner)
        player_connect(player)
        task_id = publish(owner)["taskId"]
        attempt_id = accept(player, task_id)["attemptId"]

        executed = execute(player, task_id, attempt_id, "wire")
        assert executed["status"] == "no_evidence"

        snapshot = review(player, task_id)
        assert snapshot["status"] == "no_evidence"
        assert snapshot["draft"] is None
        assert snapshot["receipt"] is None

        rewards = player.get("/api/user/rewards").json()
        assert rewards["totalXp"] == 0
        assert rewards["receipts"] == []


def test_permissions_and_answer_key(app):
    with TestClient(app) as owner, TestClient(app) as player:
        owner_login(owner)
        player_connect(player)
        task_id = publish(owner)["taskId"]

        template = owner.get("/api/owner/template").json()
        assert player.post("/api/tasks", json=template).status_code == 403
        assert player.get("/api/owner/template").status_code == 403
        assert owner.post(f"/api/tasks/{task_id}/accept", json={}).status_code == 403

        owner_template = owner.get("/api/owner/template", params={"taskId": task_id})
        assert owner_template.status_code == 200
        assert "answerKey" in owner_template.json()


def test_stale_draft_is_rejected(app):
    with TestClient(app) as owner, TestClient(app) as player:
        owner_login(owner)
        player_connect(player)
        task_id = publish(owner)["taskId"]
        attempt_id = accept(player, task_id)["attemptId"]

        first = execute(player, task_id, attempt_id, "press")
        first_snapshot = review(player, task_id)
        execute(player, task_id, attempt_id, "press")
        second_snapshot = review(player, task_id)
        assert first["runId"] != second_snapshot["runId"]

        response = player.post(
            f"/api/tasks/{task_id}/submit",
            json={
                "attemptId": attempt_id,
                "runId": first["runId"],
                "draftHash": first_snapshot["draftHash"],
                "confirmed": True,
            },
        )
        assert response.status_code == 409
        assert response.json()["code"] == "STALE_DRAFT"


def test_expired_attempt_can_be_reclaimed(app):
    with TestClient(app) as owner, TestClient(app) as player:
        owner_login(owner)
        player_connect(player)
        task_id = publish(owner)["taskId"]
        first = accept(player, task_id)
        first_attempt = first["attemptId"]

        app.state.store.update_attempt(
            first_attempt,
            expires_at="2020-01-01T00:00:00Z",
            updated_at=iso_now(),
        )
        expired = review(player, task_id)
        assert expired["status"] == "expired"

        second = accept(player, task_id)
        assert second["attemptId"] != first_attempt
        assert second["status"] == "accepted"

        # Repeating while the new attempt is active returns the same one.
        third = accept(player, task_id)
        assert third["attemptId"] == second["attemptId"]
        assert third["expiresAt"] == second["expiresAt"]


def test_accept_is_idempotent_while_active(app):
    with TestClient(app) as owner, TestClient(app) as player:
        owner_login(owner)
        player_connect(player)
        task_id = publish(owner)["taskId"]
        first = accept(player, task_id)
        second = accept(player, task_id)
        assert first["attemptId"] == second["attemptId"]
        assert first["expiresAt"] == second["expiresAt"]


def test_wrong_draft_hash_is_rejected(app):
    with TestClient(app) as owner, TestClient(app) as player:
        owner_login(owner)
        player_connect(player)
        task_id = publish(owner)["taskId"]
        attempt_id = accept(player, task_id)["attemptId"]
        execute(player, task_id, attempt_id, "press")
        snapshot = review(player, task_id)

        response = player.post(
            f"/api/tasks/{task_id}/submit",
            json={
                "attemptId": attempt_id,
                "runId": snapshot["runId"],
                "draftHash": "0" * 64,
                "confirmed": True,
            },
        )
        assert response.status_code == 409
        assert response.json()["code"] == "STALE_DRAFT"


def test_t03_unregistered_miner_is_rejected(tmp_path):
    application = make_app(tmp_path, chain=FakeChain(netuid=2, registered=False))
    try:
        with TestClient(application) as owner, TestClient(application) as player:
            owner_login(owner)
            player_connect(player)
            task_id = publish(owner)["taskId"]

            response = player.post(f"/api/tasks/{task_id}/accept", json={})
            assert response.status_code == 409
            assert response.json()["code"] == "NOT_REGISTERED"

            listed = player.get("/api/tasks").json()["items"]
            assert listed[0]["status"] == "available"
    finally:
        application.state.store.close()


def test_t08_tampered_signer_is_rejected(app):
    with TestClient(app) as owner, TestClient(app) as player:
        owner_login(owner)
        player_connect(player)
        task_id = publish(owner)["taskId"]
        attempt_id = accept(player, task_id)["attemptId"]
        execute(player, task_id, attempt_id, "press")
        snapshot = review(player, task_id)

        # The verifier authenticates a different hotkey than the attempt owner.
        app.state.service.bridge = FakeBridge(
            app.state.fake_chain.hotkey, sender="5WrongSignerHotkey"
        )
        response = player.post(
            f"/api/tasks/{task_id}/submit",
            json={
                "attemptId": attempt_id,
                "runId": snapshot["runId"],
                "draftHash": snapshot["draftHash"],
                "confirmed": True,
            },
        )
        assert response.status_code == 422
        assert response.json()["code"] == "INVALID_SIGNATURE"

        after = review(player, task_id)
        assert after["status"] == "review"
        assert after["receipt"] is None
        assert player.get("/api/user/rewards").json()["totalXp"] == 0
