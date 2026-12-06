"""Box crop retrieval and manual review."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from .. import storage
from ..auth import Caller, require_any
from ..database import get_db
from ..errors import ApiError
from ..models import Box
from ..schemas import BoxOut, BoxUpdate
from ..serializers import box_dict

router = APIRouter(prefix="/boxes", tags=["boxes"])


def _get_box(db: Session, box_id: int) -> Box:
    box = db.get(Box, box_id)
    if box is None:
        raise ApiError(404, "not_found", "Box not found")
    return box


@router.get("/{box_id}/crop")
def get_box_crop(
    box_id: int,
    caller: Caller = Depends(require_any),
    db: Session = Depends(get_db),
):
    box = _get_box(db, box_id)

    if box.crop_path:
        stored = storage.resolve_path(box.crop_path)
        if stored.is_file():
            return FileResponse(
                stored,
                media_type="image/jpeg",
                headers={"Cache-Control": "public, max-age=86400"},
            )

    inspection = box.inspection
    if inspection is None:
        raise ApiError(404, "not_found", "Source inspection is missing")

    jpeg = storage.make_on_demand_crop(
        inspection.image_path, [box.x1, box.y1, box.x2, box.y2]
    )
    return Response(content=jpeg, media_type="image/jpeg")


@router.patch("/{box_id}", response_model=BoxOut)
def review_box(
    box_id: int,
    update: BoxUpdate,
    caller: Caller = Depends(require_any),
    db: Session = Depends(get_db),
) -> dict:
    box = _get_box(db, box_id)
    supplied = update.model_fields_set

    if "verdict" in supplied:
        if update.verdict is None:
            raise ApiError(
                422,
                "validation_error",
                "verdict cannot be null",
                [{"field": "verdict", "message": "verdict is required"}],
            )
        box.verdict = update.verdict

    if {"severity_score", "severity_label"} & supplied:
        if update.severity_score is None and update.severity_label is None:
            box.severity_score = None
            box.severity_label = None
        else:
            box.severity_score = update.severity_score
            box.severity_label = update.severity_label

    db.commit()
    db.refresh(box)
    return box_dict(box)
