"""DRF throttles — IP for anonymous, user id for authenticated. Copied from Optiflows claims/throttling.py."""

from __future__ import annotations

from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle, UserRateThrottle


class BurstAnonThrottle(AnonRateThrottle):
    scope = 'burst_anon'


class SustainedAnonThrottle(AnonRateThrottle):
    scope = 'sustained_anon'


class BurstUserThrottle(UserRateThrottle):
    scope = 'burst_user'


class SustainedUserThrottle(UserRateThrottle):
    scope = 'sustained_user'


class ReadUserThrottle(UserRateThrottle):
    """Reads and status polls. Kept off the short write budget."""

    scope = 'read_user'


class PreferencesThrottle(UserRateThrottle):
    """Account settings. Kept off the write budget."""

    scope = 'preferences'


class ReadOrWriteThrottle(UserRateThrottle):
    """GET uses the read budget. Writes stay on the short burst budget."""

    scope = 'burst_user'

    def allow_request(self, request, view):
        scope = 'read_user' if request.method in ('GET', 'HEAD', 'OPTIONS') else 'burst_user'
        if self.scope != scope:
            self.scope = scope
            self.rate = self.get_rate()
            self.num_requests, self.duration = self.parse_rate(self.rate)
        return super().allow_request(request, view)


class LoginRateThrottle(SimpleRateThrottle):
    """Strict per-IP limit on password login (credential stuffing / DoS)."""

    scope = 'login'

    def get_cache_key(self, request, view):
        return self.cache_format % {
            'scope': self.scope,
            'ident': self.get_ident(request),
        }


class TokenRefreshRateThrottle(SimpleRateThrottle):
    scope = 'token_refresh'

    def get_cache_key(self, request, view):
        return self.cache_format % {
            'scope': self.scope,
            'ident': self.get_ident(request),
        }


class HeavyActionThrottle(UserRateThrottle):
    """Gemini-backed actions. Shared per user with the normal burst and hourly caps."""

    scope = 'heavy'
