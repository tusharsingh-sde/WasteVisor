"""Authentication endpoints for session claiming and user profile linking."""

from typing import Annotated, cast

from fastapi import APIRouter, Depends, Request

from app.core.auth import get_required_user_id
from app.schemas.auth import ClaimSessionRequest, ClaimSessionResponse
from app.schemas.errors import ErrorEnvelope
from app.services.history import HistoryStore

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/claim-session",
    response_model=ClaimSessionResponse,
    summary="Claim an anonymous guest session into the authenticated account",
    responses={
        400: {"model": ErrorEnvelope},
        401: {"model": ErrorEnvelope},
        422: {"model": ErrorEnvelope},
    },
)
def claim_session(
    body: ClaimSessionRequest,
    request: Request,
    user_id: Annotated[str, Depends(get_required_user_id)],
) -> ClaimSessionResponse:
    """Atomically merge all guest completed actions for session_id into user_id."""
    store = cast(HistoryStore, request.app.state.history_store)
    claimed_count = store.claim_session(session_id=body.session_id, user_id=user_id)
    return ClaimSessionResponse(
        claimed_count=claimed_count,
        user_id=user_id,
        session_id=body.session_id,
    )
