from datetime import datetime, timedelta, timezone

from .conftest import DRONE_HEADERS, new_uuid, telemetry_payload


def _iso(delta_seconds: int = 0) -> str:
    return (datetime.now(timezone.utc) + timedelta(seconds=delta_seconds)).isoformat()


def test_post_and_replay_telemetry(client):
    sample_id = new_uuid()
    payload = telemetry_payload(sample_id=sample_id, recorded_at=_iso(-2))

    created = client.post("/api/v1/telemetry", headers=DRONE_HEADERS, json=payload)
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["telemetry_id"] > 0
    assert body["drone_id"] == "roadeagle-01"
    assert body["system"]["cpu_percent"] == 42.5
    assert body["system"]["cpu_per_core"] == [38.1, 45.0, 40.2, 47.8]
    assert body["system"]["throttle_flags"] == "0x0"
    assert body["received_at"].endswith("Z")

    replay = client.post("/api/v1/telemetry", headers=DRONE_HEADERS, json=payload)
    assert replay.status_code == 200
    assert replay.json()["telemetry_id"] == body["telemetry_id"]

    listing = client.get("/api/v1/telemetry", headers=DRONE_HEADERS).json()
    assert listing["total"] == 1


def test_telemetry_heading_360_normalized(client):
    response = client.post(
        "/api/v1/telemetry",
        headers=DRONE_HEADERS,
        json=telemetry_payload(heading_deg=360, recorded_at=_iso()),
    )
    assert response.status_code == 201
    assert response.json()["heading_deg"] == 0.0


def test_telemetry_range_validation(client):
    bad_battery = client.post(
        "/api/v1/telemetry",
        headers=DRONE_HEADERS,
        json=telemetry_payload(battery_pct=150),
    )
    assert bad_battery.status_code == 422

    lat_only = telemetry_payload(recorded_at=_iso())
    lat_only.pop("lon")
    response = client.post("/api/v1/telemetry", headers=DRONE_HEADERS, json=lat_only)
    assert response.status_code == 422

    bad_system = telemetry_payload(
        recorded_at=_iso(), system={"cpu_percent": 10, "mystery": 1}
    )
    response = client.post("/api/v1/telemetry", headers=DRONE_HEADERS, json=bad_system)
    assert response.status_code == 422

    too_old = client.post(
        "/api/v1/telemetry",
        headers=DRONE_HEADERS,
        json=telemetry_payload(recorded_at=_iso(-60 * 60 * 48)),
    )
    assert too_old.status_code == 422

    too_new = client.post(
        "/api/v1/telemetry",
        headers=DRONE_HEADERS,
        json=telemetry_payload(recorded_at=_iso(60 * 10)),
    )
    assert too_new.status_code == 422


def test_latest_telemetry(client):
    client.post(
        "/api/v1/telemetry",
        headers=DRONE_HEADERS,
        json=telemetry_payload(recorded_at=_iso(-4), battery_pct=90),
    )
    newest = client.post(
        "/api/v1/telemetry",
        headers=DRONE_HEADERS,
        json=telemetry_payload(recorded_at=_iso(-1), battery_pct=80),
    ).json()

    latest = client.get("/api/v1/telemetry/latest", headers=DRONE_HEADERS)
    assert latest.status_code == 200
    body = latest.json()
    assert body["telemetry_id"] == newest["telemetry_id"]
    assert body["battery_pct"] == 80
    assert body["active"] is True
    assert body["age_seconds"] >= 0
    assert body["idle_seconds"] >= 0
    assert body["system"]["memory_percent"] == 33.4

    by_drone = client.get(
        "/api/v1/telemetry/latest",
        headers=DRONE_HEADERS,
        params={"drone_id": "roadeagle-01"},
    )
    assert by_drone.status_code == 200

    missing = client.get(
        "/api/v1/telemetry/latest",
        headers=DRONE_HEADERS,
        params={"drone_id": "other-drone"},
    )
    assert missing.status_code == 404


def test_telemetry_history_order_and_filters(client):
    for offset, battery in [(-5, 70.0), (-3, 75.0), (-1, 80.0)]:
        client.post(
            "/api/v1/telemetry",
            headers=DRONE_HEADERS,
            json=telemetry_payload(recorded_at=_iso(offset), battery_pct=battery),
        )

    ascending = client.get(
        "/api/v1/telemetry",
        headers=DRONE_HEADERS,
        params={"order": "asc", "limit": 2},
    ).json()
    assert ascending["total"] == 3
    assert [item["battery_pct"] for item in ascending["items"]] == [70.0, 75.0]

    descending = client.get(
        "/api/v1/telemetry", headers=DRONE_HEADERS, params={"order": "desc"}
    ).json()
    assert descending["items"][0]["battery_pct"] == 80.0

    other_drone = client.post(
        "/api/v1/telemetry",
        headers=DRONE_HEADERS,
        json=telemetry_payload(drone_id="roadeagle-02", recorded_at=_iso()),
    )
    assert other_drone.status_code == 201

    filtered = client.get(
        "/api/v1/telemetry",
        headers=DRONE_HEADERS,
        params={"drone_id": "roadeagle-02"},
    ).json()
    assert filtered["total"] == 1
    assert filtered["items"][0]["drone_id"] == "roadeagle-02"


def test_telemetry_is_not_stored_in_db():
    from app.database import Base

    assert "telemetry" not in Base.metadata.tables


def test_offline_drone_has_no_stats(client):
    from app.live_telemetry import live_telemetry

    created = client.post(
        "/api/v1/telemetry", headers=DRONE_HEADERS,
        json=telemetry_payload(recorded_at=_iso()),
    )
    assert created.status_code == 201

    # Simulate the drone going silent past the idle timeout.
    sample = live_telemetry.latest("roadeagle-01", 300)
    assert sample is not None
    sample.received_at -= timedelta(hours=1)

    latest = client.get("/api/v1/telemetry/latest", headers=DRONE_HEADERS)
    assert latest.status_code == 404  # offline: no stats

    history = client.get("/api/v1/telemetry", headers=DRONE_HEADERS).json()
    assert history["total"] == 0
    assert history["items"] == []
