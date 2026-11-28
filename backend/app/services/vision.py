"""Async multi-provider image identification (Gemini Flash primary, Groq fallback)."""

import base64
import json
import logging
import re
from collections.abc import Sequence
from typing import Any, Protocol

import httpx
from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.identification import Identification
from app.schemas.knowledge import Condition, KnowledgeBase

logger = logging.getLogger("wastevisor.vision")

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models"
GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions"
FAST_FAILOVER_STATUS_CODES = {401, 403, 429}
FENCE_PATTERN = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)

PROMPT = """Identify the household waste item in this image. Return exactly one JSON object with
these keys: item, material (array of strings), category, condition (working, damaged, dead, or
unknown), hazard_flags (array of strings), confidence (number from 0 to 1), and
needs_confirmation (boolean). Use a supported catalog item ID when recognizable; otherwise use
item='unknown', pick the closest supported category (or 'unknown'), condition='unknown',
confidence below 0.5, and needs_confirmation=true. Only include hazard_flags visibly supported
by the image (such as swollen_battery, damaged_battery, leaking, exposed_wires, mercury,
broken_glass, pharmaceutical, hot_liquid, contains_battery). Do not include markdown, commentary,
recommendations, or extra fields."""

GEMINI_RESPONSE_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "item": {"type": "STRING"},
        "material": {"type": "ARRAY", "items": {"type": "STRING"}},
        "category": {"type": "STRING"},
        "condition": {
            "type": "STRING",
            "enum": [c.value for c in Condition],
        },
        "hazard_flags": {"type": "ARRAY", "items": {"type": "STRING"}},
        "confidence": {"type": "NUMBER"},
        "needs_confirmation": {"type": "BOOLEAN"},
    },
    "required": [
        "item",
        "material",
        "category",
        "condition",
        "hazard_flags",
        "confidence",
        "needs_confirmation",
    ],
}

SUPPORTED_MEDIA_TYPES = {
    "image/jpeg": "jpeg",
    "image/png": "png",
    "image/webp": "webp",
}


class VisionProvider(Protocol):
    """Contract for an async vision model backend."""

    name: str

    async def identify_raw(self, image_bytes: bytes, content_type: str, prompt: str) -> str:
        """Send an image + prompt and return raw model text (expected JSON)."""


class GeminiVisionProvider:
    """Google Gemini Flash vision provider via REST API with native JSON schema."""

    name = "gemini"

    def __init__(self, api_key: str, model_id: str, client: httpx.AsyncClient) -> None:
        self._api_key = api_key
        self._model_id = model_id
        self._client = client

    async def identify_raw(self, image_bytes: bytes, content_type: str, prompt: str) -> str:
        encoded = base64.b64encode(image_bytes).decode("ascii")
        url = f"{GEMINI_API_BASE}/{self._model_id}:generateContent"
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": prompt},
                        {"inline_data": {"mime_type": content_type, "data": encoded}},
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.0,
                "maxOutputTokens": 500,
                "responseMimeType": "application/json",
                "responseSchema": GEMINI_RESPONSE_SCHEMA,
            },
        }
        response = await self._client.post(
            url,
            headers={"x-goog-api-key": self._api_key},
            json=payload,
        )
        response.raise_for_status()
        data: dict[str, Any] = response.json()
        parts: list[dict[str, Any]] = data["candidates"][0]["content"]["parts"]
        return str(next(part["text"] for part in parts if "text" in part))


class GroqVisionProvider:
    """Groq OpenAI-compatible vision fallback provider."""

    name = "groq"

    def __init__(self, api_key: str, model_id: str, client: httpx.AsyncClient) -> None:
        self._api_key = api_key
        self._model_id = model_id
        self._client = client

    async def identify_raw(self, image_bytes: bytes, content_type: str, prompt: str) -> str:
        encoded = base64.b64encode(image_bytes).decode("ascii")
        payload = {
            "model": self._model_id,
            "temperature": 0.0,
            "max_tokens": 500,
            "response_format": {"type": "json_object"},
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": prompt},
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:{content_type};base64,{encoded}"},
                        },
                    ],
                }
            ],
        }
        response = await self._client.post(
            GROQ_CHAT_COMPLETIONS_URL,
            headers={"Authorization": f"Bearer {self._api_key}"},
            json=payload,
        )
        response.raise_for_status()
        data: dict[str, Any] = response.json()
        content: str = data["choices"][0]["message"]["content"]
        return content


