"""
The garant label. Any person can ask for it from their own account; it is granted only when every
criterion holds, after a review run as a job (guarantees/handlers.py).
"""

from __future__ import annotations

from profiles.models import get_profile
from scoring.services import latest_score

GARANT_MIN_SCORE = 73  # trust score needed to vouch for someone else (set by anzo)
WALLET_ROUTE_MIN_VOLUME = 3000  # TND / month on Kashy — concept doc: "in some cases a strong wallet history is enough"
MIN_PROOFS = 2


def income_route(user, g) -> str:
    """How the person's income is proven: 'documents', 'wallet' or '' when it is not yet."""
    profile = get_profile(user)
    if g and g.function and g.monthly_income > 0 and g.documents.count() >= MIN_PROOFS:
        return 'documents'
    if profile.kashy_status == 'linked' and profile.kashy_summary.get('monthly_volume', 0) >= WALLET_ROUTE_MIN_VOLUME:
        return 'wallet'
    return ''


def garant_criteria(user, g) -> list[dict]:
    """The checklist the person sees, and that the review re-checks. Pure reads, no side effect."""
    profile = get_profile(user)
    score = latest_score(user)
    proofs = g.documents.count() if g else 0
    return [
        {'id': 'identity', 'label': 'Identité vérifiée', 'done': profile.identity_status == 'verified',
         'hint': 'Les deux faces de votre CIN, depuis Mon profil.'},
        {'id': 'kashy', 'label': 'Portefeuille Kashy lié', 'done': profile.kashy_status == 'linked',
         'hint': 'Les garanties et les remboursements passent par Kashy.'},
        {'id': 'score', 'label': f'Score de confiance d’au moins {GARANT_MIN_SCORE}', 'done': score >= GARANT_MIN_SCORE,
         'hint': f'Votre score actuel : {score}.'},
        {'id': 'income', 'label': 'Revenu justifié', 'done': bool(income_route(user, g)),
         'hint': f'Fonction, revenu et {MIN_PROOFS} justificatifs ({proofs} envoyé{"s" if proofs > 1 else ""}), '
                 f'ou un historique Kashy de plus de {WALLET_ROUTE_MIN_VOLUME:,} TND par mois.'.replace(',', ' ')},
    ]
