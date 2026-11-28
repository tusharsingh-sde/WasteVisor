"""Groq-powered item-specific guide generator with deterministic guardrails and fallback."""

import json
import logging
import re
from collections import OrderedDict
from typing import Any, Protocol

import httpx
from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.guide import GuideResponse, LLMGuidePayload
from app.schemas.knowledge import ActionType, Condition, KnowledgeBase
from app.services.ranking import (
    ACTION_COPY,
    ACTIVE_HAZARD_ACTIONS,
    HAZARD_SEVERITY_ORDER,
    HAZARD_WARNINGS,
    resolve_action_rules,
)

logger = logging.getLogger("wastevisor.guide")

GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions"
FENCE_PATTERN = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)

GUIDE_SYSTEM_PROMPT = """You are WasteVisor's practical household waste execution assistant for
Indian households. Return ONLY one valid JSON object with these exact keys:
- preparation_checklist: array of 2-4 concise, concrete prep tasks before acting
- steps: array of 3-5 specific, actionable steps tailored to the exact item and condition
- helper_title: short title (3-6 words) for the practical Action Kit block
- helper_items: array of 2-4 crisp practical tips (questions for a repair shop, compost wet/dry
  ratio & odor fixes, packing tips, or pricing cues)
- copyable_text: ONLY for 'resale' or 'donate_refurbish', a ready-to-post 2-4 line OLX /
  WhatsApp listing with honest condition notes and placeholders like [Model/Brand] and [City].
  For all other actions, set copyable_text to null.

Strict rules:
- Never contradict safety warnings or suggest unsafe handling (never charge/puncture swollen
  batteries, never flush medicines, never pour cooking oil down drains, never touch broken glass
  or leaking chemicals bare-handed).
- Never invent specific local business names, phone numbers, or fake street addresses.
- Keep language plain, direct, and practical. No emojis, no markdown, no extra keys."""

FALLBACK_HELPERS: dict[ActionType, tuple[str, list[str], str | None]] = {
    ActionType.RESALE: (
        "Ready-to-Post Listing Template",
        [
            "Mention exact model, age, and any visible scratches upfront to avoid haggling.",
            "Include original charger or box if available to improve resale value.",
        ],
        "For Sale: [Item Name / Brand] — Condition: [Working/Minor Wear]. "
        "Fully reset and ready for pickup in [Your Area]. DM for price and details.",
    ),
    ActionType.REPAIR: (
        "Questions to Ask the Technician",
        [
            "Ask for an upfront diagnosis fee and written repair estimate before leaving it.",
            "Check whether replacement parts carry any short-term warranty.",
            "Compare total repair cost against buying a refurbished replacement.",
        ],
        None,
    ),
    ActionType.COMPOST: (
        "Quick Ratio & Odor Fix",
        [
            "Aim for 1 part wet kitchen scraps to 2 parts dry browns (cocopeat or dry leaves).",
            "If the bin smells sour, mix in extra dry browns and aerate thoroughly.",
            "Avoid cooked oily food, meat, and dairy in home composters.",
        ],
        None,
    ),
    ActionType.DONATE_REFURBISH: (
        "Donation Readiness Note",
        [
            "Confirm the center accepts this item type before traveling.",
            "Pack cords, chargers, or matching pieces together in one labeled bag.",
        ],
        "Available to Donate: [Item Name] in [Usable/Clean] condition. "
        "Available for pickup in [Your Area].",
    ),
    ActionType.REUSE: (
        "Practical Reuse Check",
        [
            "Check for food-safety or structural cracks before reusing containers.",
            "Label repurposed containers clearly so contents are never confused.",
        ],
        None,
    ),
    ActionType.RECYCLING: (
        "Dry-Waste Handoff Tips",
        [
            "Keep recyclables clean and completely dry so the batch is not rejected.",
            "Bundle paper, cardboard, and plastics separately for faster sorting.",
        ],
        None,
    ),
    ActionType.AUTHORIZED_DISPOSAL: (
        "Safe E-Waste Handoff Checklist",
        [
            "Do not open casings or pry out internal batteries at home.",
            "Ask the drop-off counter or brand store for a basic receipt if available.",
        ],
        None,
    ),
    ActionType.HAZARDOUS_COLLECTION: (
        "Hazard Isolation Rules",
        [
            "Use non-conductive tape on exposed battery terminals before packing.",
            "Keep inside a rigid, labeled box away from heat, children, and pets.",
        ],
        None,
    ),
    ActionType.USED_COOKING_OIL_COLLECTION: (
        "Oil Storage Tip",
        [
            "Reuse one dedicated plastic bottle to top up cooled oil until full.",
            "Keep capped tightly and away from stove heat until handoff.",
        ],
        None,
    ),
    ActionType.MEDICINE_TAKEBACK: (
        "Safe Medicine Return Tips",
        [
            "Keep tablets inside original blister packs so pharmacists can identify them.",
            "Black out personal name or phone number on outer prescription labels.",
        ],
        None,
    ),
}


