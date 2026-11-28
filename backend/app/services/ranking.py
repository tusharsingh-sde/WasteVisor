"""Rules-based WasteVisor next-action ranking and template explanations."""

from app.schemas.knowledge import (
    ActionRule,
    ActionType,
    Condition,
    ImpactFactorTable,
    KnowledgeBase,
)
from app.schemas.recommendation import (
    EstimatedValue,
    ImpactEstimate,
    RecommendationResult,
    RecommendedAction,
)
from app.services.impact import estimate_item_impact, estimate_item_value

ACTION_COPY: dict[ActionType, tuple[list[str], list[str]]] = {
    ActionType.REUSE: (
        [
            "Clean and dry the item thoroughly so it is safe for another round of use.",
            "Check for cracks, sharp edges, or loose parts before putting it back into service.",
            "Repurpose it for household storage, organizers, or planters where suitable.",
            "Keep it out of mixed waste until it reaches the end of its usable life.",
        ],
        [
            "Wash and air-dry completely before storing.",
            "Confirm the item is structurally safe to handle.",
        ],
    ),
    ActionType.RESALE: (
        [
            "Back up personal files, sign out of all accounts, and perform a full factory reset.",
            "Remove SIM cards, memory cards, and any personal stickers or accessories.",
            "Take 3-4 clear daylight photos showing the actual condition and any wear.",
            "List on a trusted resale or buyback platform (e.g., Cashify, OLX) or local shop.",
        ],
        [
            "Back up important data and sign out of cloud locks.",
            "Perform a factory reset and remove SIM/SD cards.",
            "Clean the exterior and gather the charger or box if available.",
        ],
    ),
    ActionType.REPAIR: (
        [
            "Note the exact fault (battery drain, loose cable, cracked part) before visiting.",
            "Get a quick repair quote from a local technician or authorized service center.",
            "Compare the repair cost against replacement value before approving the fix.",
            "If unrepairable, move the item to authorized e-waste or dry-waste recycling.",
        ],
        [
            "Back up data if the item is an electronic device.",
            "Unplug and let the item cool down before packing.",
        ],
    ),
    ActionType.DONATE_REFURBISH: (
        [
            "Wash, wipe down, or reset the item so it is clean and ready for the next user.",
            "Bundle matching parts or accessories together in a labeled bag or box.",
            "Contact a local NGO, community drive, or refurbishment center to confirm acceptance.",
            "Drop off or schedule pickup; avoid donating broken or unsafe items.",
        ],
        [
            "Ensure the item is clean, dry, and usable.",
            "Wipe personal data if donating electronics.",
        ],
    ),
    ActionType.COMPOST: (
        [
            "Chop fruit and vegetable peels into small pieces so they break down faster.",
            "Layer 1 part wet kitchen scraps with 2 parts dry 'browns' (cocopeat, dry leaves, "
            "or shredded cardboard) in a breathable bin or terracotta khamba.",
            "Keep the pile lightly damp like a wrung-out sponge and aerate/turn it every 3-4 days.",
            "Avoid meat, dairy, and heavy oil; harvest dark, earthy compost in 4-8 weeks.",
        ],
        [
            "Remove stickers, rubber bands, plastic, and tea-bag staples.",
            "Keep dry browns (cocopeat or dry leaves) ready to prevent odor.",
            "Drain excess liquid from wet scraps before adding.",
        ],
    ),
    ActionType.RECYCLING: (
        [
            "Empty out any leftover food, liquid, or residue from the item.",
            "Give containers a quick rinse and let them air-dry to avoid contaminating dry waste.",
            "Flatten cardboard boxes or crush plastic bottles to save storage space.",
            "Hand over to your local kabadiwala, municipal dry-waste collector, or drop-off bin.",
        ],
        [
            "Empty and rinse out food or liquid residue.",
            "Keep dry recyclables separate from wet kitchen waste.",
        ],
    ),
    ActionType.AUTHORIZED_DISPOSAL: (
        [
            "Keep the item completely separate from mixed household dry and wet waste.",
            "Wipe personal data if the device still powers on safely.",
            "Place it in a sturdy, dry box or pouch so components do not break in transit.",
            "Drop it off at a CPCB-authorized e-waste collection point, brand take-back store, "
            "or certified municipal facility.",
        ],
        [
            "Store in a cool, dry place away from heat until handoff.",
            "Do not dismantle, crush, or burn electronic components.",
        ],
    ),
    ActionType.HAZARDOUS_COLLECTION: (
        [
            "Stop using the item immediately and isolate it from regular household waste.",
            "Tape exposed battery terminals or seal leaking items inside a rigid, labeled "
            "container.",
            "Store away from heat, direct sunlight, children, and pets until disposal.",
            "Hand over only to an authorized hazardous-waste collection center or municipal drive.",
        ],
        [
            "Avoid bare-hand contact with leaking chemicals or broken glass.",
            "Never puncture, compress, charge, or burn the item.",
            "Label the container clearly before transport.",
        ],
    ),
    ActionType.USED_COOKING_OIL_COLLECTION: (
        [
            "Let the used cooking oil cool down completely to room temperature.",
            "Strain out burnt food particles using a mesh strainer.",
            "Pour the cooled oil into a clean, tightly sealed plastic or glass bottle.",
            "Never pour oil down the sink; hand the sealed bottle to a RUCO/biodiesel collector "
            "or local authorized drop-off point.",
        ],
        [
            "Wait until the oil is completely cool before transferring.",
            "Use a leak-proof bottle with a tight cap.",
        ],
    ),
    ActionType.MEDICINE_TAKEBACK: (
        [
            "Keep expired or unused medicines in their original blister strips or bottles.",
            "Black out personal prescription details on outer labels if needed.",
            "Never flush tablets down the toilet or throw loose strips in household trash.",
            "Return them to a participating pharmacy, hospital take-back bin, or authorized "
            "biomedical waste drop-off.",
        ],
        [
            "Keep medicines out of reach of children and pets until drop-off.",
            "Do not crush tablets or empty capsules.",
        ],
    ),
}

