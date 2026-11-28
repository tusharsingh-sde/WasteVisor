"""Deterministic, action-aware estimate calculation from documented WasteVisor factors."""

from app.schemas.knowledge import ActionType, ImpactFactor, ImpactFactorTable, ImpactModel
from app.schemas.recommendation import EstimatedValue, ImpactEstimate

MATERIAL_VALUE_ACTIONS = {
    ActionType.RECYCLING,
    ActionType.USED_COOKING_OIL_COLLECTION,
}


def estimate_action_co2e(
    factor: ImpactFactor,
    action_type: ActionType,
    factors: ImpactFactorTable,
) -> float:
    """Scale item CO2e estimate by the documented action multiplier."""
    multiplier = factors.action_co2e_multipliers[factor.impact_model][action_type]
    return round(factor.co2e_saved_kg * multiplier, 3)


def estimate_item_impact(
    factor: ImpactFactor,
    action_type: ActionType,
    factors: ImpactFactorTable,
) -> ImpactEstimate:
    """Return the documented item's diversion and action-adjusted CO2e estimates."""
    multiplier = factors.action_co2e_multipliers[factor.impact_model][action_type]
    co2e_saved = round(factor.co2e_saved_kg * multiplier, 3)
    basis = factor.source_note
    if multiplier < 1.0:
        basis = (
            f"{basis} Action multiplier ({multiplier:.2f}x) applied for {action_type.value}."
        )
    return ImpactEstimate(
        kg_diverted=factor.kg_diverted,
        co2e_saved_kg=co2e_saved,
        is_estimate=True,
        basis=basis,
    )


def estimate_item_value(
    factor: ImpactFactor,
    action_type: ActionType,
) -> EstimatedValue | None:
    """Return indicative INR range only when the selected action can recover value."""
    if factor.estimated_value_inr.max <= 0:
        return None
    if factor.impact_model == ImpactModel.AVOIDED_MANUFACTURING:
        if action_type != ActionType.RESALE:
            return None
    elif action_type not in MATERIAL_VALUE_ACTIONS:
        return None
    return EstimatedValue(
        min=factor.estimated_value_inr.min,
        max=factor.estimated_value_inr.max,
        is_estimate=True,
        basis=factor.source_note,
    )
