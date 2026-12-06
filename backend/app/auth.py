"""Shared API-key authentication and role checks."""

from __future__ import annotations

import secrets
from dataclasses import dataclass

from fastapi import Depends, Security
from fastapi.security import APIKeyHeader

from .config import get_settings
from .errors import ApiError

DRONE = "drone"
DASHBOARD = "dashboard"

api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


@dataclass(frozen=True)
class Caller:
    role: str


def _matches(supplied: str, expected: str) -> bool:
    return secrets.compare_digest(supplied.encode("utf-8"), expected.encode("utf-8"))


def require_caller(
    x_api_key: str | None = Security(api_key_header),
) -> Caller:
    """Resolve either API key; raise 401 when missing or unknown."""
    if not x_api_key:
        raise ApiError(401, "invalid_api_key", "X-API-Key header is required")

    settings = get_settings()
    # Compare against both keys in constant time, regardless of which one matches.
    drone_match = _matches(x_api_key, settings.drone_api_key)
    dashboard_match = _matches(x_api_key, settings.dashboard_api_key)

    if drone_match:
        return Caller(role=DRONE)
    if dashboard_match:
        return Caller(role=DASHBOARD)
    raise ApiError(401, "invalid_api_key", "The supplied API key is not valid")


def require_drone(caller: Caller = Depends(require_caller)) -> Caller:
    """Allow only the drone key (write endpoints)."""
    if caller.role != DRONE:
        raise ApiError(
            403,
            "read_only_key",
            "The dashboard key is read-only for this endpoint",
        )
    return caller


def require_any(caller: Caller = Depends(require_caller)) -> Caller:
    """Allow either the drone or dashboard key."""
    return caller
