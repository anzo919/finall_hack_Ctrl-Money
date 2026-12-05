from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User, normalize_phone
from common.models import AuditEvent, audit
from common.permissions import IsBorrower
from profiles.models import get_profile
from scoring.services import latest_score, recompute

from .models import GarantDocument, GarantProfile, GroupMembership, GuaranteeGroup, GuaranteeRequest

WALLET_ROUTE_MIN_VOLUME = 3000  # TND / month on Kashy — concept doc: "in some cases a strong wallet history is enough"


def _decimal(value, field):
    try:
        d = Decimal(str(value))
    except (InvalidOperation, TypeError):
        raise serializers.ValidationError({field: 'Montant invalide.'})
    if d <= 0:
        raise serializers.ValidationError({field: 'Le montant doit être positif.'})
    return d


# ---------- Garant side ----------

def garant_public(g: GarantProfile):
    u = g.user
    history = [
        {'title': e.action, 'subtitle': timezone.localtime(e.created_at).strftime('%d/%m/%Y • %H:%M'), 'status': 'done'}
        for e in AuditEvent.objects.filter(subject_type='GarantProfile', subject_id=str(g.pk)).order_by('created_at')
    ]
    titles = {'garant.created': 'Profil créé', 'garant.document_added': 'Document ajouté', 'garant.submitted': 'Documents soumis',
              'garant.validated': 'Validation du profil'}
    for h in history:
        h['title'] = titles.get(h['title'], h['title'])
    return {
        'name': u.display_name, 'phone': u.phone, 'email': u.email, 'address': g.address or u.region,
        'role': g.function, 'company': g.company, 'status': g.status, 'validation_route': g.validation_route,
        'monthly_income': float(g.monthly_income), 'commitments': g.commitments,
        'capacity': float(g.capacity), 'committed': float(g.committed), 'stability': g.stability,
        'documents': [
            {'id': d.id, 'title': d.title, 'status': d.status, 'verifiedAt': timezone.localtime(d.verified_at).strftime('%d/%m/%Y'), 'url': d.file.url}
            for d in g.documents.all()
        ],
        'history': history,
    }


def _my_garant(user, create=False):
    if create:
        g, created = GarantProfile.objects.get_or_create(user=user)
        if created:
            audit(user, 'garant.created', g)
        return g
    return GarantProfile.objects.filter(user=user).first()


class GarantProfileView(APIView):
    parser_classes = [JSONParser, FormParser, MultiPartParser]

    def get(self, request):
        g = _my_garant(request.user)
        return Response(garant_public(g) if g else {'status': 'none'})

    def patch(self, request):
        g = _my_garant(request.user, create=True)
        if g.status == 'active':
            raise serializers.ValidationError({'detail': 'Profil déjà validé.'})
        for f in ('function', 'company', 'address', 'commitments'):
            if f in request.data:
                setattr(g, f, str(request.data[f])[:160])
        if 'monthly_income' in request.data:
            g.monthly_income = _decimal(request.data['monthly_income'], 'monthly_income')
        g.save()
        return Response(garant_public(g))


class GarantDocumentView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        g = _my_garant(request.user, create=True)
        f = request.FILES.get('file')
        title = str(request.data.get('title', '')).strip()[:120]
        if not f or not title:
            raise serializers.ValidationError({'file': 'Titre et fichier requis.'})
        doc = GarantDocument.objects.create(garant=g, title=title, file=f)
        audit(request.user, 'garant.document_added', g, title=doc.title)
        return Response(garant_public(g), status=201)


