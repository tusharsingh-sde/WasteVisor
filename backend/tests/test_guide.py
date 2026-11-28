"""Tests for Groq-powered execution guide generation, caching, guardrails, and fallback."""

import asyncio
import json

from app.core.config import Settings
from app.data.loader import load_knowledge_base
from app.main import create_app
from app.schemas.knowledge import ActionType, Condition
from app.services.guide import GuideCache, generate_action_guide
from fastapi.testclient import TestClient

KNOWLEDGE = load_knowledge_base()

VALID_GROQ_GUIDE = json.dumps(
    {
        "preparation_checklist": [
            "Back up photos and sign out of Google/Apple ID.",
            "Remove SIM tray and microSD card.",
        ],
        "steps": [
            "Perform a full factory reset from device settings.",
            "Wipe the screen and frame clean before taking photos.",
            "List on OLX or Cashify with honest battery health details.",
        ],
        "helper_title": "Ready-to-Post OLX Listing",
        "helper_items": [
            "Include charger or bill to get 10-15% better offers.",
            "Meet in a public spot and verify UPI payment before handoff.",
        ],
        "copyable_text": (
            "For Sale: Working Smartphone in good condition. Factory reset. Area: [City]."
        ),
    }
)


class FakeGuideProvider:
    """Queued fake text provider for deterministic guide tests."""

    name = "groq"

    def __init__(self, outcomes: list[object]) -> None:
        self.outcomes = outcomes
        self.calls = 0

    async def generate_raw(self, system_prompt: str, user_prompt: str) -> str:
        self.calls += 1
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return str(outcome)


def test_groq_guide_returns_tailored_kit_and_caches_repeat_requests() -> None:
    provider = FakeGuideProvider([VALID_GROQ_GUIDE])
    cache = GuideCache()

    first = asyncio.run(
        generate_action_guide(
            item="old_smartphone",
            condition=Condition.WORKING,
            action_type=ActionType.RESALE,
            hazard_flags=[],
            category="e_waste",
            knowledge=KNOWLEDGE,
            provider=provider,
            cache=cache,
        )
    )
    second = asyncio.run(
        generate_action_guide(
            item="old_smartphone",
            condition=Condition.WORKING,
            action_type=ActionType.RESALE,
            hazard_flags=[],
            category="e_waste",
            knowledge=KNOWLEDGE,
            provider=provider,
            cache=cache,
        )
    )

    assert provider.calls == 1
    assert first.source == "groq"
    assert first.cached is False
    assert first.copyable_text is not None
    assert second.source == "groq"
    assert second.cached is True


def test_guide_falls_back_cleanly_on_provider_error_without_leaking_secrets() -> None:
    provider = FakeGuideProvider([RuntimeError("secret-groq-token-123")])

    result = asyncio.run(
        generate_action_guide(
            item="food_scraps",
            condition=Condition.DAMAGED,
            action_type=ActionType.COMPOST,
            hazard_flags=[],
            category="organic",
            knowledge=KNOWLEDGE,
            provider=provider,
        )
    )

    serialized = str(result.model_dump())
    assert result.source == "fallback"
    assert len(result.steps) >= 3
    assert result.helper_title
    assert "secret-groq-token-123" not in serialized


def test_guide_rejects_unsafe_action_when_active_hazard_present(tmp_path) -> None:
    settings = Settings(_env_file=None, db_path=str(tmp_path / "test.db"))
    with TestClient(create_app(settings)) as client:
        response = client.post(
            "/api/guide",
            json={
                "item": "old_smartphone",
                "condition": "working",
                "action_type": "resale",
                "hazard_flags": ["swollen_battery"],
                "category": "e_waste",
            },
        )
        assert response.status_code == 422

        safe_response = client.post(
            "/api/guide",
            json={
                "item": "old_smartphone",
                "condition": "working",
                "action_type": "authorized_disposal",
                "hazard_flags": ["swollen_battery"],
                "category": "e_waste",
            },
        )
        assert safe_response.status_code == 200
        body = safe_response.json()
        assert body["source"] == "fallback"
        assert body["safety_warning"] is not None
        assert body["maps_query"] == "authorized e-waste recycling center near me"


def test_guide_supports_unlisted_item_with_category_fallback(tmp_path) -> None:
    settings = Settings(_env_file=None, db_path=str(tmp_path / "test.db"))
    with TestClient(create_app(settings)) as client:
        response = client.post(
            "/api/guide",
            json={
                "item": "broken_earbuds",
                "condition": "dead",
                "action_type": "authorized_disposal",
                "hazard_flags": [],
                "category": "e_waste",
            },
        )
        assert response.status_code == 200
        assert response.json()["maps_query"] == "authorized e-waste recycling center near me"
