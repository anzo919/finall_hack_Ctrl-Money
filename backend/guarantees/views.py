from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User, normalize_phone
from common.jobs import create_job, enqueue
from common.models import AuditEvent, Job, audit, notify
from common.permissions import IsBorrower
from common.views import job_status_response
from scoring.services import latest_score, recompute

from .models import GarantDocument, GarantProfile, GroupMembership, GuaranteeGroup, GuaranteeRequest
from .services import GARANT_MIN_SCORE, garant_criteria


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
    criteria = garant_criteria(u, g)
    history = [
        {'title': e.action, 'subtitle': timezone.localtime(e.created_at).strftime('%d/%m/%Y • %H:%M'), 'status': 'done'}
        for e in AuditEvent.objects.filter(subject_type='GarantProfile', subject_id=str(g.pk)).order_by('created_at')
    ]
    titles = {'garant.created': 'Demande commencée', 'garant.document_added': 'Justificatif ajouté', 'garant.submitted': 'Demande envoyée',
              'garant.validated': 'Label garant accordé', 'garant.rejected': 'Demande à compléter'}
    for h in history:
        h['title'] = titles.get(h['title'], h['title'])
    return {
        'name': u.display_name, 'phone': u.phone, 'email': u.email, 'address': g.address or u.region,
        'role': g.function, 'company': g.company, 'status': g.status, 'validation_route': g.validation_route,
        'review_note': g.review_note, 'criteria': criteria, 'ready': all(c['done'] for c in criteria), 'min_score': GARANT_MIN_SCORE,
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
        if g:
            return Response(garant_public(g))
        criteria = garant_criteria(request.user, None)
        return Response({'status': 'none', 'documents': [], 'criteria': criteria, 'ready': all(c['done'] for c in criteria),
                         'min_score': GARANT_MIN_SCORE})

    def patch(self, request):
        g = _my_garant(request.user, create=True)
        if g.status in ('active', 'pending'):
            raise serializers.ValidationError({'detail': 'Demande déjà envoyée.' if g.status == 'pending' else 'Label déjà accordé.'})
        if g.status == 'rejected':
            g.status = 'draft'  # editing a refused request starts a new one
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
    The request for the garant label. Every criterion must hold (guarantees.services.garant_criteria);
    the request then waits for a review job that re-checks them and grants or refuses the label.
    GET is the light status endpoint the page polls while the request is under review.
    """

    def get(self, request):
        g = _my_garant(request.user)
        job = Job.objects.filter(kind='GARANT_REVIEW', subject_type='GarantProfile', subject_id=str(g.pk)).first() if g else None
        return job_status_response(job)

    def post(self, request):
        with transaction.atomic():
            g = _my_garant(request.user, create=True)
            if g.status in ('active', 'pending'):
                raise serializers.ValidationError({'detail': 'Demande déjà envoyée.' if g.status == 'pending' else 'Label déjà accordé.'})
            missing = [c['label'] for c in garant_criteria(request.user, g) if not c['done']]
            if missing:
                raise serializers.ValidationError({'detail': 'Il manque encore : ' + ', '.join(missing).lower() + '.'})
            g.status, g.review_note, g.submitted_at = 'pending', '', timezone.now()
            g.save(update_fields=['status', 'review_note', 'submitted_at'])
            audit(request.user, 'garant.submitted', g)
            job = create_job(request.user, 'GARANT_REVIEW', g, {'delay': 2})
            enqueue(job)
        return Response(garant_public(g) | {'job': job.public()}, status=202)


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
        name = request.user.display_name
        if r.status == 'accepted':
            notify(r.borrower, 'guarantee.accepted', f'{name} a accepté de se porter garant',
                   f'Garantie de {r.amount:.0f} TND · votre score a été mis à jour.', '/app/garants')
        else:
            notify(r.borrower, 'guarantee.declined', f'{name} a décliné votre demande de garantie',
                   f'Garantie de {r.amount:.0f} TND. Vous pouvez solliciter un autre garant.', '/app/garants')
        return Response(request_public(r, request.user))


# ---------- Borrower side ----------

def request_guarantee(user, d):
    """Ask a person with the garant label to vouch for `user`. Shared by the page and the assistant."""
    phone = normalize_phone(d.get('garant_phone', ''))
    garant = User.objects.filter(phone=phone).exclude(pk=user.pk).first()
    g = getattr(garant, 'garant_profile', None) if garant else None
    if not g or g.status != 'active':
        raise serializers.ValidationError({'garant_phone': 'Aucun garant validé avec ce numéro.'})
    amount = _decimal(d.get('amount'), 'amount')
    if GuaranteeRequest.objects.filter(borrower=user, garant=garant, status='pending').exists():
        raise serializers.ValidationError({'garant_phone': 'Une demande est déjà en attente chez ce garant.'})
    r = GuaranteeRequest.objects.create(
        borrower=user, garant=garant, amount=amount,
        duration_months=int(d.get('duration_months') or 24),
        institution_name=str(d.get('institution_name', ''))[:120],
        message=str(d.get('message', ''))[:1000],
    )
    audit(user, 'guarantee.requested', r, garant=garant.id)
    notify(garant, 'guarantee.requested', f'{user.display_name} vous demande de vous porter garant',
           f'Garantie de {amount:.0f} TND sur {r.duration_months} mois.', '/garant')
    return r


class OutgoingRequestsView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request):
        qs = GuaranteeRequest.objects.filter(borrower=request.user).select_related('borrower', 'garant')
        return Response([request_public(r, request.user) for r in qs])

    def post(self, request):
        r = request_guarantee(request.user, request.data)
        return Response(request_public(r, request.user), status=201)


class CancelRequestView(APIView):
    permission_classes = [IsBorrower]

    def post(self, request, pk):
        r = GuaranteeRequest.objects.filter(pk=pk, borrower=request.user, status='pending').first()
        updated = GuaranteeRequest.objects.filter(pk=pk, borrower=request.user, status='pending').update(status='cancelled')
        if updated and r:
            notify(r.garant, 'guarantee.cancelled', f'{request.user.display_name} a annulé sa demande de garantie',
                   f'Garantie de {r.amount:.0f} TND.', '/garant')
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
        notify(invitee, 'group.invited', f'{request.user.display_name} vous invite dans « {mine.group.name} »',
               'Rejoignez le groupe de garantie pour renforcer votre score.', '/app/group')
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
