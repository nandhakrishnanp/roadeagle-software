"""Add a handful of Coimbatore demo defects via the drone endpoint.

This replaces the old bulk seed (181 frozen-run inspections, no GPS).
It uploads only the five images in ``demo_defects/`` through
``POST /api/v1/inspections`` (drone key) with a Coimbatore location, so the
detections appear on the frontend map.

Run from ``software/backend`` with the server running::

    uvicorn app.main:app --host 127.0.0.1 --port 8000   # in another terminal
    python seed.py                                     # upload + demo review
    python seed.py --verify                            # upload, queue Ollama verification
    python seed.py --base-url http://127.0.0.1:8000

Idempotent: ``client_ref`` is a deterministic UUIDv5 per demo slug, so
re-running replays the existing inspections instead of duplicating them.

By default (no Ollama needed) each upload sends ``verify=false`` and the box
is then marked ``confirmed`` with its severity via the manual-review
endpoint (``PATCH /api/v1/boxes/{id}``, dashboard key). The verdict/severity
and box coordinates are carried over from the frozen verification run for
these crops. With ``--verify`` that step is skipped and the boxes are queued
for the Ollama verifier instead.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

import httpx

BACKEND_DIR = Path(__file__).resolve().parent
DEMO_DIR = BACKEND_DIR / "demo_defects"
SEED_NAMESPACE = uuid.UUID("c01d3a5e-7b2f-4e6a-9c31-5f0a1b2d3e40")

# One box per image; coordinates/confidence/severity carried from the frozen
# verification run. Locations are Coimbatore (city) spots.
DEMO_DEFECTS = [
    {
        "slug": "gandhipuram-d20-alligator",
        "place": "Gandhipuram, Coimbatore",
        "image": "d20-alligator-gandhipuram.jpg",
        "lat": 11.016845,
        "lon": 76.955826,
        "altitude_m": 28.0,
        "heading_deg": 175.0,
        "box": {"class_id": 2, "class_name": "D20 alligator",
                "box_xyxy": [0.09, 1.65, 200.28, 393.53], "confidence": 0.7684},
        "severity_score": 1,
        "severity_label": "low",
    },
    {
        "slug": "peelamedu-d00-longitudinal",
        "place": "Peelamedu, Avinashi Road, Coimbatore",
        "image": "d00-longitudinal-peelamedu.jpg",
        "lat": 11.025,
        "lon": 77.002,
        "altitude_m": 30.0,
        "heading_deg": 90.0,
        "box": {"class_id": 0, "class_name": "D00 longitudinal",
                "box_xyxy": [205.11, 329.61, 248.6, 467.14], "confidence": 0.6098},
        "severity_score": 1,
        "severity_label": "low",
    },
    {
        "slug": "singanallur-d10-transverse",
        "place": "Singanallur, Trichy Road, Coimbatore",
        "image": "d10-transverse-singanallur.jpg",
        "lat": 11.0015,
        "lon": 77.016,
        "altitude_m": 25.0,
        "heading_deg": 85.0,
        "box": {"class_id": 1, "class_name": "D10 transverse",
                "box_xyxy": [5.69, 220.03, 512.0, 300.27], "confidence": 0.6596},
        "severity_score": 1,
        "severity_label": "low",
    },
    {
        "slug": "saravanampatti-d20-alligator",
        "place": "Saravanampatti, Sathy Road, Coimbatore",
        "image": "d20-alligator-saravanampatti.jpg",
        "lat": 11.0772,
        "lon": 77.0153,
        "altitude_m": 32.0,
        "heading_deg": 10.0,
        "box": {"class_id": 2, "class_name": "D20 alligator",
                "box_xyxy": [0.0, 162.18, 467.32, 511.06], "confidence": 0.8318},
        "severity_score": 2,
        "severity_label": "medium",
    },
    {
        "slug": "ukkadam-d40-pothole",
        "place": "Ukkadam, Oppanakara Street, Coimbatore",
        "image": "d40-pothole-ukkadam.jpg",
        "lat": 10.9948,
        "lon": 76.9595,
        "altitude_m": 26.0,
        "heading_deg": 270.0,
        "box": {"class_id": 3, "class_name": "D40 pothole",
                "box_xyxy": [312.2, 493.33, 414.83, 546.61], "confidence": 0.7326},
        "severity_score": 1,
        "severity_label": "low",
    },
]


def _api_keys() -> tuple[str, str]:
    if os.environ.get("DRONE_API_KEY") and os.environ.get("DASHBOARD_API_KEY"):
        return os.environ["DRONE_API_KEY"], os.environ["DASHBOARD_API_KEY"]
    # Fall back to the backend .env (same keys the server is running with).
    from app.config import get_settings

    settings = get_settings()
    return settings.drone_api_key, settings.dashboard_api_key


def _request(client: httpx.Client, method: str, url: str, **kwargs) -> httpx.Response:
    try:
        return client.request(method, url, **kwargs)
    except httpx.ConnectError as exc:
        raise SystemExit(
            f"Cannot reach backend at {url} — is it running? "
            "Start it with: uvicorn app.main:app --host 127.0.0.1 --port 8000"
        ) from exc


def upload_demo(client: httpx.Client, base: str, drone_key: str,
                dashboard_key: str, demo: dict, verify: bool) -> dict:
    image_path = DEMO_DIR / demo["image"]
    if not image_path.is_file():
        raise SystemExit(f"Demo image not found: {image_path}")

    captured_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    payload = {
        "client_ref": str(uuid.uuid5(SEED_NAMESPACE, demo["slug"])),
        "captured_at": captured_at,
        "image_kind": "defect",
        "verify": verify,
        "location": {
            "lat": demo["lat"],
            "lon": demo["lon"],
            "altitude_m": demo["altitude_m"],
            "heading_deg": demo["heading_deg"],
        },
        "notes": f"Coimbatore demo defect — {demo['place']}",
        "boxes": [demo["box"]],
    }

    resp = _request(
        client, "POST", f"{base}/api/v1/inspections",
        headers={"X-API-Key": drone_key},
        files={"image": (image_path.name, image_path.read_bytes(), "image/jpeg")},
        data={"payload": json.dumps(payload)},
    )
    if resp.status_code not in (200, 201, 202):
        raise SystemExit(f"Upload failed for {demo['slug']}: {resp.status_code} {resp.text}")
    created = resp.json()
    inspection_id = created["inspection_id"]
    replay = resp.status_code == 200

    if not verify:
        # Manual-review step: carry over the frozen run's verdict/severity.
        detail = _request(
            client, "GET", f"{base}/api/v1/inspections/{inspection_id}",
            headers={"X-API-Key": dashboard_key},
        )
        detail.raise_for_status()
        box_id = detail.json()["boxes"][0]["box_id"]
        reviewed = _request(
            client, "PATCH", f"{base}/api/v1/boxes/{box_id}",
            headers={"X-API-Key": dashboard_key},
            json={
                "verdict": "confirmed",
                "severity_score": demo["severity_score"],
                "severity_label": demo["severity_label"],
            },
        )
        if reviewed.status_code != 200:
            raise SystemExit(
                f"Review failed for {demo['slug']} box {box_id}: "
                f"{reviewed.status_code} {reviewed.text}"
            )

    return {
        "slug": demo["slug"],
        "place": demo["place"],
        "lat": demo["lat"],
        "lon": demo["lon"],
        "inspection_id": inspection_id,
        "status": created["verification_status"],
        "replay": replay,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--base-url", default=os.environ.get("BACKEND_URL", "http://127.0.0.1:8000"),
        help="Backend base URL (default http://127.0.0.1:8000)",
    )
    parser.add_argument(
        "--verify", action="store_true",
        help="Queue boxes for Ollama verification instead of the demo manual review",
    )
    args = parser.parse_args()

    drone_key, dashboard_key = _api_keys()
    base = args.base_url.rstrip("/")

    results = []
    with httpx.Client(timeout=30.0) as client:
        for demo in DEMO_DEFECTS:
            result = upload_demo(client, base, drone_key, dashboard_key, demo, args.verify)
            results.append(result)
            tag = "exists" if result["replay"] else "created"
            print(
                f"{tag}: #{result['inspection_id']} {result['slug']} — "
                f"{result['place']} ({result['lat']:.4f}, {result['lon']:.4f}) "
                f"[{result['status']}]"
            )

    print(
        f"\nDone: {len(results)} Coimbatore demo defects via drone endpoint at {base}"
        + (" (queued for verification)" if args.verify else " (confirmed via manual review)")
    )


if __name__ == "__main__":
    main()
