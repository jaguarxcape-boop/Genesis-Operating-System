"""
Subscription Entitlement Service for Genesis OS.

Provides centralized resolution and validation for school subscription plans,
feature entitlements, capability gating, and role compliance with progressive
hierarchical inheritance (Super Intelligence includes Convenience and Core;
Convenience includes Core).
"""

from typing import Set, Dict, Any, Tuple, List, Optional
import logging
from accounts.models import School, Role, SubscriptionFeature, SubscriptionPlan

logger = logging.getLogger(__name__)


def get_school_subscription(school: Optional[School]):
    """
    Returns the school's active subscription if in good standing, otherwise None.
    Queries by school_id to ensure fresh plan state and avoid stale in-memory caches.
    """
    if not school:
        return None
    try:
        from accounts.models import SchoolSubscription
        school_id = getattr(school, "id", school)
        sub = SchoolSubscription.objects.filter(school_id=school_id).select_related("plan").first()
        if sub and sub.is_in_good_standing and sub.plan:
            return sub
    except Exception as exc:
        logger.warning("Error fetching subscription for school %s: %s", getattr(school, "id", None), exc)
    return None


def get_plan_hierarchy() -> Tuple[List[SubscriptionPlan], Dict[int, int], Dict[str, int]]:
    """
    Queries SubscriptionPlan records from the database and orders them progressively.
    Plans are sorted by canonical tier rank and base_price_per_student.
    Returns:
      plans: list of SubscriptionPlan objects ordered from lowest (Core) to highest (Super Intelligence)
      plan_ranks: dict mapping plan.id -> integer rank (1, 2, 3...)
      plan_name_ranks: dict mapping lowercased plan name -> integer rank
    """
    canonical_order = {
        "core": 1,
        "convenience": 2,
        "super intelligence": 3,
        "super_intelligence": 3,
    }
    plans = list(SubscriptionPlan.objects.all())
    plans.sort(key=lambda p: (
        canonical_order.get(p.name.strip().lower(), 99),
        getattr(p, 'base_price_per_student', 0)
    ))
    
    plan_ranks = {}
    plan_name_ranks = {}
    for idx, plan in enumerate(plans, start=1):
        plan_ranks[plan.id] = idx
        plan_name_ranks[plan.name.strip().lower()] = idx
        
    return plans, plan_ranks, plan_name_ranks


def get_capability_feature_map() -> Dict[str, SubscriptionFeature]:
    """
    Returns a dictionary mapping capability_code -> SubscriptionFeature instance
    with prefetched plans.
    """
    features = SubscriptionFeature.objects.filter(
        capability_code__isnull=False
    ).prefetch_related("plans")
    return {f.capability_code: f for f in features if f.capability_code}


def get_feature_minimum_plan(feature: SubscriptionFeature) -> Optional[SubscriptionPlan]:
    """
    Queries the database to check the plans the feature is linked to.
    The minimum required plan is the lowest tier plan among its linked plans.
    If the feature is not linked to any plan in the database, defaults to Core (baseline).
    """
    plans, plan_ranks, _ = get_plan_hierarchy()
    feature_plans = list(feature.plans.all())
    if not feature_plans:
        # Default to Core (lowest plan) if unlinked
        return plans[0] if plans else None
        
    feature_plans.sort(key=lambda p: plan_ranks.get(p.id, 99))
    return feature_plans[0]


def get_feature_minimum_plan_name(feature: SubscriptionFeature) -> Optional[str]:
    min_plan = get_feature_minimum_plan(feature)
    return min_plan.name if min_plan else None


def get_school_allowed_capabilities(school: Optional[School]) -> Set[str]:
    """
    Returns the set of all capability codes that the school is entitled to use
    under its current subscription plan, enforcing progressive hierarchical inheritance:
    - Super Intelligence includes all features from Convenience and Core.
    - Convenience includes all features from Core and Convenience.
    - Core includes only Core features.
    """
    from portal.permissions_registry import CAPABILITY_REGISTRY

    sub = get_school_subscription(school)
    if not sub or not sub.plan:
        return set()

    plans, plan_ranks, _ = get_plan_hierarchy()
    school_rank = plan_ranks.get(sub.plan.id, 0)
    feature_map = get_capability_feature_map()

    allowed = set()
    for cap_code in CAPABILITY_REGISTRY.keys():
        if cap_code not in feature_map:
            # Baseline capability — free on all plans (rank 1 / Core)
            if school_rank >= 1:
                allowed.add(cap_code)
        else:
            feature = feature_map[cap_code]
            min_plan = get_feature_minimum_plan(feature)
            req_rank = plan_ranks.get(min_plan.id, 1) if min_plan else 1
            # Progressive inheritance: school rank >= required feature rank
            if school_rank >= req_rank:
                allowed.add(cap_code)

    return allowed


