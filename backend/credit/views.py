from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from common.models import audit
from common.permissions import IsBorrower, IsLenderAgent
from integrations import kashy_client
from scoring.services import recompute, score_for

from .models import CreditRequest, Offer
from .services import build_file, disburse, timeline


def offer_public(o, score=None):
    eligible = score is None or score >= o.min_score
    return {
        'id': o.id, 'institution': o.institution.name, 'initials': o.institution.initials, 'product': o.product,
        'minAmount': float(o.min_amount), 'maxAmount': float(o.max_amount),
        'duration': f'{o.min_months} à {o.max_months} mois', 'min_months': o.min_months, 'max_months': o.max_months,
        'rate': o.rate_label, 'fees': o.fees_label, 'min_score': o.min_score, 'eligible': eligible,
    }


def request_public(r, detail=False):
    data = {
        'id': str(r.id), 'status': r.status, 'status_label': r.get_status_display(),
        'amount': float(r.amount), 'duration_months': r.duration_months, 'purpose': r.purpose,
        'institution': r.institution.name if r.institution else None,
        'offer': offer_public(r.offer) if r.offer else None,
        'social': r.social, 'funding_source': r.funding_source, 'decision_note': r.decision_note,
        'created_at': r.created_at.isoformat(), 'monthly_installment': float(r.monthly_installment),
        'borrower': {'name': r.borrower.display_name, 'region': r.borrower.region, 'activity': r.borrower.activity},
        'score': (r.file_snapshot.get('score') or {}).get('score'),
        'timeline': timeline(r),
    }
    if r.status == 'DISBURSED':
        data['installments'] = [
            {'number': i.number, 'due_date': i.due_date.isoformat(), 'amount': float(i.amount), 'paid': bool(i.paid_at)}
            for i in r.installments.all()
        ]
    if detail:
        data['file'] = r.file_snapshot
    return data


def _amount(value):
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError):
        raise serializers.ValidationError({'amount': 'Montant invalide.'})


class RecommendedOffersView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request):
        score = score_for(request.user)['score']
        offers = Offer.objects.filter(active=True).select_related('institution')
        ranked = sorted(offers, key=lambda o: (score < o.min_score, -float(o.max_amount)))
        data = [offer_public(o, score) for o in ranked]
        best = next((o for o in data if o['eligible']), None)
        if best:
            best['recommended'] = True
        return Response({'score': score, 'offers': data})


class BorrowerRequestsView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request):
        return Response([request_public(r) for r in request.user.credit_requests.select_related('offer__institution', 'institution')])

    def post(self, request):
        d = request.data
        if not d.get('consent'):
            raise serializers.ValidationError({'consent': 'Votre accord est nécessaire pour partager votre dossier.'})
        purpose = str(d.get('purpose', '')).strip()
        if len(purpose) < 10:
            raise serializers.ValidationError({'purpose': 'Expliquez en une phrase à quoi servira le crédit.'})
        amount = _amount(d.get('amount'))
        months = int(d.get('duration_months') or 12)
        social = bool(d.get('social'))
        offer = None
        if social:
            if amount <= 0 or amount > 10000:
                raise serializers.ValidationError({'amount': 'Le fonds solidaire finance jusqu’à 10 000 TND.'})
        else:
            offer = Offer.objects.filter(pk=d.get('offer'), active=True).select_related('institution').first()
            if not offer:
                raise serializers.ValidationError({'offer': 'Choisissez une offre.'})
            if not (offer.min_amount <= amount <= offer.max_amount):
                raise serializers.ValidationError({'amount': f'Entre {offer.min_amount:.0f} et {offer.max_amount:.0f} TND pour cette offre.'})
            if not (offer.min_months <= months <= offer.max_months):
                raise serializers.ValidationError({'duration_months': f'Entre {offer.min_months} et {offer.max_months} mois.'})
            if score_for(request.user, offer.institution.weights)['score'] < offer.min_score:
                raise serializers.ValidationError({'offer': 'Votre score ne permet pas encore cette offre.'})
        if request.user.credit_requests.filter(status__in=('SUBMITTED', 'EVALUATING')).exists():
            raise serializers.ValidationError({'detail': 'Vous avez déjà une demande en cours.'})

        institution = offer.institution if offer else None
        r = CreditRequest.objects.create(
            borrower=request.user, offer=offer, institution=institution, amount=amount, duration_months=months,
            purpose=purpose[:2000], social=social, funding_source='pool' if social else 'lender',
            urgency=max(1, min(3, int(d.get('urgency') or 2))), local_impact=max(1, min(3, int(d.get('local_impact') or 2))),
            consent_at=timezone.now(), file_snapshot=build_file(request.user, institution),
        )
        audit(request.user, 'credit.submitted', r, institution=institution.name if institution else 'pool')
        return Response(request_public(r), status=201)


