"""Typed schemas for authentication and guest session claiming."""

from pydantic import BaseModel, ConfigDict, Field


class ClaimSessionRequest(BaseModel):
    """Payload to atomically merge anonymous session actions into an authenticated account."""

    model_config = ConfigDict(extra="forbid")

    session_id: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]{1,64}$")


class ClaimSessionResponse(BaseModel):
    """Result of claiming an anonymous session."""

    model_config = ConfigDict(extra="forbid")

    claimed_count: int = Field(ge=0)
    user_id: str
    session_id: str
