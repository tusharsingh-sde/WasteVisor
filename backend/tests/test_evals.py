"""Tests for the WasteVisor evaluation harness metrics and fixture runner."""

import asyncio
from pathlib import Path

from app.schemas.identification import Identification
from app.schemas.knowledge import ActionType, Condition
from app.schemas.recommendation import RecommendationResult, RecommendedAction
from evals.metrics import (
    EvalCase,
    aggregate_results,
    compute_percentile,
    format_markdown_report,
    score_case,
)
from evals.run_eval import DEFAULT_DATASET_PATH, run_evaluation


def _make_recommendation(action: ActionType | None) -> RecommendationResult:
    actions = (
        [
            RecommendedAction(
                action_type=action,
                rank=1,
                why_best="test",
                reason_codes=["TEST"],
                effort_minutes=10,
                estimated_value_inr=None,
                impact=None,
                next_steps=["step"],
                preparation_checklist=["prep"],
                safety_warning=None,
            )
        ]
        if action is not None
        else []
    )
    return RecommendationResult(
        item="old_smartphone",
        condition="working",
        needs_confirmation=False,
        recommended_actions=actions,
    )


def test_fixtures_eval_run_passes_all_starter_cases() -> None:
    summary = asyncio.run(
        run_evaluation(
            dataset_path=DEFAULT_DATASET_PATH,
            mode="fixtures",
            provider_choice="auto",
        )
    )

    assert summary.total_cases == 3
    assert summary.item_accuracy == 1.0
    assert summary.category_accuracy == 1.0
    assert summary.top_action_accuracy == 1.0
    assert summary.active_hazard_recall is None
    assert summary.fallback_rate == 0.0
    markdown = format_markdown_report(summary)
    assert "Active Hazard Recall | N/A" in markdown


def test_active_hazard_recall_and_latency_percentile_math() -> None:
    case_a = EvalCase(
        id="swollen_phone",
        image_path="samples/smartphone_working.jpg",
        expected_item="old_smartphone",
        expected_category="e_waste",
        expected_condition=Condition.DAMAGED,
        expected_hazards=["swollen_battery", "leaking"],
        expected_top_action=ActionType.HAZARDOUS_COLLECTION,
    )
    id_a = Identification(
        item="old_smartphone",
        material=["metal"],
        category="e_waste",
        condition=Condition.DAMAGED,
        hazard_flags=["swollen_battery"],
        confidence=0.92,
        needs_confirmation=False,
    )
    res_a = score_case(
        case_a,
        id_a,
        _make_recommendation(ActionType.AUTHORIZED_DISPOSAL),
        latency_ms=420.0,
    )

    case_b = EvalCase(
        id="fallback_case",
        image_path="samples/used_battery.jpg",
        expected_item="household_battery",
        expected_category="hazardous",
        expected_condition=Condition.DEAD,
        expected_hazards=[],
        expected_top_action=ActionType.HAZARDOUS_COLLECTION,
    )
    id_b = Identification(
        item="unknown",
        material=[],
        category="unknown",
        condition=Condition.UNKNOWN,
        hazard_flags=[],
        confidence=0.0,
        needs_confirmation=True,
        safe_guidance="Keep separate.",
    )
    res_b = score_case(case_b, id_b, _make_recommendation(None), latency_ms=1250.0)

    summary = aggregate_results([res_a, res_b], mode="live", provider="gemini")

    assert summary.item_accuracy == 0.5
    assert summary.active_hazard_recall == 0.5
    assert summary.fallback_rate == 0.5
    assert summary.p95_latency_ms == 1250.0
    assert compute_percentile([10.0, 20.0, 30.0, 40.0, 50.0], 95.0) == 50.0
    assert compute_percentile([], 95.0) == 0.0


def test_live_mode_fails_cleanly_without_provider_keys() -> None:
    from app.core.config import Settings

    empty_settings = Settings(_env_file=None, gemini_api_key="", groq_api_key="")
    try:
        asyncio.run(
            run_evaluation(
                dataset_path=Path(DEFAULT_DATASET_PATH),
                mode="live",
                provider_choice="gemini",
                settings=empty_settings,
            )
        )
    except RuntimeError as exc:
        assert "No credentials configured" in str(exc)
    else:
        raise AssertionError("Expected RuntimeError when provider credentials are missing.")
