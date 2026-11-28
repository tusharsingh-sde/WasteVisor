"""WasteVisor FastAPI application factory."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.auth import router as auth_router
from app.api.demo import router as demo_router
from app.api.guide import router as guide_router
from app.api.health import router as health_router
from app.api.identify import router as identify_router
from app.api.items import router as items_router
from app.api.recommend import router as recommend_router
from app.api.tracking import router as tracking_router
from app.core.config import Settings, get_settings
from app.data.demo import SAMPLES_DIRECTORY, load_demo_fixtures
from app.data.loader import load_startup_data
from app.schemas.errors import ErrorDetail, ErrorEnvelope
from app.services.guide import GuideCache, build_guide_provider
from app.services.history import HistoryStore
from app.services.vision import build_vision_providers

logger = logging.getLogger("wastevisor")


def create_app(settings_override: Settings | None = None) -> FastAPI:
    """Build the API with WasteVisor metadata, CORS, and consistent error handlers."""
    settings = settings_override or get_settings()

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        application.state.knowledge_base, application.state.impact_factors = load_startup_data()
        application.state.demo_fixtures = load_demo_fixtures()
        database_url = settings.database_url
        if not database_url:
            database_url = f"sqlite:///{Path(settings.db_path).as_posix()}"
        application.state.history_store = HistoryStore(database_url)
        async with httpx.AsyncClient(timeout=settings.vision_timeout_seconds) as vision_http_client:
            application.state.vision_providers = build_vision_providers(
                settings,
                vision_http_client,
            )
            application.state.guide_provider = build_guide_provider(settings, vision_http_client)
            application.state.guide_cache = GuideCache()
            yield

    application = FastAPI(
        title="WasteVisor API",
        summary="WasteVisor household waste-management advisor API",
        description=(
            "Know Before You Throw. Identify household waste and recommend its best next action."
        ),
        version="0.1.0",
        lifespan=lifespan,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization", "X-Session-Id"],
    )
    application.state.settings = settings
    application.mount(
        "/samples",
        StaticFiles(directory=str(SAMPLES_DIRECTORY)),
        name="demo-samples",
    )

    @application.exception_handler(StarletteHTTPException)
    async def http_error_handler(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = {
            400: "bad_request",
            401: "unauthorized",
            404: "not_found",
            413: "payload_too_large",
            422: "validation_error",
            503: "service_unavailable",
        }.get(exc.status_code, "request_error")
        message = (
            exc.detail if isinstance(exc.detail, str) else "The request could not be completed."
        )
        payload = ErrorEnvelope(error=ErrorDetail(code=code, message=message))
        return JSONResponse(status_code=exc.status_code, content=payload.model_dump())

    @application.exception_handler(RequestValidationError)
    async def validation_error_handler(
        _request: Request, _exc: RequestValidationError
    ) -> JSONResponse:
        payload = ErrorEnvelope(
            error=ErrorDetail(
                code="validation_error",
                message="The request did not match the API schema.",
            )
        )
        return JSONResponse(status_code=422, content=payload.model_dump())

    @application.exception_handler(Exception)
    async def unexpected_error_handler(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled WasteVisor API error", exc_info=exc)
        payload = ErrorEnvelope(
            error=ErrorDetail(
                code="internal_error",
                message="WasteVisor could not complete the request.",
            )
        )
        return JSONResponse(status_code=500, content=payload.model_dump())

    application.include_router(health_router, prefix="/api")
    application.include_router(demo_router, prefix="/api")
    application.include_router(identify_router, prefix="/api")
    application.include_router(recommend_router, prefix="/api")
    application.include_router(guide_router, prefix="/api")
    application.include_router(items_router, prefix="/api")
    application.include_router(tracking_router, prefix="/api")
    application.include_router(auth_router, prefix="/api")
    return application


app = create_app()
