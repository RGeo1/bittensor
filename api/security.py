from __future__ import annotations

import base64
import hashlib
import hmac
import json
import threading
import time

from fastapi import Depends, Request, Response

from api.errors import ApiError

COOKIE_NAME = "tw_session"


def _b64e(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _b64d(value: str) -> bytes:
    padding = "=" * (-len(value) % 4)
    return base64.urlsafe_b64decode(value + padding)


class SessionSigner:
    """Stateless HMAC-signed session cookie; the only auth state is the secret."""

    def __init__(self, secret: str) -> None:
        self._secret = secret.encode("utf-8")

    def dumps(self, payload: dict) -> str:
        body = dict(payload)
        body.setdefault("iat", int(time.time()))
        raw = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        signature = hmac.new(self._secret, raw, hashlib.sha256).digest()
        return f"{_b64e(raw)}.{_b64e(signature)}"

    def loads(self, token: str | None) -> dict | None:
        if not token or "." not in token:
            return None
        body_b64, signature_b64 = token.split(".", 1)
        try:
            raw = _b64d(body_b64)
            signature = _b64d(signature_b64)
        except Exception:
            return None
        expected = hmac.new(self._secret, raw, hashlib.sha256).digest()
        if not hmac.compare_digest(signature, expected):
            return None
        try:
            payload = json.loads(raw)
        except Exception:
            return None
        if not isinstance(payload, dict):
            return None
        expires = payload.get("exp")
        if expires is not None and int(expires) < time.time():
            return None
        return payload


class OwnerGate:
    """One-time Owner admin code printed at local startup."""

    def __init__(self, code: str) -> None:
        self._code = code
        self._used = False
        self._lock = threading.Lock()

    def redeem(self, code: str) -> bool:
        with self._lock:
            if self._used:
                return False
            if not hmac.compare_digest(code, self._code):
                return False
            self._used = True
            return True


def session_payload(role: str, ttl_seconds: int, **extra: object) -> dict:
    return {"role": role, "exp": int(time.time()) + ttl_seconds, **extra}


def set_session_cookie(response: Response, signer: SessionSigner, payload: dict, ttl_seconds: int) -> None:
    response.set_cookie(
        COOKIE_NAME,
        signer.dumps(payload),
        max_age=ttl_seconds,
        httponly=True,
        samesite="strict",
        path="/",
    )


def get_session(request: Request) -> dict:
    signer: SessionSigner = request.app.state.signer
    payload = signer.loads(request.cookies.get(COOKIE_NAME))
    if payload is None:
        raise ApiError("UNAUTHORIZED", "会话不存在或已失效。")
    return payload


def require_session(session: dict = Depends(get_session)) -> dict:
    return session


def require_owner(session: dict = Depends(get_session)) -> dict:
    if session.get("role") != "owner":
        raise ApiError("FORBIDDEN", "需要 Owner 会话。")
    return session


def require_player(session: dict = Depends(get_session)) -> dict:
    if session.get("role") != "player":
        raise ApiError("FORBIDDEN", "需要玩家会话。")
    return session
