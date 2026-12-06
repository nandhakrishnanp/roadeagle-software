"""Inspection ingestion and read endpoints."""

from __future__ import annotations

import json
import logging
from datetime import datetime

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import ValidationError
from sqlalchemy import or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from .. import storage
from ..auth import Caller, require_any, require_drone
from ..config import get_settings
from ..database import SessionLocal, get_db, iso, to_utc_naive, utcnow
from ..errors import ApiError, format_location
from ..models import Box, Inspection
from ..schemas import (
    ImageKind,
    InspectionCreateOut,
    InspectionDetailOut,
    InspectionPage,
    InspectionPayload,
    InspectionStatusOut,
    SeverityLabel,
    Verdict,
    VerificationStatus,
    VerifyQueuedOut,
)
from ..serializers import inspection_detail, inspection_summary
from ..verifier import ollama_healthy, verifier_available

logger = logging.getLogger("roadeagle.inspections")

router = APIRouter(prefix="/inspections", tags=["inspections"])


def _get_inspection(db: Session, inspection_id: int) -> Inspection:
    inspection = (
        db.query(Inspection)
        .options(joinedload(Inspection.boxes))
        .filter(Inspection.id == inspection_id)
        .first()
    )
    if inspection is None:
        raise ApiError(404, "not_found", "Inspection not found")
    return inspection


def _create_response(inspection: Inspection) -> dict:
    return {
        "inspection_id": inspection.id,
        "client_ref": inspection.client_ref,
        "image_url": f"/api/v1/inspections/{inspection.id}/image",
        "verification_status": inspection.verification_status,
        "status_url": f"/api/v1/inspections/{inspection.id}/status",
        "box_count": len(inspection.boxes),
    }


@router.post(
    "",
    response_model=InspectionCreateOut,
    status_code=202,
    responses={
        200: {"description": "Existing inspection returned for a replayed client_ref"},
        201: {"description": "Stored without verification"},
    },
)
async def create_inspection(
    response: Response,
    image: UploadFile = File(...),
    payload: str = Form(...),
    caller: Caller = Depends(require_drone),
    db: Session = Depends(get_db),
) -> dict:
    settings = get_settings()

    try:
        raw_payload = json.loads(payload)
    except (json.JSONDecodeError, TypeError) as exc:
        raise ApiError(400, "bad_request", "payload part is not valid JSON") from exc

    try:
        data = InspectionPayload.model_validate(raw_payload)
    except ValidationError as exc:
        errors = [
            {
                "field": format_location(tuple(item.get("loc", ()))),
                "message": item.get("msg", "invalid value"),
            }
            for item in exc.errors()
        ]
        raise ApiError(422, "validation_error", "Payload validation failed", errors) from exc

    client_ref = str(data.client_ref) if data.client_ref else None
    if client_ref:
        existing = (
            db.query(Inspection)
            .options(joinedload(Inspection.boxes))
            .filter(Inspection.client_ref == client_ref)
            .first()
        )
        if existing is not None:
            response.status_code = 200
            return _create_response(existing)

    contents = await image.read()
    if len(contents) > settings.max_upload_bytes:
        raise ApiError(
            413,
            "image_too_large",
            f"Image exceeds the {settings.max_upload_mb} MB upload limit",
        )

    info = storage.validate_image_bytes(contents)

    errors: list[dict[str, str]] = []
    for index, box in enumerate(data.boxes):
        x1, y1, x2, y2 = box.box_xyxy
        if x1 < 0 or y1 < 0 or x2 > info.width or y2 > info.height:
            errors.append(
                {
                    "field": f"boxes[{index}].box_xyxy",
                    "message": (
                        f"box must lie within the image bounds "
                        f"0..{info.width} x 0..{info.height}"
                    ),
                }
            )
    if errors:
        raise ApiError(422, "validation_error", "Box validation failed", errors)

    should_verify = bool(data.verify and settings.verifier_enabled and data.boxes)

    location = data.location
    now = utcnow()

    inspection = Inspection(
        client_ref=client_ref,
        image_path="",
        image_width=info.width,
        image_height=info.height,
        image_kind=data.image_kind,
        captured_at=to_utc_naive(data.captured_at),
        lat=location.lat if location else None,
        lon=location.lon if location else None,
        altitude_m=location.altitude_m if location else None,
        heading_deg=location.heading_deg if location else None,
        notes=data.notes,
        verification_status="pending" if should_verify else "completed",
        verification_started_at=None,
        verification_completed_at=None if should_verify else now,
        created_at=now,
    )
    for box in data.boxes:
        x1, y1, x2, y2 = box.box_xyxy
        inspection.boxes.append(
            Box(
                class_id=box.class_id,
                class_name=box.class_name,
                x1=x1,
                y1=y1,
                x2=x2,
                y2=y2,
                confidence=box.confidence,
                verification_status="pending" if should_verify else "completed",
                verdict="unverified",
                created_at=now,
            )
        )

    saved_path = storage.save_upload(contents, info.ext)
    inspection.image_path = storage.store_path(saved_path)

    try:
        db.add(inspection)
        db.commit()
    except IntegrityError:
        # A concurrent request created the same client_ref first.
        db.rollback()
        saved_path.unlink(missing_ok=True)
        if client_ref:
            existing = (
                db.query(Inspection)
                .options(joinedload(Inspection.boxes))
                .filter(Inspection.client_ref == client_ref)
                .first()
            )
            if existing is not None:
                response.status_code = 200
                return _create_response(existing)
        raise ApiError(500, "internal_error", "Could not store the inspection")

    db.refresh(inspection)
    response.status_code = 202 if should_verify else 201
    return _create_response(inspection)


