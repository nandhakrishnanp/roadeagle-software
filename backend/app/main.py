"""FastAPI application entry point."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import Base, engine
from .errors import install_error_handlers
from .routers import boxes, inspections, stats, telemetry
from .schemas import HealthOut
from .worker import start_worker, stop_worker

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.ensure_directories()
    Base.metadata.create_all(bind=engine)
    await start_worker()
    try:
        yield
    finally:
        await stop_worker()


app = FastAPI(
    title="RoadEagle API",
    description=(
        "Road-defect inspection ingestion, asynchronous Ollama verification, "
        "telemetry and dashboard statistics."
    ),
    version=settings.app_version,
    openapi_url="/api/v1/openapi.json",
    docs_url="/api/v1/docs",
    redoc_url=None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "OPTIONS"],
    allow_headers=["Content-Type", "X-API-Key"],
)

install_error_handlers(app)

app.include_router(inspections.router, prefix="/api/v1")
app.include_router(boxes.router, prefix="/api/v1")
app.include_router(stats.router, prefix="/api/v1")
app.include_router(telemetry.router, prefix="/api/v1")


@app.get("/health", response_model=HealthOut, tags=["health"])
def health() -> dict:
    return {"status": "ok", "version": settings.app_version}
