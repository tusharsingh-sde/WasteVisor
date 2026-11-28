"""Completed-action, history, and impact endpoints scoped by anonymous session."""

import re
from typing import Annotated, cast

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response

from app.core.auth import get_optional_user_id
from app.schemas.errors import ErrorEnvelope
from app.schemas.history import (
    CompleteActionRequest,
    CompleteActionResponse,
    HistoryResponse,
    ImpactResponse,
)
from app.services.history import DEFAULT_SESSION_ID, HistoryStore

router = APIRouter(tags=["tracking"])

SESSION_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,64}$")


def get_session_id(
    x_session_id: Annotated[str | None, Header(alias="X-Session-Id")] = None,
) -> str:
    """Validate optional anonymous session header; fall back to default session."""
    if x_session_id is None:
        return DEFAULT_SESSION_ID
    cleaned = x_session_id.strip()
    if not cleaned:
        return DEFAULT_SESSION_ID
    if not SESSION_ID_PATTERN.fullmatch(cleaned):
        raise HTTPException(
            status_code=400,
            detail="X-Session-Id must be 1-64 characters using letters, numbers, '-' or '_'.",
        )
    return cleaned


SessionId = Annotated[str, Depends(get_session_id)]


@router.post(
    "/actions/complete",
    response_model=CompleteActionResponse,
    status_code=201,
    summary="Record a completed action",
    responses={
        400: {"model": ErrorEnvelope},
        404: {"model": ErrorEnvelope},
        422: {"model": ErrorEnvelope},
    },
)
def complete_action(
    body: CompleteActionRequest,
    request: Request,
    session_id: SessionId,
    user_id: Annotated[str | None, Depends(get_optional_user_id)] = None,
) -> CompleteActionResponse:
    """Persist an eligible action for this session/user and return updated estimate totals."""
    knowledge = request.app.state.knowledge_base
    if body.item not in knowledge.items:
        raise HTTPException(status_code=404, detail="The requested item is not supported.")
    try:
        store = cast(HistoryStore, request.app.state.history_store)
        return store.complete(
            item=body.item,
            condition=body.condition,
            action_type=body.action_type,
            completed_at=body.completed_at,
            recovered_value_inr=body.recovered_value_inr,
            knowledge=knowledge,
            factors=request.app.state.impact_factors,
            hazard_flags=body.hazard_flags,
            session_id=session_id,
            user_id=user_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get(
    "/history",
    response_model=HistoryResponse,
    summary="List completed actions",
    responses={400: {"model": ErrorEnvelope}, 422: {"model": ErrorEnvelope}},
)
def list_history(
    request: Request,
    session_id: SessionId,
    user_id: Annotated[str | None, Depends(get_optional_user_id)] = None,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> HistoryResponse:
    """Return completed actions for this session or user ordered from newest to oldest."""
    store = cast(HistoryStore, request.app.state.history_store)
    return store.list_history(
        limit=limit, offset=offset, session_id=session_id, user_id=user_id
    )


@router.delete(
    "/history/{action_id}",
    status_code=204,
    summary="Delete a completed action from this session",
    responses={400: {"model": ErrorEnvelope}, 404: {"model": ErrorEnvelope}},
)
def delete_history_entry(
    action_id: str,
    request: Request,
    session_id: SessionId,
    user_id: Annotated[str | None, Depends(get_optional_user_id)] = None,
) -> Response:
    """Delete one completed action owned by the requesting session or user."""
    store = cast(HistoryStore, request.app.state.history_store)
    deleted = store.delete_entry(
        action_id=action_id, session_id=session_id, user_id=user_id
    )
    if not deleted:
        raise HTTPException(
            status_code=404,
            detail="The requested history entry was not found.",
        )
    return Response(status_code=204)


@router.get(
    "/impact",
    response_model=ImpactResponse,
    summary="Get estimated impact totals",
    responses={400: {"model": ErrorEnvelope}},
)
def get_impact(
    request: Request,
    session_id: SessionId,
    user_id: Annotated[str | None, Depends(get_optional_user_id)] = None,
) -> ImpactResponse:
    """Aggregate all estimated metrics from persisted completed actions for this session or user."""
    store = cast(HistoryStore, request.app.state.history_store)
    totals = store.get_totals(session_id=session_id, user_id=user_id)
    return ImpactResponse(
        **totals.model_dump(),
        basis=(
            "Totals are estimates calculated from documented WasteVisor factors "
            "and completed actions."
        ),
    )
