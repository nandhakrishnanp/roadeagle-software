# RoadEagle Backend API Specification

**Version:** 1.1 (draft)
**Status:** Implemented in `backend/app/` (see `backend/README.md`)
**Owner:** RoadEagle final-year project
**Last updated:** 2026-12-04

---

## 1. Purpose and scope

The backend receives road-defect detections from the drone, verifies each bounding box
against a vision model served by an Ollama HTTP endpoint, and serves the verified
results to the web frontend.

The drone is the **only inspection uploader**. The frontend is **read-only** for
inspections. Verification runs asynchronously after upload so the drone never waits for
the model.

The API provides:

- ingestion of one road image plus its bounding boxes and flight metadata (drone only);
- asynchronous per-box verification through a configured Ollama endpoint;
- verification status polling for the drone and the frontend;
- high-frequency drone telemetry ingestion (position, altitude, heading, battery and
  Raspberry Pi system vitals) and retrieval of the latest sample or a time-range track;
- retrieval of inspections, boxes, source images and box crops;
- manual review overrides for a box (verdict / severity);
- aggregate statistics for dashboards;
- two shared API keys: one for the drone (read/write) and one for the dashboard
  (read-only plus manual box review).

Out of scope for v1: user accounts, running YOLO on the server, annotation editing, map
tile serving, real-time streaming, multi-tenant access control, batch uploads.

---

## 2. Technology and deployment

| Item | Choice |
|---|---|
| Language | Python 3.11+ |
| Framework | FastAPI |
| ORM / DB | SQLAlchemy 2.x + SQLite |
| Validation | Pydantic v2 |
| Image handling | Pillow |
| HTTP client (Ollama) | `httpx` |
| Background verification | in-process async worker + DB-backed queue |
| Server | Uvicorn |
| Auth | two shared API keys (drone / dashboard) |
| Docs | OpenAPI / Swagger UI (auto-generated) |

**Base URL (local development):** `http://127.0.0.1:8000`

| Path prefix | Meaning |
|---|---|
| `/api/v1` | versioned API endpoints |
| `/api/v1/docs` | Swagger UI (interactive) |
| `/api/v1/openapi.json` | OpenAPI schema |
| `/health` | unauthenticated liveness check |

**Persistent data:**

| Data | Location |
|---|---|
| SQLite database | `software/backend/data/roadeagle.db` |
| Uploaded images | `software/backend/data/uploads/<uuid>.<ext>` |
| Verification crops | `software/backend/data/crops/<box_id>.jpg` |

All locations are configurable through environment variables (see `.env.example`).

**Ollama** is an **internal** HTTP dependency reached over the private network
(`OLLAMA_BASE_URL`). It is never exposed to the drone or the browser, and the frontend
never calls it directly. The backend is the only caller.

---

## 3. Authentication

All `/api/v1/*` endpoints require an API key in the `X-API-Key` header. `/health` is
public. Two separate keys enforce the drone/frontend split:

| Key | Env var | Client | Permissions |
|---|---|---|---|
| Drone key | `DRONE_API_KEY` | drone / Pi | read + write on every endpoint |
| Dashboard key | `DASHBOARD_API_KEY` | web frontend | `GET` everywhere, plus `PATCH /api/v1/boxes/{id}` |

```http
X-API-Key: <drone-key-or-dashboard-key>
```

Rules:

- The backend compares the supplied key against both keys in constant time.
- A dashboard key calling any write method **other than** `PATCH /api/v1/boxes/{id}`
  returns `403 Forbidden` with code `read_only_key`.
- A missing or incorrect key returns `401 Unauthorized` with code `invalid_api_key`.
- `POST /api/v1/inspections` and `POST /api/v1/telemetry` are therefore drone-only.
- Keys must never be committed; `.env` is gitignored and `.env.example` contains
  placeholders only.
- Swagger UI exposes an **Authorize** button for the `X-API-Key` scheme.

There are no user accounts, tokens, or sessions in v1.

---

## 4. Conventions

### 4.1 Content types

- Upload endpoint: `multipart/form-data`
- All other request/response bodies: `application/json`
- Images: `image/jpeg` or `image/png`

### 4.2 Identifiers

- `inspection_id`: integer, assigned by the database.
- `box_id`: integer, assigned by the database.
- `client_ref`: optional client-generated UUID sent with an upload. It provides
  idempotency: re-sending the same `client_ref` returns the existing inspection
  instead of creating a duplicate.

### 4.3 Timestamps

All timestamps are ISO 8601 UTC strings, e.g. `2026-12-04T10:00:00Z`.
Responses always include `created_at` (server time).

### 4.4 Coordinates

- `box_xyxy` is `[x1, y1, x2, y2]` in **source-image pixels**.
- Origin is the top-left corner; `x` grows right, `y` grows down.
- Constraints: `0 <= x1 < x2 <= image_width`, `0 <= y1 < y2 <= image_height`.
- Coordinates are **not** normalized and **not** `xywh`.

### 4.5 Defect classes

| `class_id` | `class_name` |
|---|---|
| `0` | `D00 longitudinal` |
| `1` | `D10 transverse` |
| `2` | `D20 alligator` |
| `3` | `D40 pothole` |

The server stores `class_name` exactly as sent, but validates that it matches the
canonical name for `class_id` (case-sensitive).

### 4.6 Severity

| `severity_score` | `severity_label` |
|---|---|
| `0` | `none` |
| `1` | `low` |
| `2` | `medium` |
| `3` | `high` |

Either both fields are present or both are `null`.

### 4.7 Verdict

| Value | Meaning |
|---|---|
| `confirmed` | verifier accepted the box (`P(yes) >= threshold`) |
| `rejected` | verifier rejected the box |
| `unverified` | no verifier result available |

