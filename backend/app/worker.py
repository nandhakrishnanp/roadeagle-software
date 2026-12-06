"""In-process background verification worker with a DB-backed queue."""

from __future__ import annotations

import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor, as_completed

from . import storage
from .config import get_settings
from .database import SessionLocal, utcnow
from .errors import ApiError
from .models import Box, Inspection
from .verifier import verify_crop

logger = logging.getLogger("roadeagle.worker")

_task: asyncio.Task | None = None
_stop = asyncio.Event()


def _final_status(boxes: list[Box]) -> str:
    if not boxes:
        return "completed"
    completed = sum(1 for box in boxes if box.verification_status == "completed")
    failed = sum(1 for box in boxes if box.verification_status == "failed")
    if failed == 0 and completed == len(boxes):
        return "completed"
    if completed == 0:
        return "failed"
    return "partial"


def _set_failed(box: Box, reason: str) -> None:
    box.verification_status = "failed"
    box.verdict = "unverified"
    box.verifier_p_yes = None
    box.verifier_type = None
    box.severity_score = None
    box.severity_label = None
    box.verifier_error = reason


def _apply_outcome(box: Box, outcome) -> None:
    box.verifier_model = outcome.verifier_model
    box.verifier_latency_ms = outcome.verifier_latency_ms
    if outcome.ok:
        box.verification_status = "completed"
        box.verifier_p_yes = outcome.verifier_p_yes
        box.verdict = outcome.verdict
        box.severity_score = outcome.severity_score
        box.severity_label = outcome.severity_label
        box.verifier_type = outcome.verifier_type
        box.verifier_error = None
    else:
        _set_failed(box, outcome.verifier_error or "verification_failed")


def process_inspection(inspection_id: int) -> None:
    """Verify one inspection synchronously. Safe to call from a thread."""
    settings = get_settings()

    with SessionLocal() as db:
        inspection = db.get(Inspection, inspection_id)
        if inspection is None:
            return
        if inspection.verification_status not in {"pending", "processing"}:
            return

        inspection.verification_status = "processing"
        inspection.verification_started_at = utcnow()
        inspection.verification_completed_at = None
        db.commit()

        boxes = list(inspection.boxes)
        pending_boxes = [box for box in boxes if box.verification_status == "pending"]

        if not pending_boxes:
            inspection.verification_status = _final_status(boxes)
            inspection.verification_completed_at = utcnow()
            db.commit()
            return

        try:
            image = storage.open_image(inspection.image_path)
        except ApiError:
            for box in pending_boxes:
                _set_failed(box, "image_unreadable")
            inspection.verification_status = _final_status(boxes)
            inspection.verification_completed_at = utcnow()
            db.commit()
            return
        except Exception:
            logger.exception("Could not open image for inspection %s", inspection_id)
            for box in pending_boxes:
                _set_failed(box, "image_unreadable")
            inspection.verification_status = _final_status(boxes)
            inspection.verification_completed_at = utcnow()
            db.commit()
            return

        crop_bytes: dict[int, bytes] = {}
        for box in pending_boxes:
            try:
                jpeg = storage.make_verification_crop(
                    image, [box.x1, box.y1, box.x2, box.y2]
                )
                box.crop_path = storage.save_verification_crop(box.id, jpeg)
                crop_bytes[box.id] = jpeg
            except Exception:
                logger.exception("Crop generation failed for box %s", box.id)
                _set_failed(box, "crop_error")
        db.commit()

        results = {}
        if crop_bytes:
            workers = max(1, min(settings.ollama_concurrency, len(crop_bytes)))
            with ThreadPoolExecutor(max_workers=workers) as pool:
                futures = {
                    pool.submit(verify_crop, data, settings): box_id
                    for box_id, data in crop_bytes.items()
                }
                for future in as_completed(futures):
                    box_id = futures[future]
                    try:
                        results[box_id] = future.result()
                    except Exception:
                        logger.exception("Verifier crashed for box %s", box_id)
                        results[box_id] = None

        by_id = {box.id: box for box in pending_boxes}
        for box_id, outcome in results.items():
            box = by_id.get(box_id)
            if box is None:
                continue
            if outcome is None:
                _set_failed(box, "internal_error")
            else:
                _apply_outcome(box, outcome)

        inspection.verification_status = _final_status(boxes)
        inspection.verification_completed_at = utcnow()
        db.commit()

        logger.info(
            "Inspection %s verified: %s", inspection_id, inspection.verification_status
        )


def reset_stale_processing() -> int:
    """Reset inspections interrupted mid-run so the worker can retry them."""
    with SessionLocal() as db:
        stale = (
            db.query(Inspection)
            .filter(Inspection.verification_status == "processing")
            .all()
        )
        for inspection in stale:
            inspection.verification_status = "pending"
            inspection.verification_started_at = None
            inspection.verification_completed_at = None
        if stale:
            db.commit()
        return len(stale)


async def _loop() -> None:
    logger.info("Verification worker started")
    while not _stop.is_set():
        try:
            with SessionLocal() as db:
                row = (
                    db.query(Inspection.id)
                    .filter(Inspection.verification_status == "pending")
                    .order_by(Inspection.created_at.asc(), Inspection.id.asc())
                    .first()
                )
            if row is None:
                await asyncio.sleep(0.5)
                continue
            await asyncio.to_thread(process_inspection, row[0])
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Worker loop error")
            await asyncio.sleep(1.0)
    logger.info("Verification worker stopped")


async def start_worker() -> None:
    global _task
    if _task is not None and not _task.done():
        return
    _stop.clear()
    reset_stale_processing()
    _task = asyncio.create_task(_loop(), name="roadeagle-verifier")


async def stop_worker() -> None:
    global _task
    _stop.set()
    if _task is not None:
        _task.cancel()
        try:
            await _task
        except (asyncio.CancelledError, Exception):
            pass
        _task = None
