from __future__ import annotations

import time

from fastapi import APIRouter, Depends, Query, Request, Response

from api.errors import ApiError
from api.models import (
    AcceptRequest,
    AgentConnectRequest,
    ExecuteRequest,
    MinerRegisterRequest,
    OwnerSessionRequest,
    SubmitRequest,
    TaskCreateRequest,
)
from api.security import (
    require_owner,
    require_player,
    require_session,
    session_payload,
    set_session_cookie,
)

router = APIRouter(prefix="/api")


def _service(request: Request):
    return request.app.state.service


@router.get("/network")
def get_network(request: Request) -> dict:
    return _service(request).network_state()


@router.post("/owner/session")
def open_owner_session(
    payload: OwnerSessionRequest,
    request: Request,
    response: Response,
) -> dict:
    gate = request.app.state.owner_gate
    if not gate.redeem(payload.code):
        raise ApiError("FORBIDDEN", "管理码无效或已使用。")
    ttl = request.app.state.settings.session_ttl_seconds
    set_session_cookie(response, request.app.state.signer, session_payload("owner", ttl), ttl)
    return {"role": "owner"}


@router.post("/agent/connect")
def connect_agent(
    payload: AgentConnectRequest,
    request: Request,
    response: Response,
) -> dict:
    data, session = _service(request).agent_connect(payload.nickname, payload.appearance)
    ttl = request.app.state.settings.session_ttl_seconds
    cookie = session_payload(
        "player",
        ttl,
        pid=session["pid"],
        nickname=session["nickname"],
        avatar=session["avatar"],
    )
    set_session_cookie(response, request.app.state.signer, cookie, ttl)
    return data


@router.get("/miner/status")
def get_miner_status(
    request: Request,
    _session: dict = Depends(require_player),
) -> dict:
    return _service(request).miner_status()


@router.post("/miner/register")
def register_miner(
    payload: MinerRegisterRequest,
    request: Request,
    _session: dict = Depends(require_player),
) -> dict:
    return _service(request).register_miner(payload.walletAlias, payload.confirmed)


@router.get("/owner/template")
def get_owner_template(
    request: Request,
    taskId: str | None = Query(default=None),
    _session: dict = Depends(require_owner),
) -> dict:
    return _service(request).owner_template(taskId)


@router.post("/tasks", status_code=201)
def create_task(
    payload: TaskCreateRequest,
    request: Request,
    _session: dict = Depends(require_owner),
) -> dict:
    return _service(request).create_task(payload.model_dump())


@router.get("/tasks")
def list_tasks(
    request: Request,
    session: dict = Depends(require_session),
) -> dict:
    return _service(request).list_tasks(session)


@router.post("/tasks/{task_id}/accept")
def accept_task(
    task_id: str,
    request: Request,
    _payload: AcceptRequest | None = None,
    session: dict = Depends(require_player),
) -> dict:
    return _service(request).accept(session, task_id)


@router.post("/tasks/{task_id}/execute", status_code=202)
def execute_task(
    task_id: str,
    payload: ExecuteRequest,
    request: Request,
    session: dict = Depends(require_player),
) -> dict:
    return _service(request).execute(
        session, task_id, payload.attemptId, payload.sourceId
    )


@router.get("/tasks/{task_id}/result")
def get_task_result(
    task_id: str,
    request: Request,
    attemptId: str | None = Query(default=None),
    session: dict = Depends(require_session),
) -> dict:
    return _service(request).result(session, task_id, attemptId)


@router.post("/tasks/{task_id}/submit")
def submit_task(
    task_id: str,
    payload: SubmitRequest,
    request: Request,
    session: dict = Depends(require_player),
) -> dict:
    return _service(request).submit(
        session,
        task_id,
        payload.attemptId,
        payload.runId,
        payload.draftHash,
        payload.confirmed,
    )


@router.get("/user/rewards")
def get_rewards(
    request: Request,
    session: dict = Depends(require_player),
) -> dict:
    return _service(request).rewards(session)