`unverified` covers an Ollama failure/timeout or a deployment with
`VERIFIER_ENABLED=false`. A box is never left in `pending` after the inspection
finishes.

### 4.8 Verification status

**Inspection-level** `verification_status`:

| Value | Meaning |
|---|---|
| `pending` | saved and queued; no crop verified yet |
| `processing` | worker is calling Ollama |
| `completed` | every box has a verifier result |
| `partial` | at least one box failed verification, others succeeded |
| `failed` | no box could be verified |

**Box-level** `verification_status`:

| Value | Meaning |
|---|---|
| `pending` | waiting for the worker |
| `completed` | Ollama returned a parsed result |
| `failed` | Ollama errored, timed out, or returned invalid JSON |

The box-level status is separate from `verdict`: a completed box has
`confirmed`/`rejected`, a failed box has `unverified`.

### 4.9 Verifier type

The Ollama model may report its own defect type. This is stored as `verifier_type`
and **never overwrites** the detector's `class_id`/`class_name`, because the measured
detector-class vs verifier-type agreement is only about 0.34.

Allowed `verifier_type` values (nullable when the model is unsure):

`longitudinal`, `transverse`, `alligator`, `pothole`, `none`.

Mapping from detector classes for reference only:

| Detector class | Verifier type |
|---|---|
| `D00 longitudinal` | `longitudinal` |
| `D10 transverse` | `transverse` |
| `D20 alligator` | `alligator` |
| `D40 pothole` | `pothole` |

The frontend should display the detector class as the primary label and may show the
verifier type as secondary context.

### 4.10 Pagination

List endpoints accept:

| Parameter | Type | Default | Constraints |
|---|---|---|---|
| `limit` | integer | `50` | `1..200` |
| `offset` | integer | `0` | `>= 0` |

Response envelope:

```json
{
  "items": [],
  "total": 0,
  "limit": 50,
  "offset": 0
}
```

### 4.11 Error format

Every error response uses the same shape:

```json
{
  "detail": {
    "code": "validation_error",
    "message": "Human-readable summary",
    "errors": [
      {"field": "boxes[0].box_xyxy", "message": "x2 must be greater than x1"}
    ]
  }
}
```

`errors` is optional and only present for validation failures.

| HTTP status | `code` | When |
|---|---|---|
| `400` | `bad_request` | Malformed request, unreadable image, invalid payload JSON |
| `401` | `invalid_api_key` | Missing/incorrect API key |
| `403` | `read_only_key` | Dashboard key used on a write endpoint |
| `404` | `not_found` | Inspection or box does not exist |
| `409` | `already_processing` | re-verify requested while the inspection is queued/running |
| `409` | `duplicate_client_ref` | *(reserved; v1 returns the existing inspection instead)* |
| `413` | `image_too_large` | Upload exceeds `MAX_UPLOAD_MB` |
| `415` | `unsupported_media_type` | Image is not JPEG/PNG |
| `422` | `validation_error` | Schema or field validation failed |
| `500` | `internal_error` | Unexpected server failure |
| `503` | `verifier_unavailable` | *(only for an explicit re-verify call while Ollama is down; uploads still return 202)* |

---

## 5. Data model

### 5.1 `inspections`

| Field | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `client_ref` | string(36), unique, nullable | client UUID for idempotency |
| `image_path` | string | relative path under upload dir |
| `image_width` | integer | decoded from the uploaded image |
| `image_height` | integer | decoded from the uploaded image |
| `image_kind` | string | `defect` or `intact` |
| `captured_at` | datetime, nullable | ISO 8601 UTC |
| `lat` | float, nullable | WGS84 latitude, `-90..90` |
| `lon` | float, nullable | WGS84 longitude, `-180..180` |
| `altitude_m` | float, nullable | metres above ground, `>= 0` |
| `heading_deg` | float, nullable | `0..360`, 0 = north |
| `notes` | string, nullable | free text, max 2000 chars |
| `verification_status` | string | `pending` / `processing` / `completed` / `partial` / `failed` |
| `verification_started_at` | datetime, nullable | when the worker picked it up |
| `verification_completed_at` | datetime, nullable | when the worker finished |
| `created_at` | datetime | server time |

Index: `(verification_status, created_at)` so the worker can find queued work on
startup.

### 5.2 `boxes`

| Field | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `inspection_id` | integer FK → `inspections.id` | `ON DELETE CASCADE` |
| `class_id` | integer | `0..3` |
| `class_name` | string | canonical name for `class_id` |
| `x1`, `y1`, `x2`, `y2` | float | source-image pixels |
| `confidence` | float | detector confidence, `0..1` |
| `verification_status` | string | `pending` / `completed` / `failed` |
| `verifier_p_yes` | float, nullable | probability/confidence returned by Ollama, `0..1` |
| `verifier_type` | string, nullable | model-reported type; never overwrites the detector class |
| `verdict` | string | `confirmed` / `rejected` / `unverified` |
| `severity_score` | integer, nullable | `0..3` |
| `severity_label` | string, nullable | `none` / `low` / `medium` / `high` |
| `verifier_model` | string, nullable | value of `OLLAMA_MODEL` used for this box |
| `verifier_latency_ms` | integer, nullable | measured Ollama call time |
| `verifier_error` | string, nullable | short failure reason (`timeout`, `http_500`, `invalid_json`, ...) |
| `crop_path` | string, nullable | stored crop, default `data/crops/<box_id>.jpg` |
| `created_at` | datetime | server time |

### 5.3 Live telemetry (in-memory only, no DB table)

One sample per drone post (roughly every 2 seconds), held **in server memory
only** — telemetry is never written to the database, is not linked to
`inspections`, and is lost on server restart. While a drone is online the
dashboard shows its stats/track from memory; once it goes idle (see below)
the samples are dropped and the drone shows as offline with no stats.

