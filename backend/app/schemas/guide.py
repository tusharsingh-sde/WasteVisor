"""Typed schemas for item-specific execution guides and practical action kits."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.knowledge import ActionType, Condition


class GuideRequest(BaseModel):
    """Input payload for generating an item- and action-specific guide."""

    model_config = ConfigDict(extra="forbid")

    item: str = Field(min_length=1, max_length=100)
    condition: Condition
    action_type: ActionType
    hazard_flags: list[str] = Field(default_factory=list)
    category: str | None = None


class LLMGuidePayload(BaseModel):
    """Strict schema validated against raw Groq JSON output."""

    model_config = ConfigDict(extra="forbid")

    preparation_checklist: list[str] = Field(min_length=2, max_length=5)
    steps: list[str] = Field(min_length=3, max_length=6)
    helper_title: str = Field(min_length=3, max_length=80)
    helper_items: list[str] = Field(default_factory=list, max_length=5)
    copyable_text: str | None = Field(default=None, max_length=600)


class GuideResponse(BaseModel):
    """Public guide response combining deterministic safety with tailored steps."""

    model_config = ConfigDict(extra="forbid")

    item: str
    condition: Condition
    action_type: ActionType
    source: Literal["groq", "fallback"]
    cached: bool = False
    preparation_checklist: list[str]
    steps: list[str]
    helper_title: str
    helper_items: list[str]
    copyable_text: str | None = None
    maps_query: str | None = None
    safety_warning: str | None = None
