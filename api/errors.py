from __future__ import annotations

DEFAULT_STATUS = {
    "INVALID_REQUEST": 400,
    "UNAUTHORIZED": 401,
    "FORBIDDEN": 403,
    "NOT_FOUND": 404,
    "NOT_REGISTERED": 409,
    "EXPIRED": 409,
    "STALE_DRAFT": 409,
    "INVALID_SIGNATURE": 422,
    "CHAIN_UNAVAILABLE": 503,
    "INTERNAL": 500,
}


class ApiError(Exception):
    def __init__(self, code: str, message: str, status_code: int | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code or DEFAULT_STATUS.get(code, 400)


class ChainUnavailable(RuntimeError):
    """The local chain, wallet or SDK cannot answer a required query."""


class SigningUnavailable(RuntimeError):
    """The local signing bridge cannot produce a real signature."""


class SignatureInvalid(RuntimeError):
    """Signing or verification failed."""
