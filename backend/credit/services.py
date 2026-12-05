from datetime import date

from django.db import transaction
from django.utils import timezone

from integrations import kashy_client
from profiles.models import get_profile
from scoring.services import score_for

from .models import Installment


def _add_months(d: date, n: int) -> date:
    y, m = divmod(d.month - 1 + n, 12)
    day = min(d.day, 28)
    return date(d.year + y, m + 1, day)


def build_file(user, institution=None) -> dict:
    """
    The applicant file a lender receives (concept doc: "What microfinance institutions get").
    Frozen into CreditRequest.file_snapshot at submission, with the lender's own weights.
    """
    from guarantees.models import GroupMembership, GuaranteeRequest
    from guarantees.views import group_public

    profile = get_profile(user)
    score = score_for(user, institution.weights if institution else None)
    guarantees = GuaranteeRequest.objects.filter(borrower=user, status='accepted').select_related('garant')
    membership = GroupMembership.objects.filter(user=user, status='active').select_related('group').first()
    return {
        'borrower': {
            'name': user.display_name, 'phone': user.phone, 'cin': user.cin, 'region': user.region, 'activity': user.activity,
            'identity_verified': profile.identity_status == 'verified',
        },
        'project': profile.project_description,
        'score': score,
        'kashy': profile.kashy_summary if profile.kashy_status == 'linked' else None,
        'bank': profile.bank_report if profile.bank_status == 'verified' else None,
        'facts': [f.public() for f in user.facts.filter(status='confirmed')],
        'activity_map': profile.activity_map or None,
        'documents': [
            {'name': d.original_name, 'kind': d.get_kind_display(), 'amount': d.extracted.get('amount'), 'date': d.extracted.get('date'),
             'counterparty': d.extracted.get('counterparty')}
            for d in user.documents.exclude(kind='pending')
        ],
        'guarantees': [
            {'garant': g.garant.display_name, 'function': getattr(getattr(g.garant, 'garant_profile', None), 'function', ''),
             'amount': float(g.amount), 'accepted_at': g.decided_at.isoformat() if g.decided_at else None}
            for g in guarantees
        ],
        'group': group_public(membership.group) if membership else None,
        'generated_at': timezone.now().isoformat(),
    }


@transaction.atomic
def disburse(req, actor=None):
    """Send the money to the borrower's Kashy wallet and create the repayment schedule."""
    tx = kashy_client.credit(req.borrower.phone, req.amount, reference=f'CREDIT-{req.id}')
    req.status = 'DISBURSED'
    req.disbursed_at = timezone.now()
    req.kashy_tx = tx['tx_id']
    req.save(update_fields=['status', 'disbursed_at', 'kashy_tx'])
    start = timezone.localdate()
    per = req.monthly_installment
    for n in range(1, req.duration_months + 1):
        amount = per if n < req.duration_months else req.amount - per * (req.duration_months - 1)
        Installment.objects.create(request=req, number=n, due_date=_add_months(start, n), amount=amount)
    return tx


def timeline(req) -> list[dict]:
    """Steps for the RequestTracker component."""
    fmt = lambda d: timezone.localtime(d).strftime('Le %d/%m/%Y') if d else None  # noqa: E731
    who = 'Par le fonds de solidarité' if req.social else "Par l'institution"
    rejected = req.status == 'REJECTED'
    reached = {'SUBMITTED': 0, 'EVALUATING': 1, 'APPROVED': 2, 'REJECTED': 2, 'DISBURSED': 3}[req.status]
    settled = req.status in ('APPROVED', 'REJECTED', 'DISBURSED')
    steps = [
        ('Demande soumise', fmt(req.created_at)),
        ("En cours d'évaluation", fmt(req.evaluated_at) or who),
        ('Demande refusée' if rejected else 'Décision finale', fmt(req.decided_at)),
        ('Versement des fonds', fmt(req.disbursed_at) or 'Sur votre portefeuille Kashy'),
    ]
    out = []
    for i, (title, subtitle) in enumerate(steps[:3] if rejected else steps):
        if i < reached or (i == reached and settled):
            status = 'done'
        elif i == reached or (i == 3 and req.status == 'APPROVED'):
            status = 'current'
        else:
            status = 'pending'
        out.append({'title': title, 'subtitle': subtitle, 'status': status})
    return out
