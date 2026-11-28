"""Async multi-provider vision validation and failover tests."""

import asyncio
import json
import os
from pathlib import Path

import httpx
import pytest
from app.core.config import Settings
from app.data.loader import load_knowledge_base
from app.schemas.knowledge import Condition
from app.services.vision import (
    GeminiVisionProvider,
    GroqVisionProvider,
    build_vision_providers,
    identify_image,
)

KNOWLEDGE = load_knowledge_base()
VALID_RESULT = (
    '{"item":"old_smartphone","material":["glass","metal"],'
    '"category":"e_waste","condition":"working","hazard_flags":[],'
    '"confidence":0.91,"needs_confirmation":false}'
)


class FakeVisionProvider:
    """Return queued text responses or raise queued exceptions."""

    def __init__(self, name: str, outcomes: list[object]) -> None:
        self.name = name
        self.outcomes = outcomes
        self.calls: int = 0

    async def identify_raw(self, image_bytes: bytes, content_type: str, prompt: str) -> str:
        self.calls += 1
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return str(outcome)


def _http_status_error(status_code: int) -> httpx.HTTPStatusError:
    request = httpx.Request("POST", "https://example.invalid/vision")
    response = httpx.Response(status_code, request=request)
    return httpx.HTTPStatusError(f"HTTP {status_code}", request=request, response=response)


def test_valid_primary_json_is_schema_validated() -> None:
    primary = FakeVisionProvider("gemini", [VALID_RESULT])
    fallback = FakeVisionProvider("groq", [VALID_RESULT])

    result = asyncio.run(
        identify_image(b"img", "image/jpeg", KNOWLEDGE, providers=[primary, fallback])
    )

    assert result.item == "old_smartphone"
    assert result.condition == Condition.WORKING
    assert result.needs_confirmation is False
    assert primary.calls == 1
    assert fallback.calls == 0


def test_markdown_fenced_json_parses_cleanly() -> None:
    fenced = f"```json\n{VALID_RESULT}\n```"
    primary = FakeVisionProvider("gemini", [fenced])

    result = asyncio.run(identify_image(b"img", "image/jpeg", KNOWLEDGE, providers=[primary]))

    assert result.item == "old_smartphone"
    assert result.needs_confirmation is False


def test_unlisted_item_preserves_supported_category_for_fallback_rules() -> None:
    unlisted = (
        '{"item":"bluetooth_headphones","material":["plastic","metal"],'
        '"category":"e_waste","condition":"dead","hazard_flags":["contains_battery"],'
        '"confidence":0.85,"needs_confirmation":false}'
    )
    primary = FakeVisionProvider("gemini", [unlisted])

    result = asyncio.run(identify_image(b"img", "image/jpeg", KNOWLEDGE, providers=[primary]))

    assert result.item == "unknown"
    assert result.category == "e_waste"
    assert result.condition == Condition.UNKNOWN
    assert result.needs_confirmation is True


def test_primary_failure_fails_over_to_fallback_provider() -> None:
    primary = FakeVisionProvider("gemini", ["not json", "still not json"])
    fallback = FakeVisionProvider("groq", [VALID_RESULT])

    result = asyncio.run(
        identify_image(b"img", "image/jpeg", KNOWLEDGE, providers=[primary, fallback])
    )

    assert primary.calls == 2
    assert fallback.calls == 1
    assert result.item == "old_smartphone"


def test_rate_limit_triggers_immediate_failover_without_retry() -> None:
    primary = FakeVisionProvider("gemini", [_http_status_error(429)])
    fallback = FakeVisionProvider("groq", [VALID_RESULT])

    result = asyncio.run(
        identify_image(b"img", "image/jpeg", KNOWLEDGE, providers=[primary, fallback])
    )

    assert primary.calls == 1
    assert fallback.calls == 1
    assert result.item == "old_smartphone"


def test_all_providers_failing_returns_safe_fallback_without_leaking_secrets() -> None:
    primary = FakeVisionProvider(
        "gemini",
        [RuntimeError("secret-gemini-key"), RuntimeError("secret-gemini-key")],
    )
    fallback = FakeVisionProvider(
        "groq",
        [RuntimeError("secret-groq-key"), RuntimeError("secret-groq-key")],
    )

    result = asyncio.run(
        identify_image(b"img", "image/jpeg", KNOWLEDGE, providers=[primary, fallback])
    )

    serialized = str(result.model_dump())
    assert result.item == "unknown"
    assert result.needs_confirmation is True
    assert "secret-gemini-key" not in serialized
    assert "secret-groq-key" not in serialized


def test_no_providers_configured_returns_safe_fallback() -> None:
    result = asyncio.run(identify_image(b"img", "image/png", KNOWLEDGE, providers=[]))

    assert result.item == "unknown"
    assert result.needs_confirmation is True


def test_low_confidence_requires_confirmation() -> None:
    low_confidence = VALID_RESULT.replace('"confidence":0.91', '"confidence":0.2')
    primary = FakeVisionProvider("gemini", [low_confidence])

    result = asyncio.run(identify_image(b"img", "image/jpeg", KNOWLEDGE, providers=[primary]))

    assert result.needs_confirmation is True
    assert result.condition == Condition.UNKNOWN


def test_gemini_and_groq_http_providers_format_requests_correctly() -> None:
    seen_requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen_requests.append(request)
        if "generativelanguage.googleapis.com" in str(request.url):
            assert request.headers["x-goog-api-key"] == "gem-test"
            return httpx.Response(
                200,
                json={"candidates": [{"content": {"parts": [{"text": VALID_RESULT}]}}]},
            )
        assert request.headers["authorization"] == "Bearer groq-test"
        body = json.loads(request.content.decode("utf-8"))
        assert body["response_format"] == {"type": "json_object"}
        return httpx.Response(
            200,
            json={"choices": [{"message": {"content": VALID_RESULT}}]},
        )

    async def exercise() -> None:
        transport = httpx.MockTransport(handler)
        async with httpx.AsyncClient(transport=transport) as client:
            settings = Settings(
                _env_file=None,
                gemini_api_key="gem-test",
                groq_api_key="groq-test",
            )
            providers = build_vision_providers(settings, client)
            assert isinstance(providers[0], GeminiVisionProvider)
            assert isinstance(providers[1], GroqVisionProvider)
            assert await providers[0].identify_raw(b"img", "image/jpeg", "prompt") == VALID_RESULT
            assert await providers[1].identify_raw(b"img", "image/jpeg", "prompt") == VALID_RESULT

    asyncio.run(exercise())
    assert len(seen_requests) == 2


@pytest.mark.live
@pytest.mark.skipif(
    os.getenv("RUN_LIVE_TESTS") != "1"
    or not (os.getenv("GEMINI_API_KEY") or os.getenv("GROQ_API_KEY")),
    reason="Set RUN_LIVE_TESTS=1 and GEMINI_API_KEY or GROQ_API_KEY to enable live vision test.",
)
def test_live_vision_identification() -> None:
    """Optional live connectivity check against configured Gemini/Groq credentials."""
    from app.core.config import get_settings

    sample_path = Path(__file__).parents[1] / "samples" / "smartphone_working.jpg"

    async def run() -> None:
        settings = get_settings()
        async with httpx.AsyncClient(timeout=settings.vision_timeout_seconds) as client:
            providers = build_vision_providers(settings, client)
            result = await identify_image(
                sample_path.read_bytes(),
                "image/jpeg",
                KNOWLEDGE,
                providers=providers,
            )
            assert 0 <= result.confidence <= 1

    asyncio.run(run())
