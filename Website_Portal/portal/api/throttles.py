from rest_framework.throttling import AnonRateThrottle, UserRateThrottle


class LoginRateThrottle(AnonRateThrottle):
    scope = 'login'


class TokenRefreshRateThrottle(AnonRateThrottle):
    scope = 'token_refresh'


class ProfileMutationThrottle(UserRateThrottle):
    scope = 'profile_mutation'


class SensitiveUserActionThrottle(UserRateThrottle):
    scope = 'sensitive_user_action'
