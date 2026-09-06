import io

p = r'WebSite_Portal/portal/api/permissions.py'
with open(p, 'r', encoding='utf-8', newline='') as f:
    text = f.read()

marker = 'def HasSubscriptionFeature(feature_code):'
idx = text.find(marker)
if idx == -1:
    raise SystemExit('MARKER NOT FOUND')

new_block = """def school_has_subscription_feature(user, feature_code):
    \"\"\"
    Central, single source of truth for "does this school's plan include X?".

    Platform root/ops users with NO school tenant are not subscription-gated
    (they are never a paying end-user). School users — including SCHOOL ADMINs —
    are always subject to the school's plan, matching the frontend
    `hasSubscriptionFeature()` behaviour so the paywall can't be bypassed.
    \"\"\"
    if getattr(user, 'is_superuser', False) and not getattr(user, 'school', None):
        return True
    school = getattr(user, 'school', None)
    if not school or not hasattr(school, 'subscription') or not school.subscription.plan:
        return False
    return school.subscription.plan.features.filter(code=feature_code).exists()


def HasSubscriptionFeature(feature_code):
    class _HasSubscriptionFeature(permissions.BasePermission):
        def has_permission(self, request, view):
            user = request.user
            if not user or not user.is_authenticated:
                return False

            if not school_has_subscription_feature(user, feature_code):
                self.message = f'Your current subscription plan does not include the required feature: {feature_code}.'
                return False

            return True

    return _HasSubscriptionFeature
"""

tail = text[idx:]
nl = '\r\n' if '\r\n' in tail else '\n'
new_block = new_block.replace('\n', nl)
text = text[:idx] + new_block
with open(p, 'w', encoding='utf-8', newline='') as f:
    f.write(text)
print('permissions.py rewritten OK')