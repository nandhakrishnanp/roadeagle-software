"""SQLAlchemy ORM models: inspections and boxes.

Telemetry is intentionally not a DB model — it is live-only, held in memory
by ``app/live_telemetry.py`` while a drone is online.
"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base, utcnow

# Detector class id -> canonical class name.
CLASS_NAMES: dict[int, str] = {
    0: "D00 longitudinal",
    1: "D10 transverse",
    2: "D20 alligator",
    3: "D40 pothole",
}
CLASS_NAME_TO_ID = {name: class_id for class_id, name in CLASS_NAMES.items()}

SEVERITY_BY_SCORE: dict[int, str] = {
    0: "none",
    1: "low",
    2: "medium",
    3: "high",
}
SEVERITY_SCORE_BY_LABEL = {label: score for score, label in SEVERITY_BY_SCORE.items()}

VERIFIER_TYPES = {"longitudinal", "transverse", "alligator", "pothole", "none"}
FIX_TYPES = {"none", "2d", "3d", "dgps", "rtk_float", "rtk_fixed"}


class Inspection(Base):
    __tablename__ = "inspections"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    client_ref: Mapped[str | None] = mapped_column(String(36), unique=True, nullable=True)
    image_path: Mapped[str] = mapped_column(String(512), nullable=False)
    image_width: Mapped[int] = mapped_column(Integer, nullable=False)
    image_height: Mapped[int] = mapped_column(Integer, nullable=False)
    image_kind: Mapped[str] = mapped_column(String(16), nullable=False)

    captured_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    lon: Mapped[float | None] = mapped_column(Float, nullable=True)
    altitude_m: Mapped[float | None] = mapped_column(Float, nullable=True)
    heading_deg: Mapped[float | None] = mapped_column(Float, nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    verification_status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="pending"
    )
    verification_started_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    verification_completed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)

    boxes: Mapped[list["Box"]] = relationship(
        back_populates="inspection",
        cascade="all, delete-orphan",
        order_by="Box.id",
    )

    __table_args__ = (
        Index("ix_inspections_status_created", "verification_status", "created_at"),
        Index("ix_inspections_created", "created_at"),
    )


class Box(Base):
    __tablename__ = "boxes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    inspection_id: Mapped[int] = mapped_column(
        ForeignKey("inspections.id", ondelete="CASCADE"), nullable=False, index=True
    )

    class_id: Mapped[int] = mapped_column(Integer, nullable=False)
    class_name: Mapped[str] = mapped_column(String(32), nullable=False)
    x1: Mapped[float] = mapped_column(Float, nullable=False)
    y1: Mapped[float] = mapped_column(Float, nullable=False)
    x2: Mapped[float] = mapped_column(Float, nullable=False)
    y2: Mapped[float] = mapped_column(Float, nullable=False)
    confidence: Mapped[float] = mapped_column(Float, nullable=False)

    verification_status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="pending"
    )
    verifier_p_yes: Mapped[float | None] = mapped_column(Float, nullable=True)
    verifier_type: Mapped[str | None] = mapped_column(String(24), nullable=True)
    verdict: Mapped[str] = mapped_column(String(16), nullable=False, default="unverified")
    severity_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    severity_label: Mapped[str | None] = mapped_column(String(16), nullable=True)
    verifier_model: Mapped[str | None] = mapped_column(String(128), nullable=True)
    verifier_latency_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    verifier_error: Mapped[str | None] = mapped_column(String(200), nullable=True)
    crop_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=utcnow)

    inspection: Mapped[Inspection] = relationship(back_populates="boxes")

    __table_args__ = (
        Index("ix_boxes_verdict", "verdict"),
        Index("ix_boxes_severity", "severity_label"),
        Index("ix_boxes_class", "class_id"),
    )
