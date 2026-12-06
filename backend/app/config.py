"""Application settings loaded from environment / .env."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    drone_api_key: str = Field(min_length=1)
    dashboard_api_key: str = Field(min_length=1)

    database_url: str = "sqlite:///./data/roadeagle.db"
    upload_dir: Path = Path("./data/uploads")
    crop_dir: Path = Path("./data/crops")
    max_upload_mb: int = Field(default=20, ge=1)

    verifier_enabled: bool = True
    verdict_threshold: float = Field(default=0.50, ge=0.0, le=1.0)
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "d1"
    ollama_judge_path: str = "/v1/systemone"
    ollama_api_key: str = ""
    ollama_timeout_s: float = Field(default=60.0, gt=0)
    ollama_concurrency: int = Field(default=2, ge=1, le=8)
    ollama_retries: int = Field(default=1, ge=0, le=10)

    cors_origins: str = "http://localhost:5173"
    app_version: str = "1.0.0"

    telemetry_max_age_hours: float = Field(default=24.0, gt=0)
    telemetry_idle_timeout_minutes: float = Field(default=5.0, gt=0)

    @field_validator("ollama_base_url")
    @classmethod
    def _strip_base_url(cls, value: str) -> str:
        return value.rstrip("/")

    @field_validator("ollama_judge_path")
    @classmethod
    def _normalise_judge_path(cls, value: str) -> str:
        value = value.strip()
        return value if value.startswith("/") else f"/{value}"

    @property
    def cors_origin_list(self) -> list[str]:
        return [part.strip() for part in self.cors_origins.split(",") if part.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def idle_timeout_seconds(self) -> float:
        return self.telemetry_idle_timeout_minutes * 60.0

    def ensure_directories(self) -> None:
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        self.crop_dir.mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()  # type: ignore[call-arg]
    settings.ensure_directories()
    return settings
