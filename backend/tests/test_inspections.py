import json

import pytest

from app.config import get_settings

from .conftest import (
    DASHBOARD_HEADERS,
    DRONE_HEADERS,
    make_image_bytes,
    new_uuid,
    pothole_box,
    upload,
)


def test_upload_without_verification(client):
    response = upload(client, verify=False)
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["verification_status"] == "completed"
    assert body["box_count"] == 1
    assert body["image_url"] == f"/api/v1/inspections/{body['inspection_id']}/image"
    assert body["status_url"] == f"/api/v1/inspections/{body['inspection_id']}/status"

    detail = client.get(
        f"/api/v1/inspections/{body['inspection_id']}", headers=DRONE_HEADERS
    ).json()
    assert detail["image_width"] == 640
    assert detail["image_height"] == 480
    assert detail["boxes"][0]["verdict"] == "unverified"
    assert detail["boxes"][0]["verification_status"] == "completed"
    assert detail["boxes"][0]["box_xyxy"] == [100.0, 100.0, 200.0, 220.0]


def test_idempotent_client_ref(client):
    client_ref = new_uuid()
    first = upload(client, client_ref=client_ref)
    second = upload(client, client_ref=client_ref)
    assert first.status_code == 201
    assert second.status_code == 200
    assert first.json()["inspection_id"] == second.json()["inspection_id"]

    listing = client.get("/api/v1/inspections", headers=DRONE_HEADERS).json()
    assert listing["total"] == 1


def test_queued_upload_returns_202(client, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "verifier_enabled", True)

    response = upload(client, verify=True)
    assert response.status_code == 202, response.text
    body = response.json()
    assert body["verification_status"] == "pending"

    status = client.get(
        f"/api/v1/inspections/{body['inspection_id']}/status", headers=DRONE_HEADERS
    ).json()
    assert status["verification_status"] == "pending"
    assert status["total_boxes"] == 1
    assert status["verified"] == 0
    assert status["failed"] == 0


@pytest.mark.parametrize(
    "payload_overrides",
    [
        {"boxes": [pothole_box(x2=900)]},  # outside image bounds
        {
            "boxes": [
                {
                    "class_id": 3,
                    "class_name": "D00 longitudinal",
                    "box_xyxy": [1, 1, 10, 10],
                    "confidence": 0.5,
                }
            ]
        },  # class mismatch
        {
            "boxes": [
                {
                    "class_id": 3,
                    "class_name": "D40 pothole",
                    "box_xyxy": [100, 100, 200, 220],
                    "confidence": 2.0,
                }
            ]
        },  # confidence out of range
        {
            "boxes": [
                {
                    **pothole_box(),
                    "verdict": "confirmed",
                }
            ]
        },  # client-sent verifier field
        {"extra_payload": {"unexpected": True}},  # unknown top-level field
    ],
)
def test_upload_validation_errors(client, payload_overrides):
    response = upload(client, **payload_overrides)
    assert response.status_code == 422, response.text
    body = response.json()
    assert body["detail"]["code"] == "validation_error"
    assert body["detail"]["errors"]


def test_upload_rejects_inverted_box(client):
    response = upload(
        client,
        boxes=[
            {
                "class_id": 0,
                "class_name": "D00 longitudinal",
                "box_xyxy": [100, 200, 100, 100],
                "confidence": 0.5,
            }
        ],
    )
    assert response.status_code == 422
    fields = {item["field"] for item in response.json()["detail"]["errors"]}
    assert "boxes[0].box_xyxy" in fields


def test_upload_rejects_non_image(client):
    response = client.post(
        "/api/v1/inspections",
        headers=DRONE_HEADERS,
        files={"image": ("notes.txt", b"not an image", "text/plain")},
        data={"payload": json.dumps({"image_kind": "defect", "boxes": []})},
    )
    assert response.status_code == 400
    assert response.json()["detail"]["code"] == "bad_request"


def test_upload_rejects_unsupported_image_format(client):
    gif = make_image_bytes(fmt="GIF")
    response = upload(client, image_bytes=gif)
    assert response.status_code == 415
    assert response.json()["detail"]["code"] == "unsupported_media_type"


def test_zero_box_inspection_is_completed(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "verifier_enabled", True)
    response = upload(client, boxes=[], verify=True)
    assert response.status_code == 201
    assert response.json()["verification_status"] == "completed"
    assert response.json()["box_count"] == 0


