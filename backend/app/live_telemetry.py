"""In-memory live telemetry store (no database, no background scheduler).

Telemetry is treated as a live stream only: samples are kept in RAM while a
drone is online and shown on the dashboard. Once a drone has been silent for
the idle timeout it is considered offline — its samples are dropped lazily
the next time telemetry is read or written, ``GET /telemetry/latest`` returns
404 ("no stats"), and restarting the server clears everything.
"""

from __future__ import annotations

import threading
from collections import deque
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any

from .database import utcnow

# ~2 hours at one sample every 2 seconds; bounds RAM for a forgotten mock drone.
MAX_SAMPLES_PER_DRONE = 3600


@dataclass
class LiveSample:
    telemetry_id: int
    drone_id: str
    sample_id: str | None
    recorded_at: datetime
    lat: float | None
    lon: float | None
    altitude_m: float | None
    heading_deg: float | None
    speed_mps: float | None
    vertical_speed_mps: float | None
    battery_pct: float | None
    satellites: int | None
    fix_type: str | None
    hdop: float | None
    system_stats: dict[str, Any] | None
    received_at: datetime


class LiveTelemetryStore:
    """Thread-safe in-memory store, keyed by drone_id (one live session each)."""

    def __init__(self, max_samples_per_drone: int = MAX_SAMPLES_PER_DRONE) -> None:
        self._lock = threading.Lock()
        self._max_samples = max_samples_per_drone
        self._by_drone: dict[str, deque[LiveSample]] = {}
        self._by_sample_id: dict[str, LiveSample] = {}
        self._next_id = 1

    def clear(self) -> None:
        """Drop everything (used by tests; a server restart does the same)."""
        with self._lock:
            self._by_drone.clear()
            self._by_sample_id.clear()
            self._next_id = 1

    # --- internal helpers (lock held) ------------------------------------- #
    def _purge_expired_locked(
        self, now: datetime, idle_timeout_seconds: float, drone_id: str | None = None
    ) -> None:
        cutoff = now - timedelta(seconds=idle_timeout_seconds)
        drone_ids = [drone_id] if drone_id else list(self._by_drone)
        for did in drone_ids:
            samples = self._by_drone.get(did) if did else None
            if not samples:
                self._by_drone.pop(did, None) if did else None
                continue
            if max(s.received_at for s in samples) < cutoff:
                for sample in samples:
                    if sample.sample_id:
                        self._by_sample_id.pop(sample.sample_id, None)
                del self._by_drone[did]

    # --- public API -------------------------------------------------------- #
    def find_live(self, sample_id: str, idle_timeout_seconds: float) -> LiveSample | None:
        """Return a still-live sample by client sample_id (idempotent replay)."""
        with self._lock:
            self._purge_expired_locked(utcnow(), idle_timeout_seconds)
            return self._by_sample_id.get(sample_id)

    def add(
        self,
        *,
        drone_id: str,
        sample_id: str | None,
        recorded_at: datetime,
        lat: float | None,
        lon: float | None,
        altitude_m: float | None,
        heading_deg: float | None,
        speed_mps: float | None,
        vertical_speed_mps: float | None,
        battery_pct: float | None,
        satellites: int | None,
        fix_type: str | None,
        hdop: float | None,
        system_stats: dict[str, Any] | None,
        idle_timeout_seconds: float,
        received_at: datetime | None = None,
    ) -> tuple[LiveSample, bool]:
        """Store a sample in RAM. Returns (sample, created); created=False on replay."""
        now = received_at or utcnow()
        with self._lock:
            self._purge_expired_locked(now, idle_timeout_seconds, drone_id)
            if sample_id and sample_id in self._by_sample_id:
                return self._by_sample_id[sample_id], False

            sample = LiveSample(
                telemetry_id=self._next_id,
                drone_id=drone_id,
                sample_id=sample_id,
                recorded_at=recorded_at,
                lat=lat,
                lon=lon,
                altitude_m=altitude_m,
                heading_deg=heading_deg,
                speed_mps=speed_mps,
                vertical_speed_mps=vertical_speed_mps,
                battery_pct=battery_pct,
                satellites=satellites,
                fix_type=fix_type,
                hdop=hdop,
                system_stats=system_stats,
                received_at=now,
            )
            self._next_id += 1

            samples = self._by_drone.setdefault(drone_id, deque())
            samples.append(sample)
            while len(samples) > self._max_samples:
                evicted = samples.popleft()
                if evicted.sample_id:
                    self._by_sample_id.pop(evicted.sample_id, None)
            if sample_id:
                self._by_sample_id[sample_id] = sample
            return sample, True

    def latest(
        self, drone_id: str | None, idle_timeout_seconds: float
    ) -> LiveSample | None:
        """Newest live sample, or None when the drone(s) are offline."""
        with self._lock:
            self._purge_expired_locked(utcnow(), idle_timeout_seconds, drone_id)
            if drone_id:
                samples = list(self._by_drone.get(drone_id, ()))
            else:
                samples = [s for group in self._by_drone.values() for s in group]
            if not samples:
                return None
            return max(samples, key=lambda s: (s.recorded_at, s.telemetry_id))

    def history(
        self,
        *,
        drone_id: str | None,
        since: datetime | None,
        until: datetime | None,
        order: str,
        limit: int,
        offset: int,
        idle_timeout_seconds: float,
    ) -> tuple[list[LiveSample], int]:
        """Current live session's samples only; empty once the drone goes offline."""
        with self._lock:
            self._purge_expired_locked(utcnow(), idle_timeout_seconds, drone_id)
            if drone_id:
                samples = list(self._by_drone.get(drone_id, ()))
            else:
                samples = [s for group in self._by_drone.values() for s in group]
            if since is not None:
                samples = [s for s in samples if s.recorded_at >= since]
            if until is not None:
                samples = [s for s in samples if s.recorded_at <= until]
            samples.sort(
                key=lambda s: (s.recorded_at, s.telemetry_id),
                reverse=(order == "desc"),
            )
            total = len(samples)
            return samples[offset:offset + limit], total


# Process-wide singleton: one live session per drone, lost on restart.
live_telemetry = LiveTelemetryStore()
