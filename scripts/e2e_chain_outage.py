"""T11 real-chain outage check.

Run with the host venv: .venv/Scripts/python scripts/e2e_chain_outage.py
It stops and restarts the disposable Localnet container; the volume is kept.
"""

from __future__ import annotations

import json
import subprocess
import sys
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://127.0.0.1:8000/api"
OWNER_CODE = "demo-owner-code"


def docker(*args: str) -> None:
    subprocess.run(["docker", *args], check=True, cwd=ROOT)


def wait_api() -> None:
    for _ in range(40):
        try:
            if httpx.get(BASE + "/network", timeout=5).status_code == 200:
                return
        except Exception:
            pass
        time.sleep(2)
    raise RuntimeError("API did not become ready")


def wait_chain() -> None:
    for _ in range(40):
        result = subprocess.run(
            [sys.executable, "infra/chain_info.py"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=15,
        )
        if result.returncode == 0:
            print("chain rpc:", result.stdout.strip())
            return
        time.sleep(2)
    raise RuntimeError("chain did not come back")


def wait_chain_state() -> None:
    for _ in range(40):
        try:
            body = httpx.get(BASE + "/network", timeout=15).json()
            if body.get("connected"):
                return
        except Exception:
            pass
        time.sleep(2)
    raise RuntimeError("API still reports chain disconnected")


def main() -> None:
    docker("restart", "taoworld-api")
    wait_api()

    owner = httpx.Client(base_url=BASE, timeout=60)
    player = httpx.Client(base_url=BASE, timeout=120)

    assert owner.post("/owner/session", json={"code": OWNER_CODE}).status_code == 200
    template = owner.get("/owner/template").json()
    template["ttlSeconds"] = 600
    task = owner.post("/tasks", json=template).json()
    task_id = task["taskId"]
    print("task:", task_id)

    assert player.post(
        "/agent/connect", json={"nickname": "断链测试", "appearance": "黑发、蓝色外套"}
    ).status_code == 200
    accepted = player.post(f"/tasks/{task_id}/accept", json={}).json()
    attempt_id = accepted["attemptId"]
    executed = player.post(
        f"/tasks/{task_id}/execute", json={"attemptId": attempt_id, "sourceId": "press"}
    ).json()
    print("execute:", executed)
    snapshot = player.get(f"/tasks/{task_id}/result").json()
    body = {
        "attemptId": snapshot["attemptId"],
        "runId": snapshot["runId"],
        "draftHash": snapshot["draftHash"],
        "confirmed": True,
    }

    stopped = False
    try:
        print("stopping chain...")
        docker("stop", "taoworld-chain")
        stopped = True

        offline = player.post(f"/tasks/{task_id}/submit", json=body)
        print("offline submit:", offline.status_code, offline.json())
        assert offline.status_code == 503
        assert offline.json()["code"] == "CHAIN_UNAVAILABLE"
        after = player.get(f"/tasks/{task_id}/result").json()
        print("state after offline submit:", after["status"])
        assert after["status"] == "review"
        assert after["receipt"] is None

        print("starting chain...")
        docker("start", "taoworld-chain")
        stopped = False
        wait_chain()
        wait_chain_state()

        recovered = player.post(f"/tasks/{task_id}/submit", json=body)
        print("recovered submit:", recovered.status_code, recovered.json().get("status"))
        assert recovered.status_code == 200
        assert recovered.json()["status"] == "passed"
        receipt = recovered.json()["receipt"]
        print("receipt:", receipt["receiptId"], "signatureVerified:", receipt["signatureVerified"])
        print("T11 PASS")
    finally:
        if stopped:
            docker("start", "taoworld-chain")


if __name__ == "__main__":
    main()