def test_upload_rejects_oversized_image(client, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "max_upload_mb", 1)
    response = upload(client, image_bytes=b"x" * (1024 * 1024 + 10))
    assert response.status_code == 413
    assert response.json()["detail"]["code"] == "image_too_large"


def test_read_endpoints_and_filters(client):
    first = upload(client, image_kind="defect")
    second = upload(client, image_kind="intact")
    first_id = first.json()["inspection_id"]

    listing = client.get("/api/v1/inspections", headers=DRONE_HEADERS).json()
    assert listing["total"] == 2
    assert listing["items"][0]["inspection_id"] == second.json()["inspection_id"]

    defects = client.get(
        "/api/v1/inspections", headers=DRONE_HEADERS, params={"image_kind": "defect"}
    ).json()
    assert defects["total"] == 1
    assert defects["items"][0]["inspection_id"] == first_id

    paged = client.get(
        "/api/v1/inspections",
        headers=DRONE_HEADERS,
        params={"limit": 1, "offset": 1},
    ).json()
    assert paged["total"] == 2
    assert len(paged["items"]) == 1

    by_class = client.get(
        "/api/v1/inspections", headers=DRONE_HEADERS, params={"class_id": 3}
    ).json()
    assert by_class["total"] == 2

    by_location = client.get(
        "/api/v1/inspections", headers=DRONE_HEADERS, params={"has_location": "false"}
    ).json()
    assert by_location["total"] == 2

    image = client.get(f"/api/v1/inspections/{first_id}/image", headers=DRONE_HEADERS)
    assert image.status_code == 200
    assert image.headers["content-type"] == "image/jpeg"

    box_id = client.get(
        f"/api/v1/inspections/{first_id}", headers=DRONE_HEADERS
    ).json()["boxes"][0]["box_id"]
    crop = client.get(f"/api/v1/boxes/{box_id}/crop", headers=DRONE_HEADERS)
    assert crop.status_code == 200
    assert crop.headers["content-type"] == "image/jpeg"


def test_review_box_and_stats(client):
    inspection = upload(client, verify=False).json()
    detail = client.get(
        f"/api/v1/inspections/{inspection['inspection_id']}", headers=DRONE_HEADERS
    ).json()
    box_id = detail["boxes"][0]["box_id"]

    # Dashboard key may PATCH boxes.
    response = client.patch(
        f"/api/v1/boxes/{box_id}",
        headers=DASHBOARD_HEADERS,
        json={"verdict": "confirmed", "severity_score": 2, "severity_label": "medium"},
    )
    assert response.status_code == 200, response.text
    updated = response.json()
    assert updated["verdict"] == "confirmed"
    assert updated["severity_label"] == "medium"

    detail = client.get(
        f"/api/v1/inspections/{inspection['inspection_id']}", headers=DRONE_HEADERS
    ).json()
    assert detail["boxes"][0]["verdict"] == "confirmed"

    stats = client.get("/api/v1/stats/summary", headers=DRONE_HEADERS).json()
    assert stats["inspections"] == 1
    assert stats["boxes"] == 1
    assert stats["by_verdict"]["confirmed"] == 1
    assert stats["by_severity"]["medium"] == 1
    assert stats["by_image_kind"]["defect"] == 1


def test_review_validation(client):
    inspection = upload(client).json()
    box_id = client.get(
        f"/api/v1/inspections/{inspection['inspection_id']}", headers=DRONE_HEADERS
    ).json()["boxes"][0]["box_id"]

    empty = client.patch(f"/api/v1/boxes/{box_id}", headers=DRONE_HEADERS, json={})
    assert empty.status_code == 422

    partial = client.patch(
        f"/api/v1/boxes/{box_id}", headers=DRONE_HEADERS, json={"severity_score": 1}
    )
    assert partial.status_code == 422

    mismatch = client.patch(
        f"/api/v1/boxes/{box_id}",
        headers=DRONE_HEADERS,
        json={"severity_score": 1, "severity_label": "high"},
    )
    assert mismatch.status_code == 422

    missing = client.patch("/api/v1/boxes/9999", headers=DRONE_HEADERS, json={"verdict": "confirmed"})
    assert missing.status_code == 404


def test_unknown_inspection_and_box_return_404(client):
    assert (
        client.get("/api/v1/inspections/9999", headers=DRONE_HEADERS).status_code == 404
    )
    assert (
        client.get("/api/v1/inspections/9999/status", headers=DRONE_HEADERS).status_code
        == 404
    )
    assert client.get("/api/v1/boxes/9999/crop", headers=DRONE_HEADERS).status_code == 404
