"""Health endpoint."""

from fastapi import APIRouter, Request

from app.schemas.health import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse, summary="Check WasteVisor backend status")
def health_check(request: Request) -> HealthResponse:
    """Report app status and configured capabilities without exposing credentials."""
    settings = request.app.state.settings
    storage = (
        "postgresql"
        if settings.database_url.startswith(("postgres://", "postgresql://", "postgresql+"))
        else "sqlite"
    )
    return HealthResponse(
        status="ok",
        demo_mode=settings.demo_mode,
        model_available=settings.has_vision_provider,
        storage=storage,
    )
