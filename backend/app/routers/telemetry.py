"""Drone telemetry ingestion and retrieval (live, in-memory only).

Nothing is written to the database: while a drone is online its samples are
kept in RAM and served as stats/track; once it has been silent for the idle
timeout it is offline — ``GET /latest`` returns 404 (no stats), history is
empty, and in-memory samples are dropped lazily on the next access. There is
no background scheduler/pruning and a restart clears all telemetry.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, Query, Response

from ..auth import Caller, require_any, require_drone
from ..config import get_settings
from ..database import to_utc_naive, utcnow
from ..errors import ApiError
from ..live_telemetry import live_telemetry
from ..schemas import TelemetryIn, TelemetryLatestOut, TelemetryOut, TelemetryPage
from ..serializers import telemetry_dict, telemetry_latest

router = APIRouter(prefix="/telemetry", tags=["telemetry"])


@router.post("", response_model=TelemetryOut, status_code=201)
def post_telemetry(
    sample: TelemetryIn,
    response: Response,
    caller: Caller = Depends(require_drone),
) -> dict:
    settings = get_settings()
    idle_timeout = settings.idle_timeout_seconds

    if sample.sample_id:
        existing = live_telemetry.find_live(str(sample.sample_id), idle_timeout)
        if existing is not None:
            response.status_code = 200
            return telemetry_dict(existing)

    now = utcnow()
    recorded_at = to_utc_naive(sample.recorded_at) or now
    if recorded_at > now + timedelta(minutes=5):
        raise ApiError(
            422,
            "validation_error",
            "recorded_at must not be more than 5 minutes in the future",
            [{"field": "recorded_at", "message": "timestamp is too far in the future"}],
        )
    max_age = timedelta(hours=settings.telemetry_max_age_hours)
    if recorded_at < now - max_age:
        raise ApiError(
            422,
            "validation_error",
            f"recorded_at must not be older than {settings.telemetry_max_age_hours} hours",
            [{"field": "recorded_at", "message": "timestamp is too old"}],
        )

    system_stats = None
    if sample.system is not None:
        system_stats = sample.system.model_dump(exclude_none=True) or None

    stored, created = live_telemetry.add(
        drone_id=sample.drone_id,
        sample_id=str(sample.sample_id) if sample.sample_id else None,
        recorded_at=recorded_at,
        lat=sample.lat,
        lon=sample.lon,
        altitude_m=sample.altitude_m,
        heading_deg=sample.heading_deg,
        speed_mps=sample.speed_mps,
        vertical_speed_mps=sample.vertical_speed_mps,
        battery_pct=sample.battery_pct,
        satellites=sample.satellites,
        fix_type=sample.fix_type,
        hdop=sample.hdop,
        system_stats=system_stats,
        idle_timeout_seconds=idle_timeout,
        received_at=now,
    )
    response.status_code = 201 if created else 200
    return telemetry_dict(stored)


@router.get("/latest", response_model=TelemetryLatestOut)
def get_latest_telemetry(
    drone_id: str | None = Query(default=None),
    caller: Caller = Depends(require_any),
) -> dict:
    settings = get_settings()
    sample = live_telemetry.latest(drone_id, settings.idle_timeout_seconds)
    if sample is None:
        # Offline (or never seen): no live stats to show.
        raise ApiError(404, "not_found", "No live telemetry sample (drone offline)")
    return telemetry_latest(sample, settings.idle_timeout_seconds)


@router.get("", response_model=TelemetryPage)
def list_telemetry(
    drone_id: str | None = Query(default=None),
    since: datetime | None = Query(default=None),
    until: datetime | None = Query(default=None),
    order: Literal["asc", "desc"] = Query(default="desc"),
    limit: int = Query(default=100, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
    caller: Caller = Depends(require_any),
) -> dict:
    settings = get_settings()
    items, total = live_telemetry.history(
        drone_id=drone_id,
        since=to_utc_naive(since),
        until=to_utc_naive(until),
        order=order,
        limit=limit,
        offset=offset,
        idle_timeout_seconds=settings.idle_timeout_seconds,
    )
    return {
        "items": [telemetry_dict(row) for row in items],
        "total": total,
        "limit": limit,
        "offset": offset,
    }
