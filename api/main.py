from __future__ import annotations

import ipaddress
import logging
import secrets
from typing import Callable

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from api.chain import LocalChainAdapter
from api.config import Settings
from api.errors import ApiError, ChainUnavailable, SignatureInvalid, SigningUnavailable
from api.routes import router
from api.security import OwnerGate, SessionSigner
from api.service import TaskService
from api.store import Store
from bridge.signing import BittensorBridge

logger = logging.getLogger("tao_world")


def default_extractor(source: dict) -> dict:
    from agent.extract import extract

    return extract(source)


def create_app(
    settings: Settings | None = None,
    *,
    chain=None,
    bridge=None,
    extractor: Callable[[dict], dict] | None = None,
) -> FastAPI:
    settings = settings or Settings.from_env()
    store = Store(settings.db_path)
    chain = chain or LocalChainAdapter(settings)
    bridge = bridge or BittensorBridge(settings)
    service = TaskService(settings, store, chain, bridge, extractor or default_extractor)
    signer = SessionSigner(settings.session_secret)

    owner_code = settings.owner_code or secrets.token_urlsafe(12)
    owner_gate = OwnerGate(owner_code)

    app = FastAPI(title="TAO World API", version="1.0.0")
    app.state.settings = settings
    app.state.store = store
    app.state.service = service
    app.state.signer = signer
    app.state.owner_gate = owner_gate

    app.include_router(router)

    @app.exception_handler(ApiError)
    async def handle_api_error(_request: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={"code": exc.code, "message": exc.message},
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=400,
            content={"code": "INVALID_REQUEST", "message": "请求字段不合法。"},
        )

    @app.exception_handler(ChainUnavailable)
    async def handle_chain_unavailable(_request: Request, exc: ChainUnavailable) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={"code": "CHAIN_UNAVAILABLE", "message": str(exc)},
        )

    @app.exception_handler(SigningUnavailable)
    async def handle_signing_unavailable(_request: Request, exc: SigningUnavailable) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={"code": "CHAIN_UNAVAILABLE", "message": str(exc)},
        )

    @app.exception_handler(SignatureInvalid)
    async def handle_signature_invalid(_request: Request, exc: SignatureInvalid) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={"code": "INVALID_SIGNATURE", "message": str(exc)},
        )

    @app.exception_handler(Exception)
    async def handle_unexpected(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("unhandled error", exc_info=exc)
        return JSONResponse(
            status_code=500,
            content={"code": "INTERNAL", "message": "服务内部错误。"},
        )

    @app.middleware("http")
    async def local_origin_guard(request: Request, call_next):
        client_host = request.client.host if request.client else None
        trusted = client_host in {None, "127.0.0.1", "::1", "localhost", "testclient"}
        if not trusted and client_host:
            try:
                trusted = ipaddress.ip_address(client_host).is_loopback
            except ValueError:
                trusted = False
        # Behind Docker's published port the client IP is the bridge gateway;
        # accept it only when the request target is a local host header.
        if not trusted:
            host_name = request.headers.get("host", "").split(":")[0].strip("[]")
            trusted = host_name in {"127.0.0.1", "localhost"}
        if not trusted:
            return JSONResponse(
                status_code=403,
                content={"code": "FORBIDDEN", "message": "只接受本机请求。"},
            )
        if request.method in {"POST", "PUT", "PATCH", "DELETE"}:
            origin = request.headers.get("origin")
            if origin and origin not in settings.allowed_origins:
                return JSONResponse(
                    status_code=403,
                    content={"code": "FORBIDDEN", "message": "请求来源不受信任。"},
                )
        return await call_next(request)

    if settings.owner_code is None:
        print(f"[TAO World] Owner 一次性管理码: {owner_code}", flush=True)

    return app