REASON_COPY = {
    "WORKING_DEVICE_VALUE_RECOVERY": "A working device may remain useful and recover value.",
    "EXTEND_USEFUL_LIFE": "Keeping a usable item in use avoids replacing it prematurely.",
    "MATERIAL_RECOVERY": "Material recovery is the next option when direct reuse is not suitable.",
    "COMPOST_ORGANIC_MATERIAL": "Suitable food scraps can become a useful compost input.",
    "SPECIAL_HANDLING_REQUIRED": (
        "This item needs separate handling to reduce safety and pollution risks."
    ),
    "AUTHORIZED_E_WASTE_REQUIRED": (
        "A dead electronic item should go through an authorized e-waste route."
    ),
    "NEVER_POUR_OIL_IN_DRAIN": (
        "Keeping used oil out of drains prevents avoidable blockages and pollution."
    ),
    "AUTHORIZED_MEDICINE_HANDLING": (
        "Medicine needs a take-back route rather than ordinary recycling."
    ),
}

ACTIVE_HAZARD_ACTIONS: dict[str, ActionType] = {
    "swollen_battery": ActionType.AUTHORIZED_DISPOSAL,
    "damaged_battery": ActionType.AUTHORIZED_DISPOSAL,
    "leaking": ActionType.HAZARDOUS_COLLECTION,
    "exposed_wires": ActionType.AUTHORIZED_DISPOSAL,
    "mercury": ActionType.HAZARDOUS_COLLECTION,
    "broken_glass": ActionType.HAZARDOUS_COLLECTION,
    "pharmaceutical": ActionType.MEDICINE_TAKEBACK,
    "hot_liquid": ActionType.USED_COOKING_OIL_COLLECTION,
}

HAZARD_WARNINGS: dict[str, str] = {
    "swollen_battery": "Do not charge, puncture, compress, or place the device in household waste.",
    "damaged_battery": "Do not charge or dismantle the damaged battery; keep it away from heat.",
    "leaking": (
        "Avoid direct contact; keep the leaking item separate and seek "
        "local hazardous-waste guidance."
    ),
    "exposed_wires": (
        "Do not plug in or handle exposed wiring; keep the item away from children and moisture."
    ),
    "mercury": (
        "Do not break the bulb. If broken, avoid contact and follow local hazardous-waste guidance."
    ),
    "broken_glass": (
        "Do not handle shards with bare hands; package safely before an accepted collection route."
    ),
    "pharmaceutical": (
        "Keep medicines away from children; do not flush unless official guidance instructs it."
    ),
    "hot_liquid": "Allow the oil to cool fully before handling or storing it.",
}


HAZARD_SEVERITY_ORDER: tuple[str, ...] = (
    "leaking",
    "mercury",
    "swollen_battery",
    "damaged_battery",
    "exposed_wires",
    "broken_glass",
    "pharmaceutical",
    "hot_liquid",
)


def _safe_override_action(item_id: str, action: ActionType, knowledge: KnowledgeBase) -> ActionType:
    """Choose a documented safe action when a detected hazard overrides normal ranking."""
    item = knowledge.items[item_id]
    allowed_actions = set(ActionType)
    if action == ActionType.AUTHORIZED_DISPOSAL and item.category == "hazardous":
        return ActionType.HAZARDOUS_COLLECTION
    if action not in allowed_actions:
        return ActionType.AUTHORIZED_DISPOSAL
    return action


