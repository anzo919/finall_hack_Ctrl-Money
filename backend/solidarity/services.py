"""
Monthly allocation. Ranking from the concept doc: urgency, local impact, and the trust score.
Fully deterministic so the organisation can explain every choice.
"""

from __future__ import annotations

from django.db import transaction
from django.utils import timezone

from credit.models import CreditRequest
from credit.services import disburse, event
from scoring.services import latest_score

from .models import PoolAllocation

W_URGENCY, W_IMPACT, W_SCORE = 0.4, 0.35, 0.25


def priority(req) -> float:
    return round(
        W_URGENCY * (req.urgency - 1) / 2 + W_IMPACT * (req.local_impact - 1) / 2 + W_SCORE * latest_score(req.borrower) / 100,
        4,
    )


def candidates(pool):
    qs = CreditRequest.objects.filter(
        social=True, status='SUBMITTED', borrower__region=pool.region, allocation__isnull=True,
    ).select_related('borrower')
    return sorted(qs, key=lambda r: (-priority(r), r.created_at))


@transaction.atomic
def allocate(pool, actor):
    remaining = pool.collected - pool.allocated
    funded = []
    for rank, req in enumerate(candidates(pool), start=1):
        if req.amount > remaining:
            continue
        PoolAllocation.objects.create(pool=pool, credit_request=req, amount=req.amount, rank=rank, priority=priority(req))
        req.funding_source = 'pool'
        req.decision = 'accord'
        req.approved_amount, req.approved_months = req.amount, req.duration_months
        req.decided_by = actor
        req.decided_at = timezone.now()
        req.client_message = f'Financé par le fonds de solidarité {pool.region} ({pool.month:%m/%Y}).'
        req.save()
        event(req, 'OFFER', f'Retenue par le fonds de solidarité (rang {rank})', actor)
        disburse(req, actor)
        remaining -= req.amount
        funded.append(req)
    pool.allocated_at = timezone.now()
    pool.save(update_fields=['allocated_at'])
    return funded