| Field | Type | Notes |
|---|---|---|
| `id` | integer | in-memory counter for this server process (`telemetry_id` in responses) |
| `sample_id` | string(36), nullable | client UUID for idempotent retries within the live session |
| `drone_id` | string(64) | required, e.g. `roadeagle-01` |
| `recorded_at` | datetime | required, client clock, ISO 8601 UTC |
| `lat` | float, nullable | WGS84 latitude, `-90..90` |
| `lon` | float, nullable | WGS84 longitude, `-180..180` |
| `altitude_m` | float, nullable | metres, `>= 0` |
| `heading_deg` | float, nullable | `0..360`, 0 = north |
| `speed_mps` | float, nullable | horizontal ground speed, `>= 0` |
| `vertical_speed_mps` | float, nullable | positive = climbing |
| `battery_pct` | float, nullable | `0..100` |
| `satellites` | integer, nullable | `0..100` |
| `fix_type` | string, nullable | `none` / `2d` / `3d` / `dgps` / `rtk_float` / `rtk_fixed` |
| `hdop` | float, nullable | `>= 0` |
| `system_stats` | JSON, nullable | Raspberry Pi vitals, see below |
| `received_at` | datetime | server time; `created_at` equivalent |

`system_stats` shape (all fields optional, held in memory as a JSON-style object):

| Key | Type | Notes |
|---|---|---|
| `cpu_percent` | float | overall CPU utilisation, `0..100` |
| `cpu_per_core` | float[] | per-core utilisation, max 16 entries, each `0..100` |
| `cpu_temp_c` | float | Raspberry Pi SoC temperature, `-40..150` |
| `memory_percent` | float | `0..100` |
| `memory_used_mb` | float | `>= 0` |
| `memory_total_mb` | float | `>= 0` |
| `disk_percent` | float | `0..100` |
| `load_avg` | float[3] | 1/5/15-minute load average, each `>= 0` |
| `uptime_s` | integer | `>= 0` |
| `throttled` | boolean | true if the Pi reports undervoltage/throttling |
| `throttle_flags` | string | raw `vcgencmd get_throttled` value, e.g. `"0x0"` |

> **Live-only, no scheduler.** A drone is *online* while it posts at least once every
> `TELEMETRY_IDLE_TIMEOUT_MINUTES` (default **5**). Expiry is checked lazily on
> read/write (no background task): once a drone has been silent longer than that,
> its in-memory samples are dropped, `GET /telemetry/latest` returns `404`
> (offline, no stats) and `GET /telemetry` returns an empty list. Per-drone
> memory is also bounded (3600 samples). Increase the timeout only if you want an
> offline drone to keep showing its last stats for longer.

### 5.4 Relationships

`inspection 1 ── N boxes`. Deleting an inspection deletes its boxes (future endpoint;
not exposed in v1). Live telemetry is independent and in-memory only; inspections
keep their own location fields from the upload payload.

---

## 6. Endpoints

### 6.1 Health check

`GET /health`

No authentication.

**200 OK**

```json
{"status": "ok", "version": "1.0.0"}
```

---

### 6.2 Create inspection (drone upload)

`POST /api/v1/inspections` — **drone key only**

The drone uploads one image and its detector boxes. The backend saves them, returns a
status immediately, and verifies the boxes in the background. The drone **must not
wait** for Ollama.

`Content-Type: multipart/form-data`

| Part | Type | Required | Notes |
|---|---|---|---|
| `image` | file | yes | JPEG or PNG, max `MAX_UPLOAD_MB` (default 20) |
| `payload` | text (JSON) | yes | inspection metadata and detector boxes |

**`payload` schema**

```json
{
  "client_ref": "6f1c2e8a-4b7d-4c1e-9a3f-1d2e3f4a5b6c",
  "captured_at": "2026-12-04T10:00:00Z",
  "image_kind": "defect",
  "verify": true,
  "location": {
    "lat": 6.9271,
    "lon": 79.8612,
    "altitude_m": 30.0,
    "heading_deg": 180.0
  },
  "notes": "Optional free text",
  "boxes": [
    {
      "class_id": 3,
      "class_name": "D40 pothole",
      "box_xyxy": [349.86, 135.7, 436.18, 220.6],
      "confidence": 0.7618
    }
  ]
}
```

Field rules:

- `client_ref`: optional UUID. If already present, the server returns the existing
  inspection and its current verification status instead of creating a duplicate.
- `captured_at`: optional ISO 8601; must not be in the future by more than 5 minutes.
- `image_kind`: required, `defect` or `intact`.
- `verify`: optional boolean, default `true`. When `false`, the inspection is stored as
  `completed` with every box `unverified` and no Ollama call is made (test mode).
- `location`: optional object; any missing field becomes `null`.
- `boxes`: required, `0..500` detector boxes.
- **Verifier fields are not accepted from the client**: `verifier_p_yes`, `verdict`,
  `severity_*`, `verifier_type`, `verifier_model`, `crop_path` are computed/stored by
  the backend. Sending them returns `422`.
- Unknown fields are rejected (`422 validation_error`).

**Validation performed server-side**

1. `image` decodes with Pillow; formats limited to JPEG/PNG.
2. File size ≤ `MAX_UPLOAD_MB`.
3. For every box:
   - four finite numbers;
   - `x1 < x2` and `y1 < y2`;
   - box lies inside the decoded image bounds;
   - `class_name` matches `class_id`;
   - `confidence` in `0..1`.
4. Stored filename is a new UUID plus the detected extension; the client filename is
   not used.
5. If `VERIFIER_ENABLED=true` and `verify=true`, the inspection is queued with
   `verification_status = "pending"`. Otherwise it is `completed` and every box is
   `unverified`.

**202 Accepted** (new inspection queued)

