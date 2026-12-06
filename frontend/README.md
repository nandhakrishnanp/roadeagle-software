# RoadEagle frontend

Next.js (App Router) + Tailwind CSS v4 + shadcn/ui dashboard for the
RoadEagle drone road-defect system. Maps use [mapcn](https://mapcn.dev)
(MapLibre GL) via `npx shadcn@latest add @mapcn/map`.

## Pages

| Route | What it shows |
|---|---|
| `/map` | Detected defects on a map, colored by worst severity per inspection |
| `/inspections` | Filterable list (severity, class, verdict, status, GPS) with pagination |
| `/inspections/[id]` | Source image with box overlays, box crops, verifier details, manual review (`PATCH /boxes/{id}`) |
| `/analytics` | Totals and breakdown charts by severity / class / verdict / verification status |
| `/telemetry` | Live telemetry (polled every 5 s), Raspberry Pi vitals, flight track map |

## Run

```powershell
cd software/frontend
copy .env.example .env.local   # set DASHBOARD_API_KEY (server-only)
npm install                    # first time only
npm run dev                    # http://localhost:3001  (dev script pins port 3001)
```

The backend must be running (`uvicorn app.main:app --port 8000` from
`software/backend/`). The browser never talks to it directly: server
components and the `/api/backend/*` proxy route call it with the dashboard
key from `.env.local`, so the key stays on the server.

Notes:

- Seeded demo inspections have no GPS, so the map starts empty until the
  drone uploads located inspections — the map page explains the count.
- Telemetry is live-only: the backend prunes a drone's samples 5 minutes
  after it goes idle.
