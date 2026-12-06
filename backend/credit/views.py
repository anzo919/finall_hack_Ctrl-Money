from datetime import date
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from common.models import audit
from common.permissions import IsBorrower, IsLenderAgent
from integrations import kashy_client
from scoring.services import recompute, score_for

from .models import CreditRequest, Offer
from . import services
from .services import LENDER_STAGES, client_timeline, lender_stage_index, sla


def offer_public(o, score=None):
    eligible = score is None or score >= o.min_score
    return {
        'id': o.id, 'institution': o.institution.name, 'initials': o.institution.initials, 'product': o.product,
        'minAmount': float(o.min_amount), 'maxAmount': float(o.max_amount),
        'duration': f'{o.min_months} à {o.max_months} mois', 'min_months': o.min_months, 'max_months': o.max_months,
        'rate': o.rate_label, 'fees': o.fees_label, 'min_score': o.min_score, 'eligible': eligible,
    }


def _terms(r):
    return {
        'approved_amount': float(r.final_amount), 'approved_months': r.final_months,
        'monthly_installment': float(r.monthly_installment), 'conditions': r.conditions,
    }


def request_public(r):
    """What the client sees. Never put instruction notes, the opinion, the minutes or agent names here."""
    data = {
        'id': str(r.id), 'status': r.status, 'status_label': r.get_status_display(),
        'amount': float(r.amount), 'duration_months': r.duration_months, 'purpose': r.purpose,
        'institution': r.institution.name if r.institution else None,
        'offer': offer_public(r.offer) if r.offer else None,
        'social': r.social, 'funding_source': r.funding_source, 'is_renewal': r.is_renewal,
        'created_at': r.created_at.isoformat(), 'monthly_installment': float(r.monthly_installment),
        'decision_due': r.decision_due.isoformat() if r.decision_due else None,
        'visit_date': r.visit_date.isoformat() if r.visit_date and not r.visit_done else None,
        'client_message': r.client_message if r.decision else '',
        'requested_items': r.requested_items if r.status == 'POSTPONED' else [],
        'client_reply': r.client_reply,
        'timeline': client_timeline(r),
        'history': [{'label': e.label, 'at': e.at.isoformat()} for e in r.events.all() if e.public],
    }
    if r.decision == 'accord' or r.funding_source == 'pool' and r.status in ('DISBURSED', 'CLOSED'):
        data['terms'] = _terms(r)
    if r.status in ('CONTRACT', 'PAYMENT', 'DISBURSED', 'CLOSED'):
        signed = {s.signer_id: s.signed_at for s in r.signatures.all()}
        data['signers'] = [
            {'name': s['name'], 'role': s['role'], 'signed': s['user_id'] in signed, 'is_me': s['user_id'] == r.borrower_id}
            for s in r.signers
        ]
    if r.status in ('DISBURSED', 'CLOSED'):
        data['kashy_tx'] = r.kashy_tx
        data['installments'] = [
            {'number': i.number, 'due_date': i.due_date.isoformat(), 'amount': float(i.amount), 'paid': bool(i.paid_at)}
            for i in r.installments.all()
        ]
    return data


def request_lender(r, agent, detail=False):
    """The institution's view: the client's view plus the internal work and the frozen file."""
    data = request_public(r) | {
        'borrower': {'name': r.borrower.display_name, 'region': r.borrower.region, 'activity': r.borrower.activity},
        'score': (r.file_snapshot.get('score') or {}).get('score'),
        'stage_index': lender_stage_index(r), 'stages': [label for _, label in LENDER_STAGES],
        'sla': sla(r),
    }
    if detail:
        name = lambda u: u.display_name if u else None  # noqa: E731
        data['file'] = r.file_snapshot
        data['internal'] = {
            'instructed_by': name(r.instructed_by),
            'visit_date': r.visit_date.isoformat() if r.visit_date else None, 'visit_done': r.visit_done,
            'visit_notes': r.visit_notes, 'morality_notes': r.morality_notes, 'analysis_notes': r.analysis_notes,
            'opinion': r.opinion or None,
            'decision': r.decision, 'committee_minutes': r.committee_minutes, 'decided_by': name(r.decided_by),
            'decided_at': r.decided_at.isoformat() if r.decided_at else None,
            'validated_by': name(r.validated_by),
            'can_validate_payment': r.status == 'PAYMENT' and r.decided_by_id != agent.id,
            'events': [
                {'label': e.label, 'at': e.at.isoformat(), 'actor': name(e.actor), 'public': e.public}
                for e in r.events.select_related('actor')
            ],
        }
        data['terms'] = _terms(r)
    return data


def _amount(value):
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError):
        raise serializers.ValidationError({'amount': 'Montant invalide.'})


def create_request(user, d):
    """Check and submit a credit request. Shared by the request form and the assistant (assistant/tools.py)."""
    if user.credit_requests.filter(status__in=CreditRequest.ACTIVE).exists():
        raise serializers.ValidationError({'detail': 'Vous avez déjà une demande en cours.'})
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
        if score_for(user, offer.institution.weights)['score'] < offer.min_score:
            raise serializers.ValidationError({'offer': 'Votre score ne permet pas encore cette offre.'})

    return services.submit(
        user, offer=offer, amount=amount, months=months, purpose=purpose[:2000], social=social,
        urgency=max(1, min(3, int(d.get('urgency') or 2))), local_impact=max(1, min(3, int(d.get('local_impact') or 2))),
    )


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
        r = create_request(request.user, request.data)
        return Response(request_public(r), status=201)


