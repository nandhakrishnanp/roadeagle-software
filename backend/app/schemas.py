"""Pydantic v2 request and response schemas."""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .models import CLASS_NAMES, SEVERITY_BY_SCORE

ImageKind = Literal["defect", "intact"]
VerificationStatus = Literal["pending", "processing", "completed", "partial", "failed"]
BoxVerificationStatus = Literal["pending", "completed", "failed"]
Verdict = Literal["confirmed", "rejected", "unverified"]
SeverityLabel = Literal["none", "low", "medium", "high"]
FixType = Literal["none", "2d", "3d", "dgps", "rtk_float", "rtk_fixed"]


# --------------------------------------------------------------------------- #
# Input schemas
# --------------------------------------------------------------------------- #


class LocationIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)
    altitude_m: float | None = Field(default=None, ge=0)
    heading_deg: float | None = Field(default=None, ge=0, le=360)


class BoxIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    class_id: int = Field(ge=0, le=3)
    class_name: str = Field(min_length=1, max_length=32)
    box_xyxy: list[float] = Field(min_length=4, max_length=4)
    confidence: float = Field(ge=0, le=1)

    @field_validator("box_xyxy")
    @classmethod
    def _validate_box(cls, value: list[float]) -> list[float]:
        if not all(math.isfinite(v) for v in value):
            raise ValueError("coordinates must be finite numbers")
        x1, y1, x2, y2 = value
        if not (x1 < x2 and y1 < y2):
            raise ValueError("box_xyxy must satisfy x1 < x2 and y1 < y2")
        return value

    @model_validator(mode="after")
    def _validate_class(self) -> "BoxIn":
        expected = CLASS_NAMES.get(self.class_id)
        if expected != self.class_name:
            raise ValueError(
                f"class_name must be '{expected}' for class_id {self.class_id}"
            )
        return self


