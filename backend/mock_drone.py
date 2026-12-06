"""Lightweight mock drone: streams telemetry like the real drone.

Stdlib only (no extra dependencies). Every `--interval` seconds (default 2s,
matching the drone contract) it POSTs one sample to the backend's drone
endpoint ``POST /api/v1/telemetry`` with the drone key, a fresh ``sample_id``
for idempotent retries, GPS position, flight/battery state and fake
Raspberry Pi system vitals. Between the seeded Coimbatore defect locations
it flies a simple waypoint loop at `--speed` m/s.

Run from ``software/backend`` with the server running::

    python mock_drone.py                      # stream forever (Ctrl+C stops)
    python mock_drone.py --count 10           # send 10 samples, then exit
    python mock_drone.py --interval 1 --speed 15 --drone-id roadeagle-02

The drone key is read from the ``DRONE_API_KEY`` environment variable, or
from the ``.env`` file next to this script (same key the server runs with).
Set ``BACKEND_URL`` or pass ``--base-url`` if the backend is elsewhere.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import sys
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from pathlib import Path

# Coimbatore loop: the seeded demo defect locations (see seed.py).
WAYPOINTS = [
    ("Gandhipuram", 11.016845, 76.955826),
    ("Ukkadam", 10.9948, 76.9595),
    ("Singanallur", 11.0015, 77.0160),
    ("Peelamedu", 11.0250, 77.0020),
    ("Saravanampatti", 11.0772, 77.0153),
]

METERS_PER_DEG_LAT = 111_320.0


def _load_api_key() -> str:
    if os.environ.get("DRONE_API_KEY"):
        return os.environ["DRONE_API_KEY"]
    env_file = Path(__file__).resolve().with_name(".env")
    if env_file.is_file():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line.startswith("DRONE_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise SystemExit(
        "DRONE_API_KEY not found — set the env var or put it in backend/.env"
    )


def _offset_m(lat: float, lon: float, target_lat: float, target_lon: float) -> tuple[float, float]:
    """(east, north) metres from (lat, lon) to the target, approx. locally flat."""
    dy = (target_lat - lat) * METERS_PER_DEG_LAT
    dx = (target_lon - lon) * METERS_PER_DEG_LAT * math.cos(math.radians(lat))
    return dx, dy


class MockDrone:
    def __init__(self, base_url: str, api_key: str, drone_id: str,
                 interval: float, speed: float) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.drone_id = drone_id
        self.interval = interval
        self.speed = speed
        self._rng = random.Random()

        self.place, self.lat, self.lon = WAYPOINTS[0]
        self.wp_index = 1  # next waypoint to fly to
        self.heading_deg = 180.0
        self._prev_altitude = 30.0
        self._battery = 96.0
        self._started = time.monotonic()
        self._seq = 0

    # --- simulated flight ------------------------------------------------- #
    def _advance(self) -> str:
        """Move one tick toward the current waypoint; return its place name."""
        name, wp_lat, wp_lon = WAYPOINTS[self.wp_index]
        dx, dy = _offset_m(self.lat, self.lon, wp_lat, wp_lon)
        dist = math.hypot(dx, dy)
        if dist < 15.0:  # reached: head for the next waypoint
            self.wp_index = (self.wp_index + 1) % len(WAYPOINTS)
            return self._advance()
        step = self.speed * self.interval
        move = min(step, dist)
        self.heading_deg = math.degrees(math.atan2(dx, dy)) % 360.0
        self.lat += (move * dy / dist) / METERS_PER_DEG_LAT
        self.lon += (move * dx / dist) / (
            METERS_PER_DEG_LAT * math.cos(math.radians(self.lat))
        )
        return name

    def next_sample(self) -> dict:
        if self._seq > 0:
            self.place = self._advance()
        elapsed = time.monotonic() - self._started
        self._seq += 1

        jitter = 0.00001  # ~1 m GPS noise
        lat = self.lat + self._rng.uniform(-jitter, jitter)
        lon = self.lon + self._rng.uniform(-jitter, jitter)
        altitude = 30.0 + 3.0 * math.sin(elapsed / 20.0) + self._rng.uniform(-0.4, 0.4)
        vertical_speed = (altitude - self._prev_altitude) / self.interval
        self._prev_altitude = altitude
        self._battery = max(5.0, self._battery - 0.02)

        cpu = 42.0 + 8.0 * math.sin(elapsed / 15.0) + self._rng.uniform(-3.0, 3.0)
        cpu = min(95.0, max(5.0, cpu))
        return {
            "drone_id": self.drone_id,
            "sample_id": str(uuid.uuid4()),
            "recorded_at": datetime.now(timezone.utc)
                .isoformat().replace("+00:00", "Z"),
            "lat": round(lat, 6),
            "lon": round(lon, 6),
            "altitude_m": round(altitude, 1),
            "heading_deg": round(self.heading_deg, 1),
            "speed_mps": round(self.speed, 1) if self._seq > 1 else 0.0,
            "vertical_speed_mps": round(vertical_speed, 2) if self._seq > 1 else 0.0,
            "battery_pct": round(self._battery, 1),
            "satellites": self._rng.randint(12, 17),
            "fix_type": "dgps" if self._rng.random() < 0.3 else "3d",
            "hdop": round(self._rng.uniform(0.6, 1.2), 2),
            "system": {
                "cpu_percent": round(cpu, 1),
                "cpu_per_core": [round(min(100.0, max(0.0, cpu + self._rng.uniform(-8, 8))), 1)
                                  for _ in range(4)],
                "cpu_temp_c": round(58.0 + 4.0 * math.sin(elapsed / 60.0)
                                    + self._rng.uniform(-1.0, 1.0), 1),
                "memory_percent": 33.4,
                "memory_used_mb": 654.0,
                "memory_total_mb": 2048.0,
                "disk_percent": 41.2,
                "load_avg": [round(0.4 + self._rng.uniform(0, 0.2), 2),
                             round(0.35 + self._rng.uniform(0, 0.2), 2),
                             round(0.3 + self._rng.uniform(0, 0.2), 2)],
                "uptime_s": 3600 + int(elapsed),
                "throttled": False,
                "throttle_flags": "0x0",
            },
        }

    # --- sending ---------------------------------------------------------- #
    def send(self, sample: dict) -> tuple[int, str]:
        """POST one sample; retry once on failure (same sample_id = idempotent)."""
        body = json.dumps(sample).encode()
        last_error = "unknown error"
        for attempt in (1, 2):
            req = urllib.request.Request(
                f"{self.base_url}/api/v1/telemetry",
                data=body,
                headers={"X-API-Key": self.api_key, "Content-Type": "application/json"},
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=5) as resp:
                    return resp.status, str(json.loads(resp.read()).get("telemetry_id", "?"))
            except urllib.error.HTTPError as exc:
                detail = exc.read().decode(errors="replace")[:200]
                last_error = f"HTTP {exc.code}: {detail}"
                if exc.code == 401:
                    raise SystemExit(
                        "401 from backend — check DRONE_API_KEY matches the server's"
                    ) from exc
                if exc.code == 422:
                    raise SystemExit(f"422 validation error (bug in mock?): {detail}") from exc
            except (urllib.error.URLError, TimeoutError, OSError) as exc:
                last_error = str(exc)
            if attempt == 1:
                time.sleep(0.5)  # brief hiccup: retry the same sample once
        return 0, last_error

    def run(self, count: int) -> None:
        sent = dropped = 0
        print(f"Mock drone '{self.drone_id}' -> {self.base_url}/api/v1/telemetry "
              f"every {self.interval:g}s at {self.speed:g} m/s. Ctrl+C to stop.")
        try:
            while count == 0 or sent + dropped < count:
                tick_start = time.monotonic()
                sample = self.next_sample()
                status, info = self.send(sample)
                if status in (200, 201):
                    sent += 1
                    print(f" #{sent:<4} id={info:<6} {sample['lat']:.5f}, {sample['lon']:.5f} "
                          f"alt={sample['altitude_m']:.0f}m hdg={sample['heading_deg']:.0f} "
                          f"bat={sample['battery_pct']:.0f}% cpu={sample['system']['cpu_percent']:.0f}% "
                          f"-> {sample['fix_type']} toward {self.place}")
                else:
                    dropped += 1
                    print(f" dropped sample ({info}) — backend unreachable?", file=sys.stderr)
                if count and sent + dropped >= count:
                    break
                # Keep the sampling period steady even if a POST took a while.
                sleep_for = self.interval - (time.monotonic() - tick_start)
                if sleep_for > 0:
                    time.sleep(sleep_for)
        except KeyboardInterrupt:
            print()
        print(f"Done: {sent} sent, {dropped} dropped.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base-url", default=os.environ.get("BACKEND_URL", "http://127.0.0.1:8000"),
                        help="Backend base URL (default http://127.0.0.1:8000)")
    parser.add_argument("--drone-id", default="roadeagle-01",
                        help="drone_id sent with each sample (default roadeagle-01)")
    parser.add_argument("--interval", type=float, default=2.0,
                        help="seconds between samples (default 2.0)")
    parser.add_argument("--speed", type=float, default=8.0,
                        help="simulated ground speed in m/s (default 8.0)")
    parser.add_argument("--count", type=int, default=0,
                        help="samples to send then exit; 0 = run forever (default 0)")
    args = parser.parse_args()
    if args.interval <= 0 or args.speed <= 0 or args.count < 0:
        parser.error("--interval and --speed must be > 0, --count must be >= 0")

    drone = MockDrone(args.base_url, _load_api_key(), args.drone_id,
                      args.interval, args.speed)
    drone.run(args.count)


if __name__ == "__main__":
    main()
