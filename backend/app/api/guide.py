"""Execution guide endpoint powered by Groq with deterministic guardrails."""

from typing import cast

from fastapi import APIRouter, HTTPException, Request

from app.schemas.errors import ErrorEnvelope
from app.schemas.guide import GuideRequest, GuideResponse
from app.services.guide import GuideCache, GuideProvider, generate_action_guide

router = APIRouter(tags=["guide"])


@router.post(
    "/guide",
    response_model=GuideResponse,
    summary="Generate an item-specific step-by-step execution guide and action kit",
    responses={422: {"model": ErrorEnvelope}},
)
async def get_action_guide(body: GuideRequest, request: Request) -> GuideResponse:
    """Return a Groq-tailored guide for an eligible action, with deterministic fallback."""
    try:
        provider = cast(GuideProvider | None, request.app.state.guide_provider)
        cache = cast(GuideCache, request.app.state.guide_cache)
        return await generate_action_guide(
            item=body.item,
            condition=body.condition,
            action_type=body.action_type,
            hazard_flags=body.hazard_flags,
            category=body.category,
            knowledge=request.app.state.knowledge_base,
            provider=provider,
            cache=cache,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
