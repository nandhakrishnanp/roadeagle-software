"""Shared pytest fixtures. Environment is configured before importing the app."""

from __future__ import annotations

import io
import os
import tempfile
import uuid
from pathlib import Path

import pytest
from PIL import Image

TEST_ROOT = Path(tempfile.mkdtemp(prefix="roadeagle-tests-"))

os.environ.update(
    {
        "DRONE_API_KEY": "test-drone-key",
        "DASHBOARD_API_KEY": "test-dashboard-key",
        "DATABASE_URL": f"sqlite:///{(TEST_ROOT / 'test.db').as_posix()}",
        "UPLOAD_DIR": str(TEST_ROOT / "uploads"),
        "CROP_DIR": str(TEST_ROOT / "crops"),
        "VERIFIER_ENABLED": "false",
        "OLLAMA_MODEL": "test-vision",
    }
)

from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.live_telemetry import live_telemetry  # noqa: E402
from app.main import app  # noqa: E402

DRONE_HEADERS = {"X-API-Key": "test-drone-key"}
DASHBOARD_HEADERS = {"X-API-Key": "test-dashboard-key"}


@pytest.fixture(autouse=True)
def clean_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    live_telemetry.clear()  # telemetry is in-memory only; reset it like the DB
    yield
    live_telemetry.clear()


@pytest.fixture
def client():
    return TestClient(app)


def make_image_bytes(width: int = 640, height: int = 480, fmt: str = "JPEG") -> bytes:
    image = Image.new("RGB", (width, height), (90, 90, 90))
    buffer = io.BytesIO()
    image.save(buffer, format=fmt)
    return buffer.getvalue()


def pothole_box(x1: float = 100, y1: float = 100, x2: float = 200, y2: float = 220):
    return {
        "class_id": 3,
        "class_name": "D40 pothole",
        "box_xyxy": [x1, y1, x2, y2],
        "confidence": 0.75,
    }


def upload(
    client: TestClient,
    *,
    boxes=None,
    image_kind: str = "defect",
    verify: bool = False,
    client_ref: str | None = None,
    headers=DRONE_HEADERS,
    image_bytes: bytes | None = None,
    extra_payload: dict | None = None,
):
    payload = {
        "image_kind": image_kind,
        "verify": verify,
        "boxes": boxes if boxes is not None else [pothole_box()],
    }
    if client_ref is not None:
        payload["client_ref"] = client_ref
    if extra_payload:
        payload.update(extra_payload)
    return client.post(
        "/api/v1/inspections",
        headers=headers,
        files={
            "image": (
                "road.jpg",
                image_bytes if image_bytes is not None else make_image_bytes(),
                "image/jpeg",
            )
        },
        data={"payload": __import__("json").dumps(payload)},
    )


def telemetry_payload(**overrides):
    from datetime import datetime, timezone

    payload = {
        "drone_id": "roadeagle-01",
        "recorded_at": datetime.now(timezone.utc).isoformat(),
        "lat": 6.92712,
        "lon": 79.86124,
        "altitude_m": 30.4,
        "heading_deg": 182.0,
        "speed_mps": 4.8,
        "battery_pct": 87.5,
        "satellites": 14,
        "fix_type": "3d",
        "hdop": 0.8,
        "system": {
            "cpu_percent": 42.5,
            "cpu_per_core": [38.1, 45.0, 40.2, 47.8],
            "cpu_temp_c": 61.2,
            "memory_percent": 33.4,
            "memory_used_mb": 654.0,
            "memory_total_mb": 2048.0,
            "disk_percent": 41.2,
            "load_avg": [0.42, 0.38, 0.35],
            "uptime_s": 5321,
            "throttled": False,
            "throttle_flags": "0x0",
        },
    }
    payload.update(overrides)
    return payload


def new_uuid() -> str:
    return str(uuid.uuid4())