```json
{
  "inspection_id": 12,
  "client_ref": "6f1c2e8a-4b7d-4c1e-9a3f-1d2e3f4a5b6c",
  "image_url": "/api/v1/inspections/12/image",
  "verification_status": "pending",
  "status_url": "/api/v1/inspections/12/status",
  "box_count": 1
}
```

When `verify=false`, or when `VERIFIER_ENABLED=false`, the response is **201 Created**
with `verification_status: "completed"` and every box `unverified`; `status_url` is
still returned.

**200 OK** (idempotent replay of an existing `client_ref`)

Same shape as above for the existing record, with its current `verification_status`.

The drone may ignore this response or poll `status_url` once before landing. Polling is
optional; the frontend is responsible for showing progress. An inspection with zero
boxes is marked `completed` immediately.

---

### 6.3 Get verification status

`GET /api/v1/inspections/{inspection_id}/status`

Lightweight endpoint for polling. Both the drone key and the dashboard key may call it.

**200 OK**

```json
{
  "inspection_id": 12,
  "verification_status": "processing",
  "total_boxes": 4,
  "verified": 2,
  "failed": 0,
  "started_at": "2026-12-04T10:00:05Z",
  "completed_at": null
}
```

- `verified` counts boxes whose `verification_status` is `completed`
  (whether `confirmed` or `rejected`).
- `failed` counts boxes with `verification_status = "failed"`.
- When `verification_status` is `completed`, `partial` or `failed`, `completed_at` is
  set.

**404 Not Found** → `not_found`.

---

### 6.4 List inspections

`GET /api/v1/inspections`

**Query parameters**

| Parameter | Type | Default | Notes |
|---|---|---|---|
| `limit` | integer | `50` | `1..200` |
| `offset` | integer | `0` | `>= 0` |
| `image_kind` | string | – | `defect` or `intact` |
| `verification_status` | string | – | `pending` / `processing` / `completed` / `partial` / `failed` |
| `class_id` | integer | – | return inspections containing this class |
| `verdict` | string | – | `confirmed` / `rejected` / `unverified` |
| `severity` | string | – | `none` / `low` / `medium` / `high` |
| `since` | datetime | – | `created_at >= since` |
| `until` | datetime | – | `created_at <= until` |
| `has_location` | boolean | – | `true` = lat/lon present; `false` = missing |

Ordering: newest first (`created_at DESC, id DESC`).

**200 OK**

```json
{
  "items": [
    {
      "inspection_id": 12,
      "client_ref": "6f1c2e8a-4b7d-4c1e-9a3f-1d2e3f4a5b6c",
      "image_url": "/api/v1/inspections/12/image",
      "image_kind": "defect",
      "verification_status": "completed",
      "captured_at": "2026-12-04T10:00:00Z",
      "location": {"lat": 6.9271, "lon": 79.8612, "altitude_m": 30.0, "heading_deg": 180.0},
      "box_count": 1,
      "verified_count": 1,
      "failed_count": 0,
      "confirmed_count": 1,
      "severity_max": "medium",
      "created_at": "2026-12-04T10:00:05Z"
    }
  ],
  "total": 1,
  "limit": 50,
  "offset": 0
}
```

---

### 6.5 Get inspection detail

`GET /api/v1/inspections/{inspection_id}`

**200 OK**

```json
{
  "inspection_id": 12,
  "client_ref": "6f1c2e8a-4b7d-4c1e-9a3f-1d2e3f4a5b6c",
  "image_url": "/api/v1/inspections/12/image",
  "image_width": 1920,
  "image_height": 1080,
  "image_kind": "defect",
  "captured_at": "2026-12-04T10:00:00Z",
  "location": {"lat": 6.9271, "lon": 79.8612, "altitude_m": 30.0, "heading_deg": 180.0},
  "notes": "Optional free text",
  "verification_status": "completed",
  "verification_started_at": "2026-12-04T10:00:05Z",
  "verification_completed_at": "2026-12-04T10:00:06Z",
  "created_at": "2026-12-04T10:00:05Z",
  "boxes": [
    {
      "box_id": 41,
      "class_id": 3,
      "class_name": "D40 pothole",
      "box_xyxy": [349.86, 135.7, 436.18, 220.6],
      "confidence": 0.7618,
      "verification_status": "completed",
      "verifier_p_yes": 0.9772,
      "verifier_type": "pothole",
      "verdict": "confirmed",
      "severity_score": 2,
      "severity_label": "medium",
      "verifier_model": "qwen2.5vl:7b",
      "verifier_latency_ms": 134,
      "verifier_error": null,
      "crop_path": "data/crops/41.jpg",
      "crop_url": "/api/v1/boxes/41/crop"
    }
  ]
}
```

**404 Not Found** → `not_found`.

---

### 6.6 Get inspection image

`GET /api/v1/inspections/{inspection_id}/image`

Returns the stored original image bytes with the correct `Content-Type`
(`image/jpeg` or `image/png`). Supports conditional `If-None-Match` / `ETag`
(optional but recommended).

**200 OK** — binary image.
**404 Not Found** → `not_found`.

---

### 6.7 Get box crop

`GET /api/v1/boxes/{box_id}/crop`

Returns a JPEG crop around the box.

Behaviour:

1. During background verification the worker saves the crop to
   `<CROP_DIR>/<box_id>.jpg` and sets `crop_path`.
2. `GET` serves that stored crop when it exists.
3. If verification was disabled or the crop is missing, generate it on demand:
   - expand the box by 10% of its width/height on each side;
   - clamp to image bounds;
   - encode JPEG quality 95.
4. On-demand crops are not persisted in v1.

**200 OK** — `image/jpeg`.
**404 Not Found** → `not_found` (box or source image missing).

---

### 6.8 Review a box

`PATCH /api/v1/boxes/{box_id}` — drone key or dashboard key

Manual override of the verifier decision and/or severity. This is the only write
endpoint available to the dashboard key.

