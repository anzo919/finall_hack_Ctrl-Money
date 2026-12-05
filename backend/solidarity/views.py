from datetime import date
from decimal import Decimal, InvalidOperation

from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from common.models import audit
from common.permissions import IsOrg
from integrations import kashy_client
from scoring.services import recompute

from .models import Donation, Pool
from .services import allocate, candidates, priority

LEVEL = {1: 'Faible', 2: 'Moyen', 3: 'Élevé'}
URGENCY = {1: 'Basse', 2: 'Moyenne', 3: 'Haute'}


def current_month():
    t = timezone.localdate()
    return date(t.year, t.month, 1)


def pool_for(region):
    pool, _ = Pool.objects.get_or_create(region=region, month=current_month())
    return pool


def pool_public(pool, viewer=None):
    import calendar

    t = timezone.localdate()
    last_day = calendar.monthrange(pool.month.year, pool.month.month)[1]
    days_left = max(0, (date(pool.month.year, pool.month.month, last_day) - t).days)
    months = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']
    funded = [
        {'name': a.credit_request.borrower.first_name + ' ' + a.credit_request.borrower.last_name[:1] + '.',
         'project': a.credit_request.purpose[:60], 'amount': float(a.amount), 'rank': a.rank}
        for a in pool.allocations.select_related('credit_request__borrower').order_by('rank')
    ]
    return {
        'id': pool.id, 'region': pool.region, 'month': f'{months[pool.month.month - 1]} {pool.month.year}',
        'collected': float(pool.collected), 'allocated': float(pool.allocated), 'goal': float(pool.goal),
        'donors': pool.donations.values('donor_name').distinct().count(), 'daysLeft': days_left,
        'allocatedAt': pool.allocated_at.isoformat() if pool.allocated_at else None,
        'candidates': [
            {'id': str(r.id), 'name': f'{r.borrower.first_name} {r.borrower.last_name[:1]}.', 'project': r.purpose[:60],
             'amount': float(r.amount), 'impact': LEVEL[r.local_impact], 'urgency': URGENCY[r.urgency], 'priority': priority(r)}
            for r in candidates(pool)
        ],
        'funded': funded,
        'recent_donations': [
            {'name': 'Anonyme' if d.anonymous else d.donor_name, 'amount': float(d.amount), 'at': d.created_at.isoformat()}
            for d in pool.donations.all()[:6]
        ],
        'can_allocate': bool(viewer and (viewer.role == 'org' or viewer.is_superuser)),
    }


class CurrentPoolView(APIView):
    def get(self, request):
        region = request.query_params.get('region') or request.user.region or 'Tunis'
        return Response(pool_public(pool_for(region), request.user))


class DonateView(APIView):
    def post(self, request, pk):
        pool = Pool.objects.filter(pk=pk).first()
        if not pool:
            return Response({'detail': 'Fonds introuvable.'}, status=404)
        try:
            amount = Decimal(str(request.data.get('amount')))
        except (InvalidOperation, TypeError):
            raise serializers.ValidationError({'amount': 'Montant invalide.'})
        if not (Decimal('5') <= amount <= Decimal('100000')):
            raise serializers.ValidationError({'amount': 'Entre 5 et 100 000 TND.'})
        tx = kashy_client.debit(request.user.phone, amount, reference=f'DON-{pool.id}')
        Donation.objects.create(
            pool=pool, donor=request.user, donor_name=request.user.display_name, amount=amount,
            anonymous=bool(request.data.get('anonymous')), kashy_tx=tx['tx_id'],
        )
        audit(request.user, 'pool.donation', pool, amount=str(amount))
        return Response(pool_public(pool, request.user), status=201)


class AllocateView(APIView):
    permission_classes = [IsOrg]

    def post(self, request, pk):
        pool = Pool.objects.filter(pk=pk).first()
        if not pool:
            return Response({'detail': 'Fonds introuvable.'}, status=404)
        if request.user.region and pool.region != request.user.region and not request.user.is_superuser:
            return Response({'detail': 'Ce fonds n’est pas dans votre région.'}, status=403)
        funded = allocate(pool, request.user)
        for r in funded:
            recompute(r.borrower)
        audit(request.user, 'pool.allocated', pool, funded=len(funded))
        return Response(pool_public(pool, request.user) | {'funded_now': len(funded)})