class GarantSubmitView(APIView):
    """
    Validation workflow. Two routes, as in the concept doc:
    - documents: function + income + at least 2 supporting documents
    - wallet: a strong Kashy history (monthly volume above the threshold)
    The hackathon build validates automatically; an admin review queue goes here later.
    """

    def post(self, request):
        g = _my_garant(request.user, create=True)
        profile = get_profile(request.user)
        wallet_ok = profile.kashy_status == 'linked' and profile.kashy_summary.get('monthly_volume', 0) >= WALLET_ROUTE_MIN_VOLUME
        docs_ok = g.function and g.monthly_income > 0 and g.documents.count() >= 2
        if not (docs_ok or wallet_ok):
            raise serializers.ValidationError(
                {'detail': 'Ajoutez votre fonction, votre revenu et au moins 2 justificatifs (fiches de paie, extraits bancaires…).'}
            )
        g.status = 'active'
        g.validation_route = 'documents' if docs_ok else 'wallet'
        g.submitted_at = g.validated_at = timezone.now()
        g.save()
        audit(request.user, 'garant.submitted', g)
        audit(request.user, 'garant.validated', g, route=g.validation_route)
        return Response(garant_public(g))


def request_public(r: GuaranteeRequest, viewer):
    other = r.garant if viewer == r.borrower else r.borrower
    return {
        'id': r.id, 'status': r.status, 'amount': float(r.amount), 'duration': f'{r.duration_months} mois',
        'duration_months': r.duration_months, 'institution': r.institution_name or '—', 'message': r.message,
        'created_at': r.created_at.isoformat(),
        'from': r.borrower.display_name, 'to': r.garant.display_name,
        'activity': ' · '.join(x for x in (r.borrower.activity, r.borrower.region) if x),
        'score': latest_score(r.borrower), 'other_name': other.display_name,
    }


class IncomingRequestsView(APIView):
    def get(self, request):
        qs = GuaranteeRequest.objects.filter(garant=request.user).select_related('borrower', 'garant')
        return Response([request_public(r, request.user) for r in qs])


class DecideRequestView(APIView):
    def post(self, request, pk, decision):
        if decision not in ('accept', 'decline'):
            return Response({'detail': 'Action inconnue.'}, status=404)
        with transaction.atomic():
            r = GuaranteeRequest.objects.select_for_update().filter(pk=pk, garant=request.user, status='pending').first()
            if not r:
                return Response({'detail': 'Demande introuvable ou déjà traitée.'}, status=404)
            g = _my_garant(request.user)
            if decision == 'accept':
                if not g or g.status != 'active':
                    raise serializers.ValidationError({'detail': 'Votre profil de garant doit être validé.'})
                if g.committed + r.amount > g.capacity:
                    raise serializers.ValidationError({'detail': 'Ce montant dépasse votre capacité de garantie restante.'})
            r.status = 'accepted' if decision == 'accept' else 'declined'
            r.decided_at = timezone.now()
            r.save(update_fields=['status', 'decided_at'])
        audit(request.user, f'guarantee.{r.status}', r, borrower=r.borrower_id)
        recompute(r.borrower)
        return Response(request_public(r, request.user))


# ---------- Borrower side ----------

class OutgoingRequestsView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request):
        qs = GuaranteeRequest.objects.filter(borrower=request.user).select_related('borrower', 'garant')
        return Response([request_public(r, request.user) for r in qs])

    def post(self, request):
        phone = normalize_phone(request.data.get('garant_phone', ''))
        garant = User.objects.filter(phone=phone).exclude(pk=request.user.pk).first()
        g = getattr(garant, 'garant_profile', None) if garant else None
        if not g or g.status != 'active':
            raise serializers.ValidationError({'garant_phone': 'Aucun garant validé avec ce numéro.'})
        amount = _decimal(request.data.get('amount'), 'amount')
        if GuaranteeRequest.objects.filter(borrower=request.user, garant=garant, status='pending').exists():
            raise serializers.ValidationError({'garant_phone': 'Une demande est déjà en attente chez ce garant.'})
        r = GuaranteeRequest.objects.create(
            borrower=request.user, garant=garant, amount=amount,
            duration_months=int(request.data.get('duration_months') or 24),
            institution_name=str(request.data.get('institution_name', ''))[:120],
            message=str(request.data.get('message', ''))[:1000],
        )
        audit(request.user, 'guarantee.requested', r, garant=garant.id)
        return Response(request_public(r, request.user), status=201)