**Request body** (at least one field):

```json
{
  "verdict": "confirmed",
  "severity_score": 1,
  "severity_label": "low"
}
```

Rules:

- `verdict`: `confirmed` / `rejected` / `unverified`.
- `severity_score` and `severity_label` must be supplied together and consistent.
- Setting both severity fields to `null` clears severity.
- This endpoint does not change `verifier_p_yes`; it records the human decision in the
  same `verdict` field used by the pipeline. *(v2 may add an audit table.)*

**200 OK** — the updated box object (same shape as in 6.5).

**404 Not Found** → `not_found`.
**422 Unprocessable Entity** → `validation_error`.

---

### 6.9 Statistics summary

`GET /api/v1/stats/summary`

Optional query: `since`, `until` (filter by `created_at`).

**200 OK**

```json
{
  "inspections": 181,
  "boxes": 360,
  "images_with_location": 0,
  "by_verification_status": {
    "pending": 0, "processing": 0, "completed": 181, "partial": 0, "failed": 0
  },
  "by_verdict": {"confirmed": 350, "rejected": 10, "unverified": 0},
  "by_class": {
    "D00 longitudinal": 143,
    "D10 transverse": 103,
    "D20 alligator": 68,
    "D40 pothole": 46
  },
  "by_severity": {"none": 36, "low": 276, "medium": 142, "high": 0},
  "by_image_kind": {"defect": 348, "intact": 12}
}
```

Counts are computed live from the database.

---

### 6.10 Post telemetry sample

`POST /api/v1/telemetry` — **drone key only**

Called by the drone (or its companion service) **periodically, about every 2 seconds**.
One request carries one sample. Batches are not supported in v1.

`Content-Type: application/json`

```json
{
  "drone_id": "roadeagle-01",
  "sample_id": "3a9f7c2e-1b4d-4a8e-9f10-7c6d5e4b3a21",
  "recorded_at": "2026-12-04T10:00:02Z",
  "lat": 6.92712,
  "lon": 79.86124,
  "altitude_m": 30.4,
  "heading_deg": 182.0,
  "speed_mps": 4.8,
  "vertical_speed_mps": -0.1,
  "battery_pct": 87.5,
  "satellites": 14,
  "fix_type": "3d",
  "hdop": 0.8,
  "system": {
    "cpu_percent": 42.5,
    "cpu_per_core": [38.1, 45.0, 40.2, 47.8],
    "cpu_temp_c": 61.2,
    "memory_percent": 33.4,
    "memory_used_mb": 654.0,
    "memory_total_mb": 2048.0,
    "disk_percent": 41.2,
    "load_avg": [0.42, 0.38, 0.35],
    "uptime_s": 5321,
    "throttled": false,
    "throttle_flags": "0x0"
  }
}
```

| Field | Required | Notes |
|---|---|---|
| `drone_id` | yes | 1–64 chars, `A-Z a-z 0-9 _ -` |
| `sample_id` | no | UUID; replay returns the existing row (idempotency) |
| `recorded_at` | yes | ISO 8601 UTC, client clock |
| `lat`, `lon` | no | must be supplied together if either is present |
| `altitude_m` | no | `>= 0` |
| `heading_deg` | no | `0..360`; 360 is normalized to 0 |
| `speed_mps` | no | `>= 0` |
| `vertical_speed_mps` | no | any finite value |
| `battery_pct` | no | `0..100` |
| `satellites` | no | `0..100` |
| `fix_type` | no | one of the values in section 5.3 |
| `hdop` | no | `>= 0` |
| `system` | no | Raspberry Pi vitals object; any subset of the keys in section 5.3 |

Validation:

- Unknown fields are rejected (`422`), including unknown keys inside `system`.
- `recorded_at` must be no more than 5 minutes in the future and no more than
  `TELEMETRY_MAX_AGE_HOURS` (default 24) in the past.
- `system.cpu_per_core` must contain at most 16 values; every entry is `0..100`.
- Percentages are `0..100`; temperatures are `-40..150`; memory values are `>= 0`.
- `throttled` and `throttle_flags` are stored as reported; the server does not
  reinterpret the bitmask.

**201 Created**

```json
{
  "telemetry_id": 8801,
  "drone_id": "roadeagle-01",
  "sample_id": "3a9f7c2e-1b4d-4a8e-9f10-7c6d5e4b3a21",
  "recorded_at": "2026-12-04T10:00:02Z",
  "lat": 6.92712,
  "lon": 79.86124,
  "altitude_m": 30.4,
  "heading_deg": 182.0,
  "speed_mps": 4.8,
  "vertical_speed_mps": -0.1,
  "battery_pct": 87.5,
  "satellites": 14,
  "fix_type": "3d",
  "hdop": 0.8,
  "system": {
    "cpu_percent": 42.5,
    "cpu_per_core": [38.1, 45.0, 40.2, 47.8],
    "cpu_temp_c": 61.2,
    "memory_percent": 33.4,
    "memory_used_mb": 654.0,
    "memory_total_mb": 2048.0,
    "disk_percent": 41.2,
    "load_avg": [0.42, 0.38, 0.35],
    "uptime_s": 5321,
    "throttled": false,
    "throttle_flags": "0x0"
  },
  "received_at": "2026-12-04T10:00:02.410Z"
}
```

**200 OK** — replay of an existing live `sample_id`; returns the in-memory sample. Nothing is written to the database.

Errors: `401 invalid_api_key`, `422 validation_error`.

> The uploader should send on a fixed 2-second timer and retry failed requests once.
> Keep a small local buffer so brief Wi-Fi loss does not create gaps.

---

### 6.11 Get latest telemetry

`GET /api/v1/telemetry/latest`

Returns the most recent sample, newest first by `recorded_at`.

**Query parameters**

