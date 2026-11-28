"""Evaluation dataset schemas, metrics computation, and report formatting."""

import math
from pathlib import Path

from app.schemas.identification import Identification
from app.schemas.knowledge import ActionType, Condition
from app.schemas.recommendation import RecommendationResult
from app.services.ranking import ACTIVE_HAZARD_ACTIONS
from pydantic import BaseModel, ConfigDict, Field


class EvalCase(BaseModel):
    """One labeled evaluation image and its expected pipeline outputs."""

    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1)
    image_path: str = Field(min_length=1)
    expected_item: str = Field(min_length=1)
    expected_category: str = Field(min_length=1)
    expected_condition: Condition
    expected_hazards: list[str] = Field(default_factory=list)
    expected_top_action: ActionType | None = None
    fixture_id: str | None = None
    notes: str = ""


class EvalDataset(BaseModel):
    """Versioned manifest of labeled evaluation cases."""

    model_config = ConfigDict(extra="forbid")

    version: int = Field(ge=1)
    description: str = Field(min_length=1)
    cases: list[EvalCase] = Field(min_length=1)


class CaseResult(BaseModel):
    """Per-image evaluation outcome across identification and ranking."""

    case_id: str
    predicted_item: str
    predicted_category: str
    predicted_condition: Condition
    predicted_hazards: list[str]
    predicted_top_action: ActionType | None
    needs_confirmation: bool
    item_correct: bool
    category_correct: bool
    top_action_correct: bool
    expected_active_hazards: list[str]
    caught_active_hazards: list[str]
    latency_ms: float
    used_fallback: bool


class EvalSummary(BaseModel):
    """Aggregated benchmark metrics across an evaluation dataset."""

    mode: str
    provider: str
    total_cases: int
    item_accuracy: float
    category_accuracy: float
    top_action_accuracy: float
    active_hazard_recall: float | None
    fallback_rate: float
    mean_latency_ms: float
    p95_latency_ms: float
    cases: list[CaseResult]


def load_eval_dataset(path: Path) -> EvalDataset:
    """Load and validate an evaluation dataset JSON manifest."""
    return EvalDataset.model_validate_json(path.read_text(encoding="utf-8"))


def compute_percentile(values: list[float], percentile: float) -> float:
    """Compute nearest-rank percentile (0-100) for a list of numeric latencies."""
    if not values:
        return 0.0
    ordered = sorted(values)
    index = max(0, min(len(ordered) - 1, math.ceil((percentile / 100.0) * len(ordered)) - 1))
    return round(ordered[index], 2)


def score_case(
    case: EvalCase,
    identification: Identification,
    recommendation: RecommendationResult,
    *,
    latency_ms: float,
) -> CaseResult:
    """Score one predicted identification and ranked recommendation against ground truth."""
    predicted_top = (
        recommendation.recommended_actions[0].action_type
        if recommendation.recommended_actions
        else None
    )
    expected_active = sorted(set(case.expected_hazards) & set(ACTIVE_HAZARD_ACTIONS))
    predicted_active = set(identification.hazard_flags) & set(ACTIVE_HAZARD_ACTIONS)
    caught_active = sorted(set(expected_active) & predicted_active)
    used_fallback = (
        identification.item == "unknown"
        and identification.confidence == 0.0
        and identification.safe_guidance is not None
    )

    return CaseResult(
        case_id=case.id,
        predicted_item=identification.item,
        predicted_category=identification.category,
        predicted_condition=identification.condition,
        predicted_hazards=list(identification.hazard_flags),
        predicted_top_action=predicted_top,
        needs_confirmation=identification.needs_confirmation,
        item_correct=identification.item == case.expected_item,
        category_correct=identification.category == case.expected_category,
        top_action_correct=predicted_top == case.expected_top_action,
        expected_active_hazards=expected_active,
        caught_active_hazards=caught_active,
        latency_ms=round(latency_ms, 2),
        used_fallback=used_fallback,
    )


def aggregate_results(
    case_results: list[CaseResult],
    *,
    mode: str,
    provider: str,
) -> EvalSummary:
    """Aggregate case-level scores into summary accuracy, safety recall, and latency metrics."""
    total = len(case_results)
    if total == 0:
        raise ValueError("Cannot aggregate an empty list of evaluation results.")

    total_expected_active = sum(len(result.expected_active_hazards) for result in case_results)
    total_caught_active = sum(len(result.caught_active_hazards) for result in case_results)
    active_hazard_recall = (
        round(total_caught_active / total_expected_active, 4)
        if total_expected_active > 0
        else None
    )
    latencies = [result.latency_ms for result in case_results]

    return EvalSummary(
        mode=mode,
        provider=provider,
        total_cases=total,
        item_accuracy=round(sum(r.item_correct for r in case_results) / total, 4),
        category_accuracy=round(sum(r.category_correct for r in case_results) / total, 4),
        top_action_accuracy=round(sum(r.top_action_correct for r in case_results) / total, 4),
        active_hazard_recall=active_hazard_recall,
        fallback_rate=round(sum(r.used_fallback for r in case_results) / total, 4),
        mean_latency_ms=round(sum(latencies) / total, 2),
        p95_latency_ms=compute_percentile(latencies, 95.0),
        cases=case_results,
    )


def format_markdown_report(summary: EvalSummary) -> str:
    """Render a concise Markdown benchmark table suitable for CLI logs and READMEs."""
    recall_str = (
        f"{summary.active_hazard_recall * 100:.1f}%"
        if summary.active_hazard_recall is not None
        else "N/A (no active hazards in dataset)"
    )
    lines = [
        f"## WasteVisor Evaluation Report ({summary.mode} / {summary.provider})",
        "",
        "| Metric | Value |",
        "| --- | --- |",
        f"| Total Cases | {summary.total_cases} |",
        f"| Item Accuracy | {summary.item_accuracy * 100:.1f}% |",
        f"| Category Accuracy | {summary.category_accuracy * 100:.1f}% |",
        f"| Top Action Accuracy | {summary.top_action_accuracy * 100:.1f}% |",
        f"| Active Hazard Recall | {recall_str} |",
        f"| Fallback Rate | {summary.fallback_rate * 100:.1f}% |",
        f"| Mean Latency | {summary.mean_latency_ms:.1f} ms |",
        f"| P95 Latency | {summary.p95_latency_ms:.1f} ms |",
        "",
        "| Case | Item | Category | Top Action | Latency (ms) |",
        "| --- | --- | --- | --- | --- |",
    ]
    for case in summary.cases:
        item_mark = "PASS" if case.item_correct else f"FAIL ({case.predicted_item})"
        cat_mark = "PASS" if case.category_correct else f"FAIL ({case.predicted_category})"
        action_val = case.predicted_top_action.value if case.predicted_top_action else "none"
        action_mark = "PASS" if case.top_action_correct else f"FAIL ({action_val})"
        lines.append(
            f"| `{case.case_id}` | {item_mark} | {cat_mark} | {action_mark} | "
            f"{case.latency_ms:.1f} |"
        )
    return "\n".join(lines)
