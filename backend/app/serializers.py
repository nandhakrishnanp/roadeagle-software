"""Builders that convert ORM objects into API response payloads."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from .database import iso, to_utc_naive, utcnow
from .live_telemetry import LiveSample
from .models import SEVERITY_BY_SCORE, Box, Inspection

_SEVERITY_RANK = {label: score for score, label in SEVERITY_BY_SCORE.items()}


def location_dict(inspection: Inspection) -> dict[str, Any]:
    return {
        "lat": inspection.lat,
        "lon": inspection.lon,
        "altitude_m": inspection.altitude_m,
        "heading_deg": inspection.heading_deg,
    }


def box_dict(box: Box) -> dict[str, Any]:
    return {
        "box_id": box.id,
        "class_id": box.class_id,
        "class_name": box.class_name,
        "box_xyxy": [box.x1, box.y1, box.x2, box.y2],
        "confidence": box.confidence,
        "verification_status": box.verification_status,
        "verifier_p_yes": box.verifier_p_yes,
        "verifier_type": box.verifier_type,
        "verdict": box.verdict,
        "severity_score": box.severity_score,
        "severity_label": box.severity_label,
        "verifier_model": box.verifier_model,
        "verifier_latency_ms": box.verifier_latency_ms,
        "verifier_error": box.verifier_error,
        "crop_path": box.crop_path,
        "crop_url": f"/api/v1/boxes/{box.id}/crop",
    }


def severity_max(boxes: list[Box]) -> str | None:
    best: str | None = None
    best_rank = -1
    for box in boxes:
        label = box.severity_label
        if label is None:
            continue
        rank = _SEVERITY_RANK.get(label, -1)
        if rank > best_rank:
            best, best_rank = label, rank
    return best


def inspection_classes(boxes: list[Box]) -> list[str]:
    """Distinct detector class names in first-seen order."""
    seen: list[str] = []
    for box in boxes:
        if box.class_name not in seen:
            seen.append(box.class_name)
    return seen


def inspection_summary(inspection: Inspection) -> dict[str, Any]:
    boxes = list(inspection.boxes)
    return {
        "inspection_id": inspection.id,
        "client_ref": inspection.client_ref,
        "image_url": f"/api/v1/inspections/{inspection.id}/image",
        "image_kind": inspection.image_kind,
        "verification_status": inspection.verification_status,
        "captured_at": iso(inspection.captured_at),
        "location": location_dict(inspection),
        "classes": inspection_classes(boxes),
        "box_count": len(boxes),
        "verified_count": sum(
            1 for box in boxes if box.verification_status == "completed"
        ),
        "failed_count": sum(1 for box in boxes if box.verification_status == "failed"),
        "confirmed_count": sum(1 for box in boxes if box.verdict == "confirmed"),
        "severity_max": severity_max(boxes),
        "created_at": iso(inspection.created_at),
    }


def inspection_detail(inspection: Inspection) -> dict[str, Any]:
    return {
        "inspection_id": inspection.id,
        "client_ref": inspection.client_ref,
        "image_url": f"/api/v1/inspections/{inspection.id}/image",
        "image_width": inspection.image_width,
        "image_height": inspection.image_height,
        "image_kind": inspection.image_kind,
        "captured_at": iso(inspection.captured_at),
        "location": location_dict(inspection),
        "notes": inspection.notes,
        "verification_status": inspection.verification_status,
        "verification_started_at": iso(inspection.verification_started_at),
        "verification_completed_at": iso(inspection.verification_completed_at),
        "created_at": iso(inspection.created_at),
        "boxes": [box_dict(box) for box in inspection.boxes],
    }


def telemetry_dict(sample: LiveSample) -> dict[str, Any]:
    return {
        "telemetry_id": sample.telemetry_id,
        "drone_id": sample.drone_id,
        "sample_id": sample.sample_id,
        "recorded_at": iso(sample.recorded_at),
        "lat": sample.lat,
        "lon": sample.lon,
        "altitude_m": sample.altitude_m,
        "heading_deg": sample.heading_deg,
        "speed_mps": sample.speed_mps,
        "vertical_speed_mps": sample.vertical_speed_mps,
        "battery_pct": sample.battery_pct,
        "satellites": sample.satellites,
        "fix_type": sample.fix_type,
        "hdop": sample.hdop,
        "system": sample.system_stats,
        "received_at": iso(sample.received_at),
    }


def telemetry_latest(sample: LiveSample, idle_timeout_seconds: float) -> dict[str, Any]:
    payload = telemetry_dict(sample)
    now = utcnow()
    recorded_at = to_utc_naive(sample.recorded_at) or now
    received_at = to_utc_naive(sample.received_at) or now
    age = max(0.0, (now - recorded_at).total_seconds())
    idle = max(0.0, (now - received_at).total_seconds())
    payload.update(
        {
            "age_seconds": round(age, 3),
            "active": idle <= idle_timeout_seconds,
            "idle_seconds": round(idle, 3),
        }
    )
    return payload


def parse_since(value: datetime | None) -> datetime | None:
    return to_utc_naive(value)