| Parameter | Type | Default | Notes |
|---|---|---|---|
| `drone_id` | string | – | optional; omit to get the latest across all drones |

**200 OK**

```json
{
  "telemetry_id": 8801,
  "drone_id": "roadeagle-01",
  "recorded_at": "2026-12-04T10:00:02Z",
  "lat": 6.92712,
  "lon": 79.86124,
  "altitude_m": 30.4,
  "heading_deg": 182.0,
  "speed_mps": 4.8,
  "vertical_speed_mps": -0.1,
  "battery_pct": 87.5,
  "satellites": 14,
  "fix_type": "3d",
  "hdop": 0.8,
  "system": {
    "cpu_percent": 42.5,
    "cpu_per_core": [38.1, 45.0, 40.2, 47.8],
    "cpu_temp_c": 61.2,
    "memory_percent": 33.4,
    "memory_used_mb": 654.0,
    "memory_total_mb": 2048.0,
    "disk_percent": 41.2,
    "load_avg": [0.42, 0.38, 0.35],
    "uptime_s": 5321,
    "throttled": false,
    "throttle_flags": "0x0"
  },
  "received_at": "2026-12-04T10:00:02.410Z",
  "age_seconds": 1.6,
  "active": true,
  "idle_seconds": 1.6
}
```

`age_seconds` is `now - recorded_at`; `idle_seconds` is `now - received_at`.
A sample is only returned while the drone is online, i.e. while
`idle_seconds <= TELEMETRY_IDLE_TIMEOUT_MINUTES * 60` (default 300 s), so
`active` is `true` in every successful response.

**404 Not Found** → `not_found` when the drone is offline (silent past the
idle timeout) or no live sample exists for the filter — the dashboard shows
Drone offline with no stats in that case.

---

### 6.12 Get telemetry history

`GET /api/v1/telemetry`

Returns a time-ordered track for map playback or charts, from the current
live session in memory only. When the drone is offline (past the idle
timeout) its samples have been dropped and this returns an empty list.

**Query parameters**

| Parameter | Type | Default | Notes |
|---|---|---|---|
| `drone_id` | string | – | optional filter |
| `since` | datetime | – | `recorded_at >= since` |
| `until` | datetime | – | `recorded_at <= until` |
| `order` | string | `desc` | `desc` or `asc`; use `asc` to draw a path |
| `limit` | integer | `100` | `1..1000` (telemetry allows a larger page than other lists) |
| `offset` | integer | `0` | `>= 0` |

Ordering: `recorded_at` in the requested direction, tie-broken by `id`.

**200 OK**

```json
{
  "items": [
    {
      "telemetry_id": 8801,
      "drone_id": "roadeagle-01",
      "recorded_at": "2026-12-04T10:00:02Z",
      "lat": 6.92712,
      "lon": 79.86124,
      "altitude_m": 30.4,
      "heading_deg": 182.0,
      "speed_mps": 4.8,
      "vertical_speed_mps": -0.1,
      "battery_pct": 87.5,
      "satellites": 14,
      "fix_type": "3d",
      "hdop": 0.8,
      "system": {
        "cpu_percent": 42.5,
        "cpu_per_core": [38.1, 45.0, 40.2, 47.8],
        "cpu_temp_c": 61.2,
        "memory_percent": 33.4,
        "memory_used_mb": 654.0,
        "memory_total_mb": 2048.0,
        "disk_percent": 41.2,
        "load_avg": [0.42, 0.38, 0.35],
        "uptime_s": 5321,
        "throttled": false,
        "throttle_flags": "0x0"
      },
      "received_at": "2026-12-04T10:00:02.410Z"
    }
  ],
  "total": 1,
  "limit": 100,
  "offset": 0
}
```

For a 2-second stream, query with an explicit `since`/`until` window and
`limit <= 1000`; the frontend should not page through the full history.

---

### 6.13 Re-verify an inspection

`POST /api/v1/inspections/{inspection_id}/verify` — **drone key only**

Queues an inspection for another verification pass. By default only boxes that are
`failed` or `unverified` are retried; `force=true` re-runs every box.

| Query parameter | Type | Default | Notes |
|---|---|---|---|
| `force` | boolean | `false` | re-run boxes that already have a result |

**202 Accepted**

```json
{
  "inspection_id": 12,
  "verification_status": "pending",
  "status_url": "/api/v1/inspections/12/status"
}
```

**409 Conflict** if the inspection is already `pending` or `processing`.
**503 Service Unavailable** → `verifier_unavailable` when verification is disabled or
the Ollama health check fails.

---

## 7. Configuration

Environment variables (`.env`, loaded by `pydantic-settings`):

| Variable | Default | Notes |
|---|---|---|
| `DRONE_API_KEY` | *(required)* | drone key for read/write |
| `DASHBOARD_API_KEY` | *(required)* | frontend key for read + box review |
| `DATABASE_URL` | `sqlite:///./data/roadeagle.db` | SQLAlchemy URL |
| `UPLOAD_DIR` | `./data/uploads` | created on startup |
| `CROP_DIR` | `./data/crops` | stored verification crops |
| `MAX_UPLOAD_MB` | `20` | upload size limit |
| `VERIFIER_ENABLED` | `true` | set `false` to store boxes as unverified |
| `VERDICT_THRESHOLD` | `0.50` | `P(yes)` needed for `confirmed` |
| `OLLAMA_BASE_URL` | `http://127.0.0.1:11434` | internal Ollama host, no trailing slash |
| `OLLAMA_MODEL` | `d1` | decision/vision model name (`ollama list`) |
| `OLLAMA_JUDGE_PATH` | `/v1/systemone` | d1 questions endpoint on the Ollama host |
| `OLLAMA_API_KEY` | *(empty)* | optional bearer token for the Ollama endpoint |
| `OLLAMA_TIMEOUT_S` | `60` | per-crop request timeout |
| `OLLAMA_CONCURRENCY` | `2` | parallel Ollama requests, `1..8` |
| `OLLAMA_RETRIES` | `1` | retries per crop after a failure |
| `CORS_ORIGINS` | `http://localhost:5173` | comma-separated allowlist |
| `APP_VERSION` | `1.0.0` | reported by `/health` |
| `TELEMETRY_MAX_AGE_HOURS` | `24` | oldest accepted `recorded_at` |
| `TELEMETRY_IDLE_TIMEOUT_MINUTES` | `5` | drone is offline (in-memory samples dropped, no stats) after this much silence |

