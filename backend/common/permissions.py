from rest_framework.permissions import BasePermission


def has_role(*roles):
    """Permission class factory: has_role('borrower', 'garant')."""

    class _HasRole(BasePermission):
        message = 'Votre compte n’a pas accès à cette action.'

        def has_permission(self, request, view):
            user = request.user
            return bool(user and user.is_authenticated and (user.role in roles or user.is_superuser))

    _HasRole.__name__ = f'HasRole_{"_".join(roles)}'
    return _HasRole


IsBorrower = has_role('borrower')
IsGarant = has_role('garant')
IsLenderAgent = has_role('lender_agent')
IsOrg = has_role('org')