def get_capability_subscription_meta(school: Optional[School]) -> Dict[str, Dict[str, Any]]:
    """
    Returns metadata for each capability in CAPABILITY_REGISTRY:
    - is_locked: bool
    - required_plan: Name of the minimum required plan (e.g. "Convenience", "Super Intelligence")
    - required_plan_code: Slug code ("CORE", "CONVENIENCE", "SUPER_INTELLIGENCE")
    - current_plan: Name of the school's active plan
    - locked_reason: Formatted explanation if locked
    """
    from portal.permissions_registry import CAPABILITY_REGISTRY

    plans, plan_ranks, _ = get_plan_hierarchy()
    sub = get_school_subscription(school)
    school_plan = sub.plan if (sub and sub.plan) else None
    school_rank = plan_ranks.get(school_plan.id, 0) if school_plan else 0
    current_plan_name = school_plan.name if school_plan else "No Active Plan"

    feature_map = get_capability_feature_map()

    meta = {}
    for cap_code, cap_details in CAPABILITY_REGISTRY.items():
        if cap_code not in feature_map:
            # Baseline capability (Core)
            is_locked = (school_rank < 1)
            meta[cap_code] = {
                "is_locked": is_locked,
                "required_plan": "Core",
                "required_plan_code": "CORE",
                "current_plan": current_plan_name,
                "locked_reason": (
                    None if not is_locked
                    else f"Requires an active subscription (current: {current_plan_name})"
                ),
            }
        else:
            feature = feature_map[cap_code]
            min_plan = get_feature_minimum_plan(feature)
            req_rank = plan_ranks.get(min_plan.id, 1) if min_plan else 1
            is_locked = (school_rank < req_rank)
            req_name = min_plan.name if min_plan else "Core"
            req_code = req_name.upper().replace(" ", "_")

            meta[cap_code] = {
                "is_locked": is_locked,
                "required_plan": req_name,
                "required_plan_code": req_code,
                "current_plan": current_plan_name,
                "locked_reason": (
                    None if not is_locked
                    else f"Requires {req_name} plan (Your plan: {current_plan_name})"
                ),
            }

    return meta


def validate_capabilities_for_school(school: Optional[School], capability_codes: List[str]) -> List[Dict[str, str]]:
    """
    Validates a list of capability codes for a school.
    Returns a list of violation dicts with keys: capability, label, required_plan.
    """
    from portal.permissions_registry import CAPABILITY_REGISTRY

    allowed = get_school_allowed_capabilities(school)
    meta = get_capability_subscription_meta(school)

    violations = []
    for code in capability_codes:
        if code not in allowed:
            cap_info = CAPABILITY_REGISTRY.get(code, {})
            violations.append({
                "capability": code,
                "label": cap_info.get("label", code),
                "required_plan": meta.get(code, {}).get("required_plan", "Upgrade Required"),
            })
    return violations


def validate_role_for_assignment(school: Optional[School], role: Role) -> Tuple[bool, Optional[str]]:
    """
    Validates whether a role can be assigned to a staff member under the school's active plan.
    Returns (True, None) if compliant, or (False, error_message) if it contains out-of-plan capabilities.
    """
    from portal.permissions_registry import CAPABILITY_REGISTRY

    allowed_capabilities = get_school_allowed_capabilities(school)
    meta = get_capability_subscription_meta(school)

    role_permissions = role.permissions.select_related("content_type").all()
    out_of_plan = []

    for perm in role_permissions:
        code = f"{perm.content_type.app_label}.{perm.codename}"
        if code in CAPABILITY_REGISTRY and code not in allowed_capabilities:
            label = CAPABILITY_REGISTRY[code].get("label", code)
            req_plan = meta.get(code, {}).get("required_plan", "higher tier")
            out_of_plan.append(f"'{label}' (requires {req_plan})")

    if out_of_plan:
        msg = (
            f"Role '{role.name}' contains capabilities outside your school's active subscription plan: "
            f"{', '.join(out_of_plan)}. Please upgrade your plan to assign this role."
        )
        return False, msg

    return True, None