class BorrowerRequestDetailView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request, pk):
        r = request.user.credit_requests.filter(pk=pk).first()
        return Response(request_public(r)) if r else Response({'detail': 'Introuvable.'}, status=404)


class RepayView(APIView):
    """Pay the next installment from the Kashy wallet."""

    permission_classes = [IsBorrower]

    def post(self, request, pk):
        r = request.user.credit_requests.filter(pk=pk, status='DISBURSED').first()
        nxt = r.installments.filter(paid_at__isnull=True).first() if r else None
        if not nxt:
            return Response({'detail': 'Aucune échéance à payer.'}, status=400)
        tx = kashy_client.debit(request.user.phone, nxt.amount, reference=f'REPAY-{r.id}-{nxt.number}')
        nxt.paid_at = timezone.now()
        nxt.kashy_tx = tx['tx_id']
        nxt.save(update_fields=['paid_at', 'kashy_tx'])
        audit(request.user, 'credit.installment_paid', r, number=nxt.number)
        score = recompute(request.user)
        return Response(request_public(r) | {'new_score': score['score']})


# ---------- Lender side ----------

def _lender_qs(user):
    return CreditRequest.objects.filter(institution_id=user.institution_id).select_related('borrower', 'offer__institution', 'institution')


class LenderQueueView(APIView):
    permission_classes = [IsLenderAgent]

    def get(self, request):
        qs = _lender_qs(request.user)
        if request.query_params.get('status'):
            qs = qs.filter(status=request.query_params['status'])
        return Response([request_public(r) for r in qs])


class LenderRequestDetailView(APIView):
    permission_classes = [IsLenderAgent]

    def get(self, request, pk):
        r = _lender_qs(request.user).filter(pk=pk).first()
        if not r:
            return Response({'detail': 'Introuvable.'}, status=404)
        if r.status == 'SUBMITTED':
            r.status = 'EVALUATING'
            r.evaluated_at = timezone.now()
            r.save(update_fields=['status', 'evaluated_at'])
            audit(request.user, 'credit.evaluating', r)
        return Response(request_public(r, detail=True))


class LenderDecisionView(APIView):
    permission_classes = [IsLenderAgent]

    def post(self, request, pk, action):
        with transaction.atomic():
            r = _lender_qs(request.user).select_for_update().filter(pk=pk).first()
            if not r:
                return Response({'detail': 'Introuvable.'}, status=404)
            if action in ('approve', 'reject'):
                if r.status not in ('SUBMITTED', 'EVALUATING'):
                    raise serializers.ValidationError({'detail': 'Cette demande a déjà une décision.'})
                r.status = 'APPROVED' if action == 'approve' else 'REJECTED'
                r.decision_note = str(request.data.get('note', ''))[:1000]
                r.decided_by = request.user
                r.decided_at = timezone.now()
                r.evaluated_at = r.evaluated_at or r.decided_at
                r.save()
            elif action == 'disburse':
                if r.status != 'APPROVED':
                    raise serializers.ValidationError({'detail': 'Seule une demande approuvée peut être versée.'})
                disburse(r, request.user)
            else:
                return Response({'detail': 'Action inconnue.'}, status=404)
        audit(request.user, f'credit.{action}', r)
        return Response(request_public(r, detail=True))