class CancelRequestView(APIView):
    permission_classes = [IsBorrower]

    def post(self, request, pk):
        updated = GuaranteeRequest.objects.filter(pk=pk, borrower=request.user, status='pending').update(status='cancelled')
        return Response({'cancelled': bool(updated)})


# ---------- Guarantee Groups ----------

def group_public(group):
    members = []
    for m in group.memberships.select_related('user').order_by('-role', 'id'):
        members.append({
            'id': m.user_id, 'name': m.user.display_name, 'role': m.get_role_display().split(' / ')[0] if m.role == 'coordinator' else 'Membre',
            'status': m.status, 'score': latest_score(m.user) if m.status == 'active' else None,
        })
    active = [m['score'] for m in members if m['status'] == 'active']
    combined = round(sum(active) / len(active)) if active else 0
    max_credit = 25000 if combined >= 80 else 15000 if combined >= 65 else 8000 if combined >= 50 else 3000
    return {'id': group.id, 'name': group.name, 'region': group.region, 'members': members,
            'combinedScore': combined, 'maxCredit': max_credit, 'activeCount': len(active)}


class MyGroupView(APIView):
    def get(self, request):
        m = GroupMembership.objects.filter(user=request.user, status='active').select_related('group').first()
        invites = GroupMembership.objects.filter(user=request.user, status='invited').select_related('group', 'invited_by')
        return Response({
            'group': group_public(m.group) if m else None,
            'invitations': [{'group_id': i.group_id, 'name': i.group.name, 'invited_by': i.invited_by.display_name if i.invited_by else ''} for i in invites],
        })

    def post(self, request):
        if GroupMembership.objects.filter(user=request.user, status='active').exists():
            raise serializers.ValidationError({'detail': 'Vous faites déjà partie d’un groupe.'})
        name = str(request.data.get('name', '')).strip()[:120]
        if len(name) < 3:
            raise serializers.ValidationError({'name': 'Donnez un nom au groupe.'})
        group = GuaranteeGroup.objects.create(name=name, region=request.user.region, created_by=request.user)
        GroupMembership.objects.create(group=group, user=request.user, role='coordinator', status='active', joined_at=timezone.now())
        audit(request.user, 'group.created', group)
        recompute(request.user)
        return Response(group_public(group), status=201)


class GroupInviteView(APIView):
    def post(self, request, pk):
        mine = GroupMembership.objects.filter(group_id=pk, user=request.user, status='active').first()
        if not mine:
            return Response({'detail': 'Groupe introuvable.'}, status=404)
        invitee = User.objects.filter(phone=normalize_phone(request.data.get('phone', ''))).exclude(pk=request.user.pk).first()
        if not invitee:
            raise serializers.ValidationError({'phone': 'Aucun compte avec ce numéro.'})
        if GroupMembership.objects.filter(user=invitee, status='active').exists():
            raise serializers.ValidationError({'phone': 'Cette personne fait déjà partie d’un groupe.'})
        GroupMembership.objects.get_or_create(group_id=pk, user=invitee, defaults={'invited_by': request.user})
        audit(request.user, 'group.invited', mine.group, invitee=invitee.id)
        return Response(group_public(mine.group))


class GroupJoinView(APIView):
    def post(self, request, pk):
        m = GroupMembership.objects.filter(group_id=pk, user=request.user, status='invited').first()
        if not m or GroupMembership.objects.filter(user=request.user, status='active').exists():
            return Response({'detail': 'Invitation introuvable.'}, status=404)
        m.status = 'active'
        m.joined_at = timezone.now()
        m.save(update_fields=['status', 'joined_at'])
        audit(request.user, 'group.joined', m.group)
        for other in m.group.memberships.filter(status='active').select_related('user'):
            recompute(other.user)
        return Response(group_public(m.group))