class GuideProvider(Protocol):
    """Contract for an async text model generating structured execution guides."""

    name: str

    async def generate_raw(self, system_prompt: str, user_prompt: str) -> str:
        """Send prompts and return raw model text (expected JSON)."""


class GroqGuideProvider:
    """Fast Groq text provider for tailored Step 4 execution guides."""

    name = "groq"

    def __init__(
        self,
        api_key: str,
        model_id: str,
        client: httpx.AsyncClient,
        timeout_seconds: float = 8.0,
    ) -> None:
        self._api_key = api_key
        self._model_id = model_id
        self._client = client
        self._timeout_seconds = timeout_seconds

    async def generate_raw(self, system_prompt: str, user_prompt: str) -> str:
        payload = {
            "model": self._model_id,
            "temperature": 0.2,
            "max_tokens": 700,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        response = await self._client.post(
            GROQ_CHAT_COMPLETIONS_URL,
            headers={"Authorization": f"Bearer {self._api_key}"},
            json=payload,
            timeout=self._timeout_seconds,
        )
        response.raise_for_status()
        data: dict[str, Any] = response.json()
        content: str = data["choices"][0]["message"]["content"]
        return content


class GuideCache:
    """Bounded in-memory LRU cache for successful LLM-generated guides."""

    def __init__(self, max_size: int = 256) -> None:
        self._max_size = max_size
        self._store: OrderedDict[tuple[str, str, str, tuple[str, ...], str], GuideResponse] = (
            OrderedDict()
        )

    @staticmethod
    def make_key(
        item: str,
        condition: Condition,
        action_type: ActionType,
        hazard_flags: list[str],
        category: str | None,
    ) -> tuple[str, str, str, tuple[str, ...], str]:
        return (
            item,
            condition.value,
            action_type.value,
            tuple(sorted(set(hazard_flags))),
            category or "",
        )

    def get(
        self,
        key: tuple[str, str, str, tuple[str, ...], str],
    ) -> GuideResponse | None:
        hit = self._store.get(key)
        if hit is None:
            return None
        self._store.move_to_end(key)
        return hit.model_copy(update={"cached": True})

    def put(
        self,
        key: tuple[str, str, str, tuple[str, ...], str],
        value: GuideResponse,
    ) -> None:
        self._store[key] = value.model_copy(update={"cached": False})
        self._store.move_to_end(key)
        while len(self._store) > self._max_size:
            self._store.popitem(last=False)


def build_guide_provider(
    settings: Settings,
    client: httpx.AsyncClient,
) -> GuideProvider | None:
    """Create the Groq guide provider when credentials are configured."""
    if settings.groq_api_key.strip() and settings.groq_guide_model_id.strip():
        return GroqGuideProvider(
            api_key=settings.groq_api_key.strip(),
            model_id=settings.groq_guide_model_id.strip(),
            client=client,
            timeout_seconds=settings.guide_timeout_seconds,
        )
    return None


def build_maps_query(action_type: ActionType, item_label: str) -> str | None:
    """Return a deterministic Google Maps search query when a physical drop-off helps."""
    queries: dict[ActionType, str | None] = {
        ActionType.AUTHORIZED_DISPOSAL: "authorized e-waste recycling center near me",
        ActionType.HAZARDOUS_COLLECTION: "hazardous waste battery disposal center near me",
        ActionType.MEDICINE_TAKEBACK: "pharmacy near me",
        ActionType.REPAIR: f"{item_label} repair shop near me",
        ActionType.RECYCLING: "kabadiwala scrap recycling center near me",
        ActionType.DONATE_REFURBISH: "NGO charity donation center near me",
        ActionType.USED_COOKING_OIL_COLLECTION: "used cooking oil recycling collection near me",
        ActionType.RESALE: None,
        ActionType.REUSE: None,
        ActionType.COMPOST: None,
    }
    return queries.get(action_type)


def _resolve_safety_warning(hazard_flags: list[str]) -> str | None:
    hazards = set(hazard_flags)
    active = [flag for flag in HAZARD_SEVERITY_ORDER if flag in hazards]
    warnings = [HAZARD_WARNINGS[flag] for flag in active if flag in HAZARD_WARNINGS]
    return " ".join(warnings) if warnings else None


def validate_guide_eligibility(
    item: str,
    condition: Condition,
    action_type: ActionType,
    knowledge: KnowledgeBase,
    hazard_flags: list[str],
    category: str | None,
) -> None:
    """Ensure the requested action is permitted by WasteVisor's deterministic policy."""
    if item in knowledge.items:
        rules, _ = resolve_action_rules(item, condition, knowledge, hazard_flags)
        if action_type not in {rule.action for rule in rules}:
            raise ValueError(
                "The selected action is not eligible for this item, condition, and hazard state."
            )
        return

    hazards = set(hazard_flags)
    active_hazards = [flag for flag in HAZARD_SEVERITY_ORDER if flag in hazards]
    if active_hazards:
        required_action = ACTIVE_HAZARD_ACTIONS[active_hazards[0]]
        if action_type != required_action:
            raise ValueError("Active hazard detected; only the safe override action is permitted.")
        return

    fallback_rule_set = knowledge.category_fallbacks.get(category or "")
    if not fallback_rule_set:
        raise ValueError("Item is not in the catalog and has no supported category fallback.")
    eligible = {rule.action for rule in knowledge.rule_sets[fallback_rule_set]}
    if action_type not in eligible:
        raise ValueError("The selected action is not eligible for this category fallback.")


def _build_fallback_guide(
    item: str,
    condition: Condition,
    action_type: ActionType,
    item_label: str,
    safety_warning: str | None,
) -> GuideResponse:
    steps, checklist = ACTION_COPY[action_type]
    helper_title, helper_items, copyable = FALLBACK_HELPERS[action_type]
    return GuideResponse(
        item=item,
        condition=condition,
        action_type=action_type,
        source="fallback",
        cached=False,
        preparation_checklist=list(checklist),
        steps=list(steps),
        helper_title=helper_title,
        helper_items=list(helper_items),
        copyable_text=copyable,
        maps_query=build_maps_query(action_type, item_label),
        safety_warning=safety_warning,
    )


def _strip_fences(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = FENCE_PATTERN.sub("", cleaned).strip()
    return cleaned


async def generate_action_guide(
    *,
    item: str,
    condition: Condition,
    action_type: ActionType,
    hazard_flags: list[str],
    category: str | None,
    knowledge: KnowledgeBase,
    provider: GuideProvider | None,
    cache: GuideCache | None = None,
) -> GuideResponse:
    """Generate a tailored execution guide via Groq, falling back deterministically on failure."""
    validate_guide_eligibility(item, condition, action_type, knowledge, hazard_flags, category)

    safety_warning = _resolve_safety_warning(hazard_flags)
    catalog_item = knowledge.items.get(item)
    item_label = catalog_item.display_name if catalog_item else item.replace("_", " ")
    maps_query = build_maps_query(action_type, item_label)

    cache_key = GuideCache.make_key(item, condition, action_type, hazard_flags, category)
    if cache is not None:
        cached_hit = cache.get(cache_key)
        if cached_hit is not None:
            return cached_hit

    if provider is None:
        return _build_fallback_guide(item, condition, action_type, item_label, safety_warning)

    user_prompt = (
        f"Item: {item_label} (id: {item})\n"
        f"Category: {catalog_item.category if catalog_item else (category or 'unknown')}\n"
        f"Condition: {condition.value}\n"
        f"Selected action: {action_type.value}\n"
        f"Visible hazards: {', '.join(hazard_flags) if hazard_flags else 'none'}\n"
        f"Mandatory safety warning: {safety_warning or 'none'}\n"
        "Generate the tailored Indian household execution guide JSON."
    )

    try:
        raw_text = await provider.generate_raw(GUIDE_SYSTEM_PROMPT, user_prompt)
        parsed = LLMGuidePayload.model_validate(json.loads(_strip_fences(raw_text)))
        allow_copyable = action_type in {ActionType.RESALE, ActionType.DONATE_REFURBISH}
        result = GuideResponse(
            item=item,
            condition=condition,
            action_type=action_type,
            source="groq",
            cached=False,
            preparation_checklist=parsed.preparation_checklist,
            steps=parsed.steps,
            helper_title=parsed.helper_title,
            helper_items=parsed.helper_items,
            copyable_text=parsed.copyable_text if allow_copyable else None,
            maps_query=maps_query,
            safety_warning=safety_warning,
        )
        if cache is not None:
            cache.put(cache_key, result)
        return result
    except (ValidationError, json.JSONDecodeError, KeyError, IndexError, TypeError) as exc:
        logger.warning(
            "Guide provider '%s' returned invalid JSON: %s",
            provider.name,
            type(exc).__name__,
        )
    except Exception as exc:
        logger.warning(
            "Guide provider '%s' failed: %s",
            provider.name,
            type(exc).__name__,
        )

    return _build_fallback_guide(item, condition, action_type, item_label, safety_warning)