def resolve_action_rules(
    item_id: str,
    condition: Condition,
    knowledge: KnowledgeBase,
    hazard_flags: list[str] | None = None,
) -> tuple[list[ActionRule], list[str]]:
    """Return priority-ordered action rules and active hazards for a catalog item."""
    item = knowledge.items[item_id]
    rule_set_name = item.condition_rules[condition]
    rules = list(knowledge.rule_sets[rule_set_name])
    hazards = set(hazard_flags or [])
    active_hazards = [flag for flag in HAZARD_SEVERITY_ORDER if flag in hazards]

    if active_hazards:
        override = _safe_override_action(
            item_id,
            ACTIVE_HAZARD_ACTIONS[active_hazards[0]],
            knowledge,
        )
        rules = [
            ActionRule(
                action=override,
                priority=1,
                reason_code="ACTIVE_HAZARD_SAFE_HANDLING",
            )
        ]

    return sorted(rules, key=lambda entry: entry.priority), active_hazards


def _build_recommended_action(
    rule: ActionRule,
    rank: int,
    *,
    effort_minutes: int,
    estimated_value_inr: EstimatedValue | None,
    impact: ImpactEstimate | None,
    safety_warning: str | None,
) -> RecommendedAction:
    return RecommendedAction(
        action_type=rule.action,
        rank=rank,
        why_best=REASON_COPY.get(
            rule.reason_code,
            (
                "This is the recommended next step for this item's condition "
                f"({rule.reason_code.lower().replace('_', ' ')})."
            ),
        ),
        reason_codes=[rule.reason_code],
        effort_minutes=effort_minutes,
        estimated_value_inr=estimated_value_inr,
        impact=impact,
        next_steps=ACTION_COPY[rule.action][0],
        preparation_checklist=ACTION_COPY[rule.action][1],
        safety_warning=safety_warning,
    )


def rank_actions(
    item_id: str,
    condition: Condition,
    knowledge: KnowledgeBase,
    factors: ImpactFactorTable,
    hazard_flags: list[str] | None = None,
    category: str | None = None,
) -> RecommendationResult:
    """Rank eligible actions from the local rules; never ask an LLM to choose them."""
    hazards = set(hazard_flags or [])
    active_hazards = [flag for flag in HAZARD_SEVERITY_ORDER if flag in hazards]
    warnings = [HAZARD_WARNINGS[flag] for flag in active_hazards if flag in HAZARD_WARNINGS]
    safety_warning = " ".join(warnings) if warnings else None

    if item_id not in knowledge.items:
        if active_hazards:
            override_action = ACTIVE_HAZARD_ACTIONS[active_hazards[0]]
            rule = ActionRule(
                action=override_action,
                priority=1,
                reason_code="ACTIVE_HAZARD_SAFE_HANDLING",
            )
            return RecommendationResult(
                item=item_id,
                condition=condition.value,
                needs_confirmation=True,
                safe_guidance=(
                    "Active hazard detected on an unconfirmed item. Follow safety guidance "
                    "and keep it separate from household waste."
                ),
                recommended_actions=[
                    _build_recommended_action(
                        rule,
                        1,
                        effort_minutes=15,
                        estimated_value_inr=None,
                        impact=None,
                        safety_warning=safety_warning,
                    )
                ],
            )

        fallback_rule_set = knowledge.category_fallbacks.get(category or "")
        if fallback_rule_set:
            fallback_rules = sorted(
                knowledge.rule_sets[fallback_rule_set],
                key=lambda entry: entry.priority,
            )
            return RecommendationResult(
                item=item_id,
                condition=condition.value,
                needs_confirmation=True,
                safe_guidance=(
                    "This item is outside WasteVisor's exact catalog. Showing conservative "
                    f"category-level guidance for '{category}' without impact estimates."
                ),
                recommended_actions=[
                    _build_recommended_action(
                        rule,
                        rank,
                        effort_minutes=15,
                        estimated_value_inr=None,
                        impact=None,
                        safety_warning=None,
                    )
                    for rank, rule in enumerate(fallback_rules, start=1)
                ],
            )

        return RecommendationResult(
            item=item_id,
            condition=condition.value,
            needs_confirmation=True,
            safe_guidance=(
                "Keep the item separate until its materials and hazards are confirmed. "
                "Do not place batteries, chemicals, medicines, or electronics in mixed waste."
            ),
            recommended_actions=[],
        )

    rules, _ = resolve_action_rules(item_id, condition, knowledge, hazard_flags)
    factor = factors.factors[item_id]
    recommended = [
        _build_recommended_action(
            rule,
            rank,
            effort_minutes=factor.effort_minutes,
            estimated_value_inr=estimate_item_value(factor, rule.action),
            impact=estimate_item_impact(factor, rule.action, factors),
            safety_warning=safety_warning,
        )
        for rank, rule in enumerate(rules, start=1)
    ]
    return RecommendationResult(
        item=item_id,
        condition=condition.value,
        needs_confirmation=condition == Condition.UNKNOWN,
        recommended_actions=recommended,
    )
