from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field


def _env_int(name: str, default: int | None = None) -> int | None:
    value = os.getenv(name)
    if value is None or value.strip() == "":
        return default
    return int(value)


@dataclass(frozen=True)
class Settings:
    db_path: str = "data/taoworld.db"
    fixtures_dir: str = "fixtures"
    network: str = "local"
    chain_endpoint: str = "ws://127.0.0.1:9944"
    netuid: int | None = None
    genesis_hash: str | None = None
    owner_ss58: str | None = None
    wallet_path: str | None = None
    miner_wallet: str = "tw-miner"
    verifier_wallet: str = "tw-validator"
    verifier_hotkey: str | None = None
    owner_code: str | None = None
    session_secret: str = field(default_factory=lambda: secrets.token_hex(32))
    session_ttl_seconds: int = 8 * 3600
    default_ttl_seconds: int = 120
    default_reward_xp: int = 100
    allowed_origins: tuple[str, ...] = (
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:8000",
        "http://localhost:8000",
    )

    @classmethod
    def from_env(cls) -> "Settings":
        return cls(
            db_path=os.getenv("TAO_DB_PATH", "data/taoworld.db"),
            fixtures_dir=os.getenv("TAO_FIXTURES_DIR", "fixtures"),
            network=os.getenv("TAO_NETWORK", "local"),
            chain_endpoint=os.getenv("TAO_CHAIN_ENDPOINT", "ws://127.0.0.1:9944"),
            netuid=_env_int("TAO_NETUID"),
            genesis_hash=os.getenv("TAO_GENESIS_HASH") or None,
            owner_ss58=os.getenv("TAO_OWNER_SS58") or None,
            wallet_path=os.getenv("TAO_WALLET_PATH") or os.getenv("BT_WALLET_PATH") or None,
            miner_wallet=os.getenv("TAO_MINER_WALLET", "tw-miner"),
            verifier_wallet=os.getenv("TAO_VERIFIER_WALLET", "tw-validator"),
            verifier_hotkey=os.getenv("TAO_VERIFIER_HOTKEY") or None,
            owner_code=os.getenv("TAO_OWNER_CODE") or None,
            session_secret=os.getenv("TAO_SESSION_SECRET") or secrets.token_hex(32),
            session_ttl_seconds=_env_int("TAO_SESSION_TTL_SECONDS", 8 * 3600) or 8 * 3600,
            default_ttl_seconds=_env_int("TAO_DEFAULT_TTL_SECONDS", 120) or 120,
            default_reward_xp=_env_int("TAO_DEFAULT_REWARD_XP", 100) or 100,
        )