`.env.example` ships with placeholders only.

---

## 8. Verification worker

The worker runs inside the FastAPI process (no extra service in v1) and is started on
application startup. It consumes inspections with `verification_status = "pending"`.

### 8.1 Processing sequence

For each queued inspection:

1. Set inspection `verification_status = "processing"` and
   `verification_started_at = now`.
2. For every box, generate a crop:
   - expand the box by 10% of its width/height on each side;
   - clamp to image bounds;
   - letterbox to 512×512 on a `[114, 114, 114]` background;
   - save JPEG quality 95 to `<CROP_DIR>/<box_id>.jpg`.
3. Send the crop to Ollama as base64, bounded by `OLLAMA_CONCURRENCY`.
4. Parse the response and update the box.
5. Set inspection status:
   - `completed` if every box succeeded;
   - `partial` if some succeeded and some failed;
   - `failed` if none succeeded.
6. Set `verification_completed_at`.

### 8.2 Ollama request

The verifier uses the d1 decision endpoint (`OLLAMA_JUDGE_PATH`, default
`/v1/systemone`). One image is shared by all questions, and the model answers each
question independently:

```http
POST {OLLAMA_BASE_URL}{OLLAMA_JUDGE_PATH}
Content-Type: application/json
Authorization: Bearer {OLLAMA_API_KEY}   # only if set
```

```json
{
  "model": "{OLLAMA_MODEL}",
  "state": "Road inspection crop captured by a drone.",
  "images": ["<base64-jpeg>"],
  "questions": {
    "has_defect": {
      "type": "noul",
      "instructions": "Does this image show a visible road surface defect such as a pothole, crack, or alligator cracking?"
    },
    "defect_type": {
      "type": "choice",
      "instructions": "What type of road defect is visible?",
      "criteria": {
        "longitudinal": null, "transverse": null, "alligator": null,
        "pothole": null, "none": null
      }
    },
    "severity": {
      "type": "choice",
      "instructions": "How severe is the road defect?",
      "criteria": {"none": null, "low": null, "medium": null, "high": null}
    }
  }
}
```

Example response:

```json
{
  "model": "d1",
  "answers": {
    "has_defect": {"type": "noul", "noul": 0.7747},
    "defect_type": {
      "type": "choice", "choice": "pothole",
      "probabilities": {"pothole": 0.3865, "none": 0.1882},
      "confidence": 0.2332
    },
    "severity": {
      "type": "choice", "choice": "medium",
      "probabilities": {"medium": 0.3953},
      "confidence": 0.1937
    }
  },
  "usage": {"input_tokens": 927, "output_tokens": 0}
}
```

`has_defect.noul` is the probability that the crop contains a defect. In measured runs
the model gives ~0.13 on intact crops and ~0.77 on confirmed potholes; each request
takes roughly 20–30 s on CPU, so verification stays asynchronous.

Mapping:

| Model output | Stored |
|---|---|
| `answers.has_defect.noul` | `verifier_p_yes = clamp(noul, 0, 1)` |
| `verifier_p_yes >= VERDICT_THRESHOLD` | `verdict = "confirmed"` |
| otherwise | `verdict = "rejected"` |
| `answers.defect_type.choice` | `verifier_type` (allowed values only); detector class is **not changed** |
| `answers.severity.choice` | `severity_score` 0–3 and `severity_label`; invalid/missing becomes `null` |

For compatibility the worker also accepts a legacy `/api/chat` JSON payload with
`has_defect`, `defect_type`, `severity` and `p_yes`/`confidence`.

### 8.3 Failure handling

- Timeout, connection error, non-2xx response, or invalid JSON:
  - retry up to `OLLAMA_RETRIES`;
  - then set the box `verification_status = "failed"`,
    `verdict = "unverified"`, `verifier_error = "<short reason>"`;
  - continue with the remaining boxes.
- A failed box never rolls back the inspection or deletes the image.
- If Ollama is unreachable, uploads still succeed; inspection ends `partial`/`failed`.

### 8.4 Startup recovery

On startup the worker resets any inspection left in `processing` to `pending` and
requeues it. Boxes already `completed` are skipped, so recovery does not duplicate
Ollama work.

### 8.5 Re-verification

`POST /api/v1/inspections/{inspection_id}/verify` — drone key only.

- Resets failed/unverified boxes to `pending` and queues the inspection again.
- Returns `202 Accepted` with the status URL.
- Returns `503 verifier_unavailable` if `VERIFIER_ENABLED=false` or Ollama health check
  fails before queueing.
- Existing successful results are kept unless `force=true` is supplied; then all boxes
  are re-run.

---

## 9. CORS

- Allowed origins come from `CORS_ORIGINS` (comma-separated).
- Allowed methods: `GET`, `POST`, `PATCH`, `OPTIONS`.
- Allowed headers: `Content-Type`, `X-API-Key`.
- Credentials are not used.

---

## 10. Seeding demo data

```bash
cd software/backend
python seed.py            # uploads via the drone endpoint; server must be running
python seed.py --verify   # queue the boxes for Ollama verification instead
```