class BorrowerRequestDetailView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request, pk):
        r = request.user.credit_requests.filter(pk=pk).first()
        return Response(request_public(r)) if r else Response({'detail': 'Introuvable.'}, status=404)


class BorrowerActionView(APIView):
    """reply (to an ajournement), accept / decline the offer, sign the contract, withdraw the request."""

    permission_classes = [IsBorrower]

    def post(self, request, pk, action):
        with transaction.atomic():
            r = request.user.credit_requests.select_for_update().filter(pk=pk).first()
            if not r:
                return Response({'detail': 'Introuvable.'}, status=404)
            if action == 'reply':
                services.client_reply(r, request.user, str(request.data.get('reply', '')))
            elif action == 'accept-offer':
                services.accept_offer(r, request.user)
            elif action == 'decline-offer':
                services.decline_offer(r, request.user)
            elif action == 'withdraw':
                services.withdraw(r, request.user, str(request.data.get('reason', '')).strip())
            elif action == 'sign':
                if not request.data.get('read_contract'):
                    raise serializers.ValidationError({'read_contract': 'Confirmez avoir lu le contrat.'})
                services.sign_contract(r, request.user)
            else:
                return Response({'detail': 'Action inconnue.'}, status=404)
        return Response(request_public(r))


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
        services.close_if_repaid(r)
        score = recompute(request.user)
        return Response(request_public(r) | {'new_score': score['score']})


# ---------- Garants: contracts to co-sign ----------

class GarantContractsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = CreditRequest.objects.filter(status='CONTRACT').select_related('borrower', 'institution')
        mine = [r for r in qs if any(s['user_id'] == request.user.id and s['role'] == 'garant' for s in r.signers)]
        signed = set(request.user.contract_signatures.values_list('request_id', flat=True))
        return Response([
            {'id': str(r.id), 'borrower': r.borrower.display_name, 'institution': r.institution.name if r.institution else None,
             **_terms(r), 'signed': r.id in signed}
            for r in mine
        ])


class GarantSignView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not request.data.get('read_contract'):
            raise serializers.ValidationError({'read_contract': 'Confirmez avoir lu le contrat.'})
        with transaction.atomic():
            r = CreditRequest.objects.select_for_update().filter(pk=pk).first()
            if not r:
                return Response({'detail': 'Introuvable.'}, status=404)
            services.sign_contract(r, request.user)
        return Response({'ok': True, 'status': r.status})


# ---------- Lender side ----------

def _lender_qs(user):
    return CreditRequest.objects.filter(institution_id=user.institution_id).select_related(
        'borrower', 'offer__institution', 'institution', 'instructed_by', 'decided_by', 'validated_by')


class LenderQueueView(APIView):
    permission_classes = [IsLenderAgent]

    def get(self, request):
        qs = _lender_qs(request.user)
        if request.query_params.get('status'):
            qs = qs.filter(status=request.query_params['status'])
        return Response([request_lender(r, request.user) for r in qs])


class LenderRequestDetailView(APIView):
    permission_classes = [IsLenderAgent]

    def get(self, request, pk):
        r = _lender_qs(request.user).filter(pk=pk).first()
        if not r:
            return Response({'detail': 'Introuvable.'}, status=404)
        services.start_instruction(r, request.user)
        return Response(request_lender(r, request.user, detail=True))


def _date(value):
    if not value:
        return None
    try:
        return date.fromisoformat(str(value))
    except ValueError:
        raise serializers.ValidationError({'visit_date': 'Date invalide.'})


class LenderActionView(APIView):
    """instruction (save the visit / moral check / analysis), opinion, committee, validate-payment."""

    permission_classes = [IsLenderAgent]

    def post(self, request, pk, action):
        d = request.data
        with transaction.atomic():
            r = CreditRequest.objects.select_for_update().filter(pk=pk, institution_id=request.user.institution_id).first()
            if not r:
                return Response({'detail': 'Introuvable.'}, status=404)
            if action == 'instruction':
                fields = {k: d[k] for k in services.INSTRUCTION_FIELDS if k in d}
                if 'visit_date' in fields:
                    fields['visit_date'] = _date(fields['visit_date'])
                if 'visit_done' in fields:
                    fields['visit_done'] = bool(fields['visit_done'])
                for k in ('visit_notes', 'morality_notes', 'analysis_notes'):
                    if k in fields:
                        fields[k] = str(fields[k])[:4000]
                services.save_instruction(r, request.user, fields)
            elif action == 'opinion':
                services.send_to_committee(
                    r, request.user, amount=_amount(d.get('amount')), months=int(d.get('duration_months') or 0),
                    conditions=str(d.get('conditions', ''))[:1000], note=str(d.get('note', ''))[:4000])
            elif action == 'committee':
                services.committee_decide(
                    r, request.user, decision=d.get('decision'),
                    amount=_amount(d['amount']) if d.get('amount') not in (None, '') else None,
                    months=int(d['duration_months']) if d.get('duration_months') else None,
                    conditions=str(d.get('conditions', ''))[:1000], minutes=str(d.get('minutes', ''))[:4000],
                    client_message=str(d.get('client_message', ''))[:1000],
                    requested_items=d.get('requested_items') or [])
            elif action == 'validate-payment':
                services.validate_payment(r, request.user)
            else:
                return Response({'detail': 'Action inconnue.'}, status=404)
        r.refresh_from_db()
        return Response(request_lender(r, request.user, detail=True))
