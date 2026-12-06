# RoadEagle software

**RoadEagle** is a drone-based road defect detection system, built as our
**final-year project**. This repository holds the runnable software for the
project — the FastAPI backend (inspection ingestion, Ollama verification,
telemetry and stats), the Next.js web dashboard (map, inspections, analytics
and live telemetry), and the Raspberry Pi onboard drone software (in
progress). Research artifacts remain in `../research/`; documentation is in
`../docs/`.

```
software/
├── backend/     FastAPI API, SQLite, Ollama verification worker
├── frontend/    Next.js web dashboard
└── droneRpi/    Raspberry Pi detector and telemetry sender (to be created)
```

## Components

| Component | Folder | Runs on | Status |
|---|---|---|---|
| Backend API | `backend/` | server / dev PC | Implemented — see `backend/README.md` |
| Web dashboard | `frontend/` | browser (dev PC) | Implemented — see `frontend/README.md` |
| Onboard software | `droneRpi/` | Raspberry Pi 4B | Not started (benchmark script exists in `../research/src/benchmark/`) |

## Screenshots

### Map

![Detection map — fullscreen map with severity filter bubbles](frontend/screenshots/map.png)

### Inspections

![Inspection list with severity badges and filters](frontend/screenshots/inspections.png)

### Inspection detail

![Inspection detail — source image with box overlay, crops and manual review](frontend/screenshots/inspection-detail.png)

### Analytics

![Analytics charts by severity, defect class, verdict and verification status](frontend/screenshots/analytics.png)

### Telemetry

![Live drone telemetry, Raspberry Pi vitals and flight track](frontend/screenshots/telemetry.png)

## Data flow

```
droneRpi ──POST image + detector boxes──▶ backend ──crop + prompt──▶ Ollama
   │                                        │
   └──POST telemetry every 2 s─────────────▶│
                                            ▼
frontend ◀──GET inspections / telemetry / stats── backend
```

- The drone is the only inspection uploader.
- Verification is asynchronous; the drone receives `202` and a status URL.
- Ollama is internal and never exposed to the drone or browser.

## Run order (once implemented)

1. Start Ollama and pull the configured vision model.
2. Start the backend from `software/backend/` with Uvicorn.
3. Open `/api/v1/docs` and authorize with the drone or dashboard key.
4. Seed demo data with `python seed.py` (from `software/backend/`).
5. Copy `software/frontend/.env.example` to `.env.local`, set `DASHBOARD_API_KEY`,
   then start the frontend from `software/frontend/` with `npm run dev`.

## Related documents

- [`backend/api_spec.md`](backend/api_spec.md) — API contract, data model, verification
  worker, telemetry, auth and acceptance criteria.
- [`../README.md`](../README.md) — repository map.
