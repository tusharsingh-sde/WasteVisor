"""Validated models for WasteVisor catalog, ranking rules, and estimate factors."""

from enum import StrEnum

from pydantic import BaseModel, ConfigDict, Field, model_validator


class Condition(StrEnum):
    """Supported item condition values."""

    WORKING = "working"
    DAMAGED = "damaged"
    DEAD = "dead"
    UNKNOWN = "unknown"


class ActionType(StrEnum):
    """Actions WasteVisor can recommend."""

    REUSE = "reuse"
    RESALE = "resale"
    REPAIR = "repair"
    DONATE_REFURBISH = "donate_refurbish"
    COMPOST = "compost"
    RECYCLING = "recycling"
    AUTHORIZED_DISPOSAL = "authorized_disposal"
    HAZARDOUS_COLLECTION = "hazardous_collection"
    USED_COOKING_OIL_COLLECTION = "used_cooking_oil_collection"
    MEDICINE_TAKEBACK = "medicine_takeback"


class ImpactModel(StrEnum):
    """How baseline CO2e estimates scale across different action types."""

    AVOIDED_MANUFACTURING = "avoided_manufacturing"
    MATERIAL_RECOVERY = "material_recovery"


class ActionDefinition(BaseModel):
    """User-facing label for an action type."""

    label: str = Field(min_length=1)


class ActionRule(BaseModel):
    """One eligible action with explicit rank and a stable explanation reason code."""

    action: ActionType
    priority: int = Field(ge=1)
    reason_code: str = Field(min_length=1)


class ItemDefinition(BaseModel):
    """Supported item metadata and condition-specific action eligibility."""

    display_name: str = Field(min_length=1)
    category: str = Field(min_length=1)
    variants: list[str] = Field(min_length=1)
    hazard_flags: list[str]
    condition_rules: dict[Condition, str]

    @model_validator(mode="after")
    def all_conditions_have_rules(self) -> "ItemDefinition":
        missing = set(Condition) - set(self.condition_rules)
        if missing:
            raise ValueError(
                f"Condition rules missing for: {sorted(item.value for item in missing)}"
            )
        return self


class KnowledgeBase(BaseModel):
    """Whole validated WasteVisor decision knowledge base."""

    model_config = ConfigDict(extra="forbid")

    version: int = Field(ge=1)
    actions: dict[ActionType, ActionDefinition]
    rule_sets: dict[str, list[ActionRule]]
    items: dict[str, ItemDefinition] = Field(min_length=1)
    category_fallbacks: dict[str, str] = Field(default_factory=dict)

    @model_validator(mode="after")
    def rules_only_reference_defined_actions(self) -> "KnowledgeBase":
        referenced_rule_sets = {
            rule_set
            for item in self.items.values()
            for rule_set in item.condition_rules.values()
        } | set(self.category_fallbacks.values())
        unknown_rule_sets = referenced_rule_sets - set(self.rule_sets)
        if unknown_rule_sets:
            raise ValueError(f"Unknown rule sets: {sorted(unknown_rule_sets)}")

        missing_actions = {
            rule.action
            for rule_set_name in referenced_rule_sets
            for rule in self.rule_sets.get(rule_set_name, [])
            if rule.action not in self.actions
        }
        if missing_actions:
            raise ValueError(
                f"Action definitions missing: {sorted(action.value for action in missing_actions)}"
            )

        for name, rules in self.rule_sets.items():
            priorities = [rule.priority for rule in rules]
            if not rules or len(priorities) != len(set(priorities)):
                raise ValueError(f"Rule set {name} must have rules with unique priorities")
        return self


class ValueRange(BaseModel):
    """Estimated value interval in INR."""

    min: float = Field(ge=0)
    max: float = Field(ge=0)

    @model_validator(mode="after")
    def maximum_not_below_minimum(self) -> "ValueRange":
        if self.max < self.min:
            raise ValueError("estimated value max must be greater than or equal to min")
        return self


class ImpactFactor(BaseModel):
    """Documented, explicitly estimated impact/value factors for one item."""

    model_config = ConfigDict(extra="forbid")

    impact_model: ImpactModel
    kg_diverted: float = Field(ge=0)
    co2e_saved_kg: float = Field(ge=0)
    estimated_value_inr: ValueRange
    effort_minutes: int = Field(ge=0)
    source_note: str = Field(min_length=20)


class ImpactFactorTable(BaseModel):
    """Whole validated estimate factor table."""

    model_config = ConfigDict(extra="forbid")

    version: int = Field(ge=1)
    currency: str = Field(pattern="^INR$")
    method_note: str = Field(min_length=20)
    action_co2e_multipliers: dict[ImpactModel, dict[ActionType, float]]
    factors: dict[str, ImpactFactor] = Field(min_length=1)

    @model_validator(mode="after")
    def multipliers_cover_models_and_actions(self) -> "ImpactFactorTable":
        missing_models = set(ImpactModel) - set(self.action_co2e_multipliers)
        if missing_models:
            raise ValueError(
                f"Missing action multipliers for models: {sorted(m.value for m in missing_models)}"
            )
        for model_type, action_map in self.action_co2e_multipliers.items():
            missing_actions = set(ActionType) - set(action_map)
            if missing_actions:
                raise ValueError(
                    f"Missing multipliers for {model_type.value}: "
                    f"{sorted(a.value for a in missing_actions)}"
                )
            for action_type, multiplier in action_map.items():
                if not 0.0 <= multiplier <= 1.0:
                    raise ValueError(
                        f"Multiplier for {model_type.value}.{action_type.value} "
                        "must be between 0.0 and 1.0"
                    )
        return self