class InspectionPayload(BaseModel):
    model_config = ConfigDict(extra="forbid")

    client_ref: UUID | None = None
    captured_at: datetime | None = None
    image_kind: ImageKind
    verify: bool = True
    location: LocationIn | None = None
    notes: str | None = Field(default=None, max_length=2000)
    boxes: list[BoxIn] = Field(min_length=0, max_length=500)

    @field_validator("captured_at")
    @classmethod
    def _not_future(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        limit = datetime.now(timezone.utc) + timedelta(minutes=5)
        if value > limit:
            raise ValueError("captured_at must not be in the future by more than 5 minutes")
        return value


class SystemStats(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cpu_percent: float | None = Field(default=None, ge=0, le=100)
    cpu_per_core: list[float] | None = Field(default=None, max_length=16)
    cpu_temp_c: float | None = Field(default=None, ge=-40, le=150)
    memory_percent: float | None = Field(default=None, ge=0, le=100)
    memory_used_mb: float | None = Field(default=None, ge=0)
    memory_total_mb: float | None = Field(default=None, ge=0)
    disk_percent: float | None = Field(default=None, ge=0, le=100)
    load_avg: list[float] | None = Field(default=None, min_length=3, max_length=3)
    uptime_s: int | None = Field(default=None, ge=0)
    throttled: bool | None = None
    throttle_flags: str | None = None

    @field_validator("cpu_per_core")
    @classmethod
    def _cores_in_range(cls, value: list[float] | None) -> list[float] | None:
        if value is not None and any(not (0 <= v <= 100) for v in value):
            raise ValueError("cpu_per_core values must be between 0 and 100")
        return value

    @field_validator("load_avg")
    @classmethod
    def _load_non_negative(cls, value: list[float] | None) -> list[float] | None:
        if value is not None and any(v < 0 for v in value):
            raise ValueError("load_avg values must be >= 0")
        return value


class TelemetryIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    drone_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    sample_id: UUID | None = None
    recorded_at: datetime
    lat: float | None = Field(default=None, ge=-90, le=90)
    lon: float | None = Field(default=None, ge=-180, le=180)
    altitude_m: float | None = Field(default=None, ge=0)
    heading_deg: float | None = Field(default=None, ge=0, le=360)
    speed_mps: float | None = Field(default=None, ge=0)
    vertical_speed_mps: float | None = None
    battery_pct: float | None = Field(default=None, ge=0, le=100)
    satellites: int | None = Field(default=None, ge=0, le=100)
    fix_type: FixType | None = None
    hdop: float | None = Field(default=None, ge=0)
    system: SystemStats | None = None

    @model_validator(mode="after")
    def _checks(self) -> "TelemetryIn":
        if (self.lat is None) != (self.lon is None):
            raise ValueError("lat and lon must be supplied together")
        if self.heading_deg == 360:
            self.heading_deg = 0.0
        if self.recorded_at.tzinfo is None:
            self.recorded_at = self.recorded_at.replace(tzinfo=timezone.utc)
        return self


class BoxUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    verdict: Verdict | None = None
    severity_score: Literal[0, 1, 2, 3] | None = None
    severity_label: SeverityLabel | None = None

    @model_validator(mode="after")
    def _validate(self) -> "BoxUpdate":
        supplied = self.model_fields_set
        if not supplied:
            raise ValueError("at least one field must be supplied")

        severity_fields = {"severity_score", "severity_label"} & supplied
        if severity_fields and not {"severity_score", "severity_label"} <= supplied:
            raise ValueError("severity_score and severity_label must be supplied together")

        if "severity_score" in supplied and "severity_label" in supplied:
            if self.severity_score is None and self.severity_label is None:
                pass
            elif self.severity_score is None or self.severity_label is None:
                raise ValueError("severity_score and severity_label must both be set or both null")
            elif SEVERITY_BY_SCORE[self.severity_score] != self.severity_label:
                raise ValueError("severity_label does not match severity_score")
        return self


# --------------------------------------------------------------------------- #
# Response schemas
# --------------------------------------------------------------------------- #


class LocationOut(BaseModel):
    lat: float | None
    lon: float | None
    altitude_m: float | None
    heading_deg: float | None


class BoxOut(BaseModel):
    box_id: int
    class_id: int
    class_name: str
    box_xyxy: list[float]
    confidence: float
    verification_status: str
    verifier_p_yes: float | None
    verifier_type: str | None
    verdict: str
    severity_score: int | None
    severity_label: str | None
    verifier_model: str | None
    verifier_latency_ms: int | None
    verifier_error: str | None
    crop_path: str | None
    crop_url: str


class InspectionSummaryOut(BaseModel):
    inspection_id: int
    client_ref: str | None
    image_url: str
    image_kind: str
    verification_status: str
    captured_at: str | None
    location: LocationOut
    classes: list[str] = []
    box_count: int
    verified_count: int
    failed_count: int
    confirmed_count: int
    severity_max: str | None
    created_at: str


class InspectionDetailOut(BaseModel):
    inspection_id: int
    client_ref: str | None
    image_url: str
    image_width: int
    image_height: int
    image_kind: str
    captured_at: str | None
    location: LocationOut
    notes: str | None
    verification_status: str
    verification_started_at: str | None
    verification_completed_at: str | None
    created_at: str
    boxes: list[BoxOut]


class InspectionPage(BaseModel):
    items: list[InspectionSummaryOut]
    total: int
    limit: int
    offset: int


class InspectionCreateOut(BaseModel):
    inspection_id: int
    client_ref: str | None
    image_url: str
    verification_status: str
    status_url: str
    box_count: int


class InspectionStatusOut(BaseModel):
    inspection_id: int
    verification_status: str
    total_boxes: int
    verified: int
    failed: int
    started_at: str | None
    completed_at: str | None


class VerifyQueuedOut(BaseModel):
    inspection_id: int
    verification_status: str
    status_url: str


class TelemetryOut(BaseModel):
    telemetry_id: int
    drone_id: str
    sample_id: str | None = None
    recorded_at: str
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
    system: dict[str, Any] | None
    received_at: str


class TelemetryLatestOut(TelemetryOut):
    age_seconds: float
    active: bool
    idle_seconds: float


class TelemetryPage(BaseModel):
    items: list[TelemetryOut]
    total: int
    limit: int
    offset: int


class StatsOut(BaseModel):
    inspections: int
    boxes: int
    images_with_location: int
    by_verification_status: dict[str, int]
    by_verdict: dict[str, int]
    by_class: dict[str, int]
    by_severity: dict[str, int]
    by_image_kind: dict[str, int]


class HealthOut(BaseModel):
    status: str
    version: str


class ErrorDetail(BaseModel):
    code: str
    message: str
    errors: list[dict[str, str]] | None = None


class ErrorResponse(BaseModel):
    detail: ErrorDetail


__all__ = [
    "BoxIn",
    "BoxOut",
    "BoxUpdate",
    "ErrorResponse",
    "HealthOut",
    "InspectionCreateOut",
    "InspectionDetailOut",
    "InspectionPage",
    "InspectionPayload",
    "InspectionStatusOut",
    "InspectionSummaryOut",
    "LocationIn",
    "LocationOut",
    "StatsOut",
    "SystemStats",
    "TelemetryIn",
    "TelemetryLatestOut",
    "TelemetryOut",
    "TelemetryPage",
    "VerifyQueuedOut",
]
