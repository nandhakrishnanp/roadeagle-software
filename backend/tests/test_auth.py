from .conftest import DASHBOARD_HEADERS, DRONE_HEADERS, telemetry_payload, upload


def test_health_is_public(client):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_missing_and_bad_api_keys(client):
    missing = client.get("/api/v1/inspections")
    assert missing.status_code == 401
    assert missing.json()["detail"]["code"] == "invalid_api_key"

    bad = client.get("/api/v1/inspections", headers={"X-API-Key": "nope"})
    assert bad.status_code == 401
    assert bad.json()["detail"]["code"] == "invalid_api_key"


def test_dashboard_key_can_read(client):
    assert client.get("/api/v1/inspections", headers=DASHBOARD_HEADERS).status_code == 200
    assert client.get("/api/v1/stats/summary", headers=DASHBOARD_HEADERS).status_code == 200


def test_dashboard_key_is_read_only_for_writes(client):
    response = upload(client, headers=DASHBOARD_HEADERS)
    assert response.status_code == 403
    assert response.json()["detail"]["code"] == "read_only_key"

    telemetry = client.post(
        "/api/v1/telemetry", headers=DASHBOARD_HEADERS, json=telemetry_payload()
    )
    assert telemetry.status_code == 403
    assert telemetry.json()["detail"]["code"] == "read_only_key"


def test_drone_key_can_write(client):
    response = upload(client, headers=DRONE_HEADERS)
    assert response.status_code == 201
