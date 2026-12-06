# RoadEagle backend

FastAPI service implementing [`api_spec.md`](api_spec.md): inspection uploads, asynchronous
Ollama verification, telemetry ingestion, dashboard stats and manual box review.

## Setup

```bash
cd software/backend
python -m venv .venv
.venv\Scripts\activate          # Windows PowerShell
pip install -r requirements.txt
copy .env.example .env           # then set strong DRONE_API_KEY / DASHBOARD_API_KEY
```

## Run

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Swagger UI: <http://127.0.0.1:8000/api/v1/docs>
- OpenAPI: <http://127.0.0.1:8000/api/v1/openapi.json>
- Liveness: <http://127.0.0.1:8000/health>
- Use **Authorize** in Swagger and paste the drone or dashboard key into `X-API-Key`.

The app creates the SQLite schema and `data/` directories on startup. The verification
worker runs inside the same process. It calls the d1 decision endpoint
(`OLLAMA_JUDGE_PATH`, default `/v1/systemone`) with one shared image and the
`has_defect` / `defect_type` / `severity` questions. Defaults assume `ollama list`
shows `d1` and Ollama is listening on `http://127.0.0.1:11434`; set
`VERIFIER_ENABLED=false` to store boxes as unverified without calling it.

## Seed demo data

Five Coimbatore defects (Gandhipuram, Peelamedu, Singanallur, Saravanampatti,
Ukkadam) uploaded through the drone endpoint with GPS coordinates, so they
show on the map. The server must be running first; re-running is idempotent
(deterministic `client_ref` per defect).

```bash
python seed.py        # POST /api/v1/inspections (drone key), demo defects in demo_defects/
python seed.py --verify   # instead queue the boxes for Ollama verification
```

## Mock drone (telemetry)

`mock_drone.py` is a lightweight, stdlib-only stand-in for the drone's
telemetry sender: it POSTs one sample every 2 s to `/api/v1/telemetry`
(drone key from `DRONE_API_KEY` or `.env`) while flying a waypoint loop over
the Coimbatore demo locations, so the frontend Drone page shows a live track.

Telemetry is **live-only**: it is kept in memory while a drone is online and
is never written to the database (no scheduler/pruning; a restart clears it).
When the drone stops sending for `TELEMETRY_IDLE_TIMEOUT_MINUTES` (default 5)
it is offline — `/telemetry/latest` returns 404 and the dashboard shows
Drone offline with no stats.

```bash
python mock_drone.py                 # stream forever (Ctrl+C stops)
python mock_drone.py --count 10      # send 10 samples, then exit
python mock_drone.py --interval 1 --speed 15 --drone-id roadeagle-02
```

## Tests

```bash
python -m pytest -q
```

Tests use a temporary database and do not call Ollama. The worker is exercised with a
mocked verifier.

## Layout

```
app/
  main.py       app, CORS, routers, /health, lifespan
  config.py     pydantic-settings configuration
  database.py   engine, session, UTC helpers
  models.py     Inspection, Box (telemetry is in-memory, see below)
  live_telemetry.py  in-memory live telemetry store (no DB)
  schemas.py    request/response validation
  auth.py       drone / dashboard API-key dependencies
  errors.py     uniform error envelope
  storage.py    image validation, saving, crops
  verifier.py   Ollama client and response mapping
  worker.py     DB-backed verification queue
  routers/      inspections, boxes, stats, telemetry
seed.py             Coimbatore demo defects via the drone endpoint
mock_drone.py       mock drone telemetry sender (stdlib only, every 2 s)
demo_defects/       the five demo images uploaded by seed.py
tests/
```
