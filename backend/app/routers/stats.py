"""Aggregate statistics for dashboards."""

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..auth import Caller, require_any
from ..database import get_db, to_utc_naive
from ..models import CLASS_NAMES, Inspection, SEVERITY_BY_SCORE, Box
from ..schemas import StatsOut

router = APIRouter(prefix="/stats", tags=["stats"])

VERIFICATION_STATUSES = ["pending", "processing", "completed", "partial", "failed"]
VERDICTS = ["confirmed", "rejected", "unverified"]
IMAGE_KINDS = ["defect", "intact"]


@router.get("/summary", response_model=StatsOut)
def stats_summary(
    since: datetime | None = Query(default=None),
    until: datetime | None = Query(default=None),
    caller: Caller = Depends(require_any),
    db: Session = Depends(get_db),
) -> dict:
    inspections = db.query(Inspection)
    if since is not None:
        inspections = inspections.filter(Inspection.created_at >= to_utc_naive(since))
    if until is not None:
        inspections = inspections.filter(Inspection.created_at <= to_utc_naive(until))

    boxes = db.query(Box).join(Inspection, Box.inspection_id == Inspection.id)
    if since is not None:
        boxes = boxes.filter(Inspection.created_at >= to_utc_naive(since))
    if until is not None:
        boxes = boxes.filter(Inspection.created_at <= to_utc_naive(until))

    by_status = {status: 0 for status in VERIFICATION_STATUSES}
    for status, count in (
        inspections.with_entities(
            Inspection.verification_status, func.count(Inspection.id)
        ).group_by(Inspection.verification_status)
    ):
        by_status[status] = count

    by_verdict = {verdict: 0 for verdict in VERDICTS}
    for verdict, count in (
        boxes.with_entities(Box.verdict, func.count(Box.id)).group_by(Box.verdict)
    ):
        by_verdict[verdict] = count

    by_class = {name: 0 for name in CLASS_NAMES.values()}
    for class_name, count in (
        boxes.with_entities(Box.class_name, func.count(Box.id)).group_by(Box.class_name)
    ):
        by_class[class_name] = count

    by_severity = {label: 0 for label in SEVERITY_BY_SCORE.values()}
    for label, count in (
        boxes.filter(Box.severity_label.isnot(None))
        .with_entities(Box.severity_label, func.count(Box.id))
        .group_by(Box.severity_label)
    ):
        by_severity[label] = count

    by_image_kind = {kind: 0 for kind in IMAGE_KINDS}
    for kind, count in (
        inspections.with_entities(Inspection.image_kind, func.count(Inspection.id))
        .group_by(Inspection.image_kind)
    ):
        by_image_kind[kind] = count

    return {
        "inspections": inspections.count(),
        "boxes": boxes.count(),
        "images_with_location": inspections.filter(
            Inspection.lat.isnot(None), Inspection.lon.isnot(None)
        ).count(),
        "by_verification_status": by_status,
        "by_verdict": by_verdict,
        "by_class": by_class,
        "by_severity": by_severity,
        "by_image_kind": by_image_kind,
    }