def build_vision_providers(
    settings: Settings,
    client: httpx.AsyncClient,
) -> list[VisionProvider]:
    """Assemble ordered vision providers: Gemini primary, Groq fallback."""
    providers: list[VisionProvider] = []
    if settings.gemini_api_key.strip() and settings.gemini_model_id.strip():
        providers.append(
            GeminiVisionProvider(
                api_key=settings.gemini_api_key.strip(),
                model_id=settings.gemini_model_id.strip(),
                client=client,
            )
        )
    if settings.groq_api_key.strip() and settings.groq_model_id.strip():
        providers.append(
            GroqVisionProvider(
                api_key=settings.groq_api_key.strip(),
                model_id=settings.groq_model_id.strip(),
                client=client,
            )
        )
    return providers


def safe_fallback() -> Identification:
    """Return conservative confirmation-required output if no provider succeeds."""
    return Identification(
        item="unknown",
        material=[],
        category="unknown",
        condition=Condition.UNKNOWN,
        hazard_flags=[],
        confidence=0.0,
        needs_confirmation=True,
        safe_guidance=(
            "WasteVisor could not identify this item with confidence. Keep it separate until "
            "its material and any hazards are confirmed."
        ),
    )


def _strip_markdown_fences(text: str) -> str:
    """Strip accidental markdown code fences around JSON responses."""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = FENCE_PATTERN.sub("", cleaned).strip()
    return cleaned


def _parse_model_text(text: str, knowledge: KnowledgeBase) -> Identification:
    """Parse strict JSON and normalize unknown/unsupported items safely."""
    raw = json.loads(_strip_markdown_fences(text))
    result = Identification.model_validate(raw)
    if result.item not in knowledge.items:
        result.item = "unknown"
        if result.category not in knowledge.category_fallbacks:
            result.category = "unknown"
        result.condition = Condition.UNKNOWN
        result.needs_confirmation = True
    if result.confidence < 0.5:
        result.needs_confirmation = True
        result.condition = Condition.UNKNOWN
    return result


def _build_prompt(knowledge: KnowledgeBase) -> str:
    items = ", ".join(knowledge.items)
    categories = ", ".join(knowledge.category_fallbacks)
    return f"{PROMPT}\nSupported item IDs: {items}.\nSupported categories: {categories}."


async def identify_image(
    image_bytes: bytes,
    content_type: str,
    knowledge: KnowledgeBase,
    *,
    providers: Sequence[VisionProvider],
    max_attempts_per_provider: int = 2,
) -> Identification:
    """Identify image via ordered providers with retry and fast failover; never raise."""
    if content_type not in SUPPORTED_MEDIA_TYPES:
        raise ValueError("Unsupported image type")
    if not providers:
        logger.info("No WasteVisor vision providers configured; returning safe fallback")
        return safe_fallback()

    prompt = _build_prompt(knowledge)
    for provider in providers:
        for attempt in range(max_attempts_per_provider):
            try:
                model_text = await provider.identify_raw(image_bytes, content_type, prompt)
                return _parse_model_text(model_text, knowledge)
            except httpx.HTTPStatusError as exc:
                status_code = exc.response.status_code
                logger.warning(
                    "Vision provider '%s' returned HTTP %s (attempt %s/%s)",
                    provider.name,
                    status_code,
                    attempt + 1,
                    max_attempts_per_provider,
                )
                if status_code in FAST_FAILOVER_STATUS_CODES:
                    break
            except (
                ValidationError,
                json.JSONDecodeError,
                KeyError,
                IndexError,
                StopIteration,
                TypeError,
            ) as exc:
                logger.warning(
                    "Vision provider '%s' returned invalid output (attempt %s/%s): %s",
                    provider.name,
                    attempt + 1,
                    max_attempts_per_provider,
                    type(exc).__name__,
                )
            except Exception as exc:
                logger.warning(
                    "Vision provider '%s' failed (attempt %s/%s): %s",
                    provider.name,
                    attempt + 1,
                    max_attempts_per_provider,
                    type(exc).__name__,
                )
    return safe_fallback()
