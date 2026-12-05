from django.db.models import Count

from .engine import Inputs, compute
from .models import ScoreSnapshot


def gather_inputs(user) -> Inputs:
    from credit.models import Installment
    from guarantees.models import GroupMembership, GuaranteeRequest
    from profiles.models import get_profile

    p = get_profile(user)
    confirmed = dict(
        user.facts.filter(status='confirmed').values('category').annotate(n=Count('id')).values_list('category', 'n')
    )
    membership = GroupMembership.objects.filter(user=user, status='active').select_related('group').first()
    group_members = membership.group.memberships.filter(status='active').count() if membership else 0
    paid = Installment.objects.filter(request__borrower=user, paid_at__isnull=False)
    return Inputs(
        identity_verified=p.identity_status == 'verified',
        has_region=bool(user.region),
        has_activity=bool(user.activity),
        has_project=len(p.project_description.strip()) >= 20,
        kashy=p.kashy_summary if p.kashy_status == 'linked' else {},
        bank_status=p.bank_status,
        bank_report=p.bank_report,
        documents_analysed=user.documents.exclude(kind='pending').count(),
        confirmed_facts=confirmed,
        proposed_facts=user.facts.filter(status='proposed').count(),
        accepted_guarantees=GuaranteeRequest.objects.filter(borrower=user, status='accepted').count(),
        group_members=group_members,
        installments_paid_on_time=sum(1 for x in paid if x.paid_at.date() <= x.due_date),
        installments_late=sum(1 for x in paid if x.paid_at.date() > x.due_date),
    )


def score_for(user, weights=None) -> dict:
    return compute(gather_inputs(user), weights)


def latest_score(user) -> int:
    snap = user.score_snapshots.first()
    return snap.score if snap else score_for(user)['score']


def recompute(user) -> dict:
    """Recompute with default weights and keep a snapshot when the score moves."""
    result = score_for(user)
    last = user.score_snapshots.first()
    if not last or last.score != result['score']:
        ScoreSnapshot.objects.create(user=user, score=result['score'], breakdown={s['id']: s['points'] for s in result['sources']})
    return result