@router.get("", response_model=InspectionPage)
def list_inspections(
    image_kind: ImageKind | None = Query(default=None),
    verification_status: VerificationStatus | None = Query(default=None),
    class_id: int | None = Query(default=None, ge=0, le=3),
    verdict: Verdict | None = Query(default=None),
    severity: SeverityLabel | None = Query(default=None),
    since: datetime | None = Query(default=None),
    until: datetime | None = Query(default=None),
    has_location: bool | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    caller: Caller = Depends(require_any),
    db: Session = Depends(get_db),
) -> dict:
    query = db.query(Inspection)

    if image_kind:
        query = query.filter(Inspection.image_kind == image_kind)
    if verification_status:
        query = query.filter(Inspection.verification_status == verification_status)
    if class_id is not None:
        query = query.filter(Inspection.boxes.any(Box.class_id == class_id))
    if verdict:
        query = query.filter(Inspection.boxes.any(Box.verdict == verdict))
    if severity:
        query = query.filter(Inspection.boxes.any(Box.severity_label == severity))
    if since is not None:
        query = query.filter(Inspection.created_at >= to_utc_naive(since))
    if until is not None:
        query = query.filter(Inspection.created_at <= to_utc_naive(until))
    if has_location is True:
        query = query.filter(Inspection.lat.isnot(None), Inspection.lon.isnot(None))
    elif has_location is False:
        query = query.filter(
            or_(Inspection.lat.is_(None), Inspection.lon.is_(None))
        )

    total = query.count()
    items = (
        query.options(joinedload(Inspection.boxes))
        .order_by(Inspection.created_at.desc(), Inspection.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )
    return {
        "items": [inspection_summary(item) for item in items],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/{inspection_id}", response_model=InspectionDetailOut)
def get_inspection(
    inspection_id: int,
    caller: Caller = Depends(require_any),
    db: Session = Depends(get_db),
) -> dict:
    inspection = _get_inspection(db, inspection_id)
    return inspection_detail(inspection)


@router.get("/{inspection_id}/status", response_model=InspectionStatusOut)
def get_inspection_status(
    inspection_id: int,
    caller: Caller = Depends(require_any),
    db: Session = Depends(get_db),
) -> dict:
    inspection = _get_inspection(db, inspection_id)
    boxes = list(inspection.boxes)
    verified = sum(1 for box in boxes if box.verification_status == "completed")
    failed = sum(1 for box in boxes if box.verification_status == "failed")
    return {
        "inspection_id": inspection.id,
        "verification_status": inspection.verification_status,
        "total_boxes": len(boxes),
        "verified": verified,
        "failed": failed,
        "started_at": iso(inspection.verification_started_at),
        "completed_at": iso(inspection.verification_completed_at),
    }


@router.get("/{inspection_id}/image")
def get_inspection_image(
    inspection_id: int,
    caller: Caller = Depends(require_any),
    db: Session = Depends(get_db),
):
    inspection = _get_inspection(db, inspection_id)
    path = storage.resolve_path(inspection.image_path)
    if not path.is_file():
        raise ApiError(404, "not_found", "Inspection image is missing")

    stat = path.stat()
    etag = f'"{stat.st_mtime_ns}-{stat.st_size}"'
    return FileResponse(
        path,
        media_type=storage.media_type_for_path(path),
        headers={"ETag": etag, "Cache-Control": "public, max-age=86400"},
    )


@router.post("/{inspection_id}/verify", response_model=VerifyQueuedOut, status_code=202)
def verify_inspection(
    inspection_id: int,
    force: bool = Query(default=False),
    caller: Caller = Depends(require_drone),
    db: Session = Depends(get_db),
) -> dict:
    settings = get_settings()
    inspection = _get_inspection(db, inspection_id)

    if inspection.verification_status in {"pending", "processing"}:
        raise ApiError(
            409,
            "already_processing",
            "Inspection is already queued or being verified",
        )

    if not verifier_available(settings) or not ollama_healthy(settings):
        raise ApiError(
            503,
            "verifier_unavailable",
            "The verifier is disabled or the Ollama endpoint is unavailable",
        )

    boxes = list(inspection.boxes)
    if force:
        targets = boxes
    else:
        targets = [
            box
            for box in boxes
            if box.verification_status == "failed" or box.verdict == "unverified"
        ]

    if not targets:
        return {
            "inspection_id": inspection.id,
            "verification_status": inspection.verification_status,
            "status_url": f"/api/v1/inspections/{inspection.id}/status",
        }

    for box in targets:
        box.verification_status = "pending"
        box.verdict = "unverified"
        box.verifier_p_yes = None
        box.verifier_type = None
        box.severity_score = None
        box.severity_label = None
        box.verifier_error = None
        box.verifier_latency_ms = None

    inspection.verification_status = "pending"
    inspection.verification_started_at = None
    inspection.verification_completed_at = None
    db.commit()

    return {
        "inspection_id": inspection.id,
        "verification_status": "pending",
        "status_url": f"/api/v1/inspections/{inspection.id}/status",
    }
