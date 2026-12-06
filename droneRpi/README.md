# RoadEagle onboard software (Raspberry Pi 4B)

Code that runs on the drone. It detects road defects, uploads crops/metadata to the
backend, and streams telemetry every 2 seconds.

**Status:** not started. The existing FPS benchmark lives at
`../../research/src/benchmark/rpi_yolo_bench.py`.

## Planned layout

```
droneRpi/
├── detector/     YOLO26s ONNX inference, box filtering, crop encoding, upload
└── telemetry/    GPS/IMU/battery sampling + RPi vitals every 2 s
```

## Responsibilities

### Detector
- Capture a nadir frame and run YOLO26s ONNX (`conf 0.25`, `IoU 0.45`).
- Filter duplicate boxes and crop with a 10% margin, letterbox 512×512 JPEG q95.
- `POST /api/v1/inspections` (multipart image + JSON payload) with the drone key.
- Treat the response as final: `202` means queued, not verified. Do not wait for Ollama.
- Retry with the same `client_ref` so the backend deduplicates.

### Telemetry
- Every 2 seconds, `POST /api/v1/telemetry` with position, altitude, heading, speed,
  battery, GNSS quality and Raspberry Pi vitals:
  CPU overall/per-core, temperature, memory, disk, load average, uptime, throttle flags.
- Buffer briefly on Wi-Fi loss and retry; keep timestamps (`recorded_at`) accurate.

## Hard constraints

- Never call Ollama directly; only the backend does.
- Never send verifier fields (`verdict`, `severity`, `verifier_p_yes`); the backend
  computes them.
- Use only the `DRONE_API_KEY`.

## Contract

See [`../backend/api_spec.md`](../backend/api_spec.md), sections 6.2 (inspection upload)
and 6.10 (telemetry).