- Uploads only the five images in `demo_defects/` through
  `POST /api/v1/inspections` (drone key) — the same endpoint the drone uses,
  with a Coimbatore `location` (lat/lon/altitude/heading) on each one, so the
  defects appear on the frontend map. No direct database writes.
- Sets `client_ref` to a deterministic UUIDv5 derived from the demo slug in
  `seed.py`, so re-running replays the existing inspections instead of
  duplicating them.
- By default sends `verify=false` (no Ollama call) and then marks each box
  `confirmed` with its severity via `PATCH /api/v1/boxes/{id}` (dashboard
  key, manual review); box coordinates and severity are carried over from the
  frozen verification run for those crops. With `--verify`, the boxes are
  queued for the Ollama verifier instead and no manual review is applied.

---

## 11. Repository structure

```
Final year project/
├── README.md
├── docs/                      project context, benchmark notes, open questions
│
├── research/                  data, models and analysis
│   ├── datasets/              prepared road-defect data
│   ├── experiments/           frozen crop-verification run
│   ├── models/                YOLO weights and ONNX exports
│   ├── notebooks/             Colab session history
│   ├── results/               figures and bounding-box outputs
│   └── src/                   benchmark, verification demo, figures, visualization
│
├── software/                  runnable product code
│   ├── README.md              component map and run order
│   ├── backend/               this document lives here
│   │   ├── api_spec.md
│   │   ├── app/
│   │   │   ├── main.py        FastAPI app, CORS, routers, /docs
│   │   │   ├── config.py      Settings from .env
│   │   │   ├── database.py    engine, session, Base
│   │   │   ├── models.py      Inspection, Box (telemetry is in-memory)
│   │   │   ├── live_telemetry.py  in-memory live telemetry store (no DB)
│   │   │   ├── schemas.py     Pydantic models
│   │   │   ├── auth.py        drone/dashboard API-key dependencies
│   │   │   ├── errors.py      error helpers and handlers
│   │   │   ├── storage.py     image validation, saving, crop generation
│   │   │   ├── verifier.py    Ollama HTTP client + response parsing
│   │   │   ├── worker.py      async queue and startup recovery
│   │   │   └── routers/       inspections, boxes, stats, telemetry
│   │   ├── seed.py            Coimbatore demo defects via the drone endpoint
│   │   ├── mock_drone.py      mock drone telemetry sender (stdlib only)
│   │   ├── demo_defects/      the five demo images uploaded by seed.py
│   │   ├── tests/
│   │   ├── requirements.txt
│   │   ├── .env.example
│   │   └── data/              runtime only, gitignored
│   ├── frontend/              web dashboard (to be created)
│   └── droneRpi/              onboard detector + telemetry (to be created)
│
└── deliverables/
    ├── journal/               journal document
    ├── ppt/                   presentation
    └── report/                final report
```

**Path conventions**

- All relative paths in this spec are relative to `software/backend/` (the backend
  working directory).
- The backend reads its demo seed images from `demo_defects/` in this directory;
  it does not read from or write into `research/`.
- `research/src/benchmark/rpi_yolo_bench.py` is the reference implementation for
  `software/droneRpi/`. `research/src/verification/decisioninfer.py` is a reference only;
  the backend verifies through Ollama.

---

## 12. Acceptance criteria

- [ ] `/health` works without a key; all other endpoints return `401` without it.
- [ ] Drone key can upload; dashboard key gets `403 read_only_key` on upload/telemetry,
      but may `PATCH /boxes/{id}`.
- [ ] Upload accepts a real JPEG with 1–500 detector boxes and stores image + rows
      atomically, returning `202` with `verification_status: "pending"`.
- [ ] Replaying the same `client_ref` returns the existing inspection, not a duplicate.
- [ ] Boxes outside image bounds, inverted coordinates, bad class names, client-sent
      verifier fields and non-image uploads are rejected with documented error codes.
- [ ] A mocked Ollama endpoint receives one request per box, with a base64 crop, and
      the parsed `verifier_p_yes`, `verdict`, `severity`, `verifier_type`,
      `verifier_model` and `verifier_latency_ms` are stored.
- [ ] Ollama timeout/invalid JSON marks only that box `failed`/`unverified`, keeps the
      upload, and sets the inspection to `partial`.
- [ ] `GET /inspections/{id}/status` reports `pending`/`processing`/`completed`/
      `partial`/`failed` with correct counts.
- [ ] `POST /inspections/{id}/verify` requeues failed boxes and supports `force=true`.
- [ ] `GET /inspections` filters and pagination return correct `total`.
- [ ] `GET /inspections/{id}/image` and `GET /boxes/{id}/crop` return valid images.
- [ ] `PATCH /boxes/{id}` updates verdict/severity and is reflected in detail + stats.
- [ ] Telemetry `POST` accepts a valid sample, rejects bad ranges, and replays a
      duplicate `sample_id` without a second in-memory sample. Nothing is
      written to the database (no `telemetry` table).
- [ ] Telemetry `POST` accepts and returns the `system` block: CPU overall/per-core,
      temperature, memory, disk, load average, uptime and throttle flags.
- [ ] `GET /telemetry/latest` returns the newest live sample with `age_seconds`,
      `idle_seconds`, `active` and `system`, and `GET /telemetry` filters by
      `drone_id`/`since`/`until` and supports `order=asc`.
- [ ] A drone silent longer than `TELEMETRY_IDLE_TIMEOUT_MINUTES` (default 5)
      is offline: latest returns `404` (no stats), history is empty, and its
      in-memory samples are dropped — lazily, with no background scheduler.
- [ ] Seed script uploads the Coimbatore demo defects via the drone endpoint with GPS, without duplicating on re-run.
- [ ] Swagger UI at `/api/v1/docs` documents every endpoint and the API-key scheme.
- [ ] `pytest` suite covers auth, upload happy path, validation failures, idempotency,
      read endpoints and review.
