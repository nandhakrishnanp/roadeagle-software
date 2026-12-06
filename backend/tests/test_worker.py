import threading

from app import worker
from app.config import get_settings
from app.database import SessionLocal
from app.models import Inspection
from app.verifier import VerifyOutcome

from .conftest import DRONE_HEADERS, pothole_box, upload


def _queued_inspection(client, monkeypatch, box_count=2):
    monkeypatch.setattr(get_settings(), "verifier_enabled", True)
    boxes = [
        pothole_box(x1=10 + i * 50, y1=10, x2=60 + i * 50, y2=90)
        for i in range(box_count)
    ]
    response = upload(client, boxes=boxes, verify=True)
    assert response.status_code == 202, response.text
    return response.json()["inspection_id"]


def test_worker_verifies_boxes_and_stores_results(client, monkeypatch):
    inspection_id = _queued_inspection(client, monkeypatch)

    def fake_verify(jpeg, settings=None):
        assert jpeg.startswith(b"\xff\xd8")  # JPEG magic
        return VerifyOutcome(
            verifier_p_yes=0.93,
            verdict="confirmed",
            severity_score=2,
            severity_label="medium",
            verifier_type="pothole",
            verifier_model="test-vision",
            verifier_latency_ms=123,
        )

    monkeypatch.setattr(worker, "verify_crop", fake_verify)
    worker.process_inspection(inspection_id)

    status = client.get(
        f"/api/v1/inspections/{inspection_id}/status", headers=DRONE_HEADERS
    ).json()
    assert status["verification_status"] == "completed"
    assert status["verified"] == 2
    assert status["failed"] == 0

    detail = client.get(
        f"/api/v1/inspections/{inspection_id}", headers=DRONE_HEADERS
    ).json()
    for box in detail["boxes"]:
        assert box["verification_status"] == "completed"
        assert box["verdict"] == "confirmed"
        assert box["verifier_p_yes"] == 0.93
        assert box["severity_label"] == "medium"
        assert box["verifier_type"] == "pothole"
        assert box["verifier_model"] == "test-vision"
        assert box["verifier_latency_ms"] == 123
        assert box["crop_path"]
        crop = client.get(box["crop_url"], headers=DRONE_HEADERS)
        assert crop.status_code == 200


def test_worker_calls_ollama_once_per_box(client, monkeypatch):
    import base64

    inspection_id = _queued_inspection(client, monkeypatch)
    calls = []
    lock = threading.Lock()

    class FakeResponse:
        status_code = 200
        is_success = True

        def json(self):
            return {
                "model": "d1",
                "answers": {
                    "has_defect": {"type": "noul", "noul": 0.8},
                    "defect_type": {
                        "type": "choice",
                        "choice": "pothole",
                        "probabilities": {"pothole": 0.8, "none": 0.2},
                        "confidence": 0.8,
                    },
                    "severity": {
                        "type": "choice",
                        "choice": "low",
                        "probabilities": {"none": 0.2, "low": 0.8},
                        "confidence": 0.8,
                    },
                },
                "usage": {"input_tokens": 591, "output_tokens": 0},
            }

    def fake_post(url, **kwargs):
        with lock:
            calls.append(kwargs.get("json"))
        return FakeResponse()

    monkeypatch.setattr("app.verifier.httpx.post", fake_post)
    worker.process_inspection(inspection_id)

    assert len(calls) == 2
    for payload in calls:
        assert payload["model"] == "test-vision"
        assert payload["state"]
        assert set(payload["questions"]) == {"has_defect", "defect_type", "severity"}
        images = payload["images"]
        assert len(images) == 1
        assert base64.b64decode(images[0]).startswith(b"\xff\xd8")

    status = client.get(
        f"/api/v1/inspections/{inspection_id}/status", headers=DRONE_HEADERS
    ).json()
    assert status["verification_status"] == "completed"
    assert status["verified"] == 2


def test_worker_marks_failures_and_sets_partial(client, monkeypatch):
    inspection_id = _queued_inspection(client, monkeypatch)
    lock = threading.Lock()
    calls = {"n": 0}

    def fake_verify(jpeg, settings=None):
        with lock:
            calls["n"] += 1
            call = calls["n"]
        if call == 1:
            return VerifyOutcome(
                verifier_p_yes=0.9,
                verdict="confirmed",
                severity_score=1,
                severity_label="low",
                verifier_model="test-vision",
                verifier_latency_ms=50,
            )
        return VerifyOutcome(
            verifier_error="timeout",
            verifier_model="test-vision",
            verifier_latency_ms=60000,
        )

    monkeypatch.setattr(worker, "verify_crop", fake_verify)
    worker.process_inspection(inspection_id)

    status = client.get(
        f"/api/v1/inspections/{inspection_id}/status", headers=DRONE_HEADERS
    ).json()
    assert status["verification_status"] == "partial"
    assert status["verified"] == 1
    assert status["failed"] == 1
    assert status["completed_at"]

    detail = client.get(
        f"/api/v1/inspections/{inspection_id}", headers=DRONE_HEADERS
    ).json()
    failed = [box for box in detail["boxes"] if box["verification_status"] == "failed"]
    assert len(failed) == 1
    assert failed[0]["verdict"] == "unverified"
    assert failed[0]["verifier_error"] == "timeout"


def test_worker_skips_already_completed_boxes(client, monkeypatch):
    inspection_id = _queued_inspection(client, monkeypatch, box_count=1)

    # Simulate a previous successful run for the only box.
    with SessionLocal() as db:
        inspection = db.get(Inspection, inspection_id)
        box = inspection.boxes[0]
        box.verification_status = "completed"
        box.verdict = "confirmed"
        db.commit()

    def must_not_run(jpeg, settings=None):  # pragma: no cover - should not execute
        raise AssertionError("verifier should not run for completed boxes")

    monkeypatch.setattr(worker, "verify_crop", must_not_run)
    worker.process_inspection(inspection_id)

    with SessionLocal() as db:
        inspection = db.get(Inspection, inspection_id)
        assert inspection.verification_status == "completed"


def test_reset_stale_processing(client, monkeypatch):
    inspection_id = _queued_inspection(client, monkeypatch, box_count=1)
    with SessionLocal() as db:
        inspection = db.get(Inspection, inspection_id)
        inspection.verification_status = "processing"
        db.commit()

    count = worker.reset_stale_processing()
    assert count == 1

    with SessionLocal() as db:
        inspection = db.get(Inspection, inspection_id)
        assert inspection.verification_status == "pending"
