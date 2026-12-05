from django.db import transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from common.jobs import create_job, enqueue
from common.models import Job, audit
from common.permissions import IsBorrower
from common.views import job_status_response
from integrations import bank_client, kashy_client
from scoring.services import recompute

from .models import ProfileFact, get_profile


def profile_public(profile):
    from documents.graph import live_graph

    return {
        'project_description': profile.project_description,
        'identity_status': profile.identity_status,
        'kashy_status': profile.kashy_status,
        'kashy_wallet_id': profile.kashy_wallet_id,
        'kashy_summary': profile.kashy_summary,
        'bank_status': profile.bank_status,
        'bank_name': profile.bank_name,
        'bank_report': profile.bank_report,
        'activity_map': live_graph(profile.user, profile),
        'banks': bank_client.BANKS,
    }


class ProfileView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request):
        return Response(profile_public(get_profile(request.user)))

    def patch(self, request):
        profile = get_profile(request.user)
        text = str(request.data.get('project_description', '')).strip()[:2000]
        profile.project_description = text
        profile.save(update_fields=['project_description', 'updated_at'])
        recompute(request.user)
        return Response(profile_public(profile))


class IdentityView(APIView):
    """Both faces of the CIN, in any order. A real KYC check goes here; the hackathon build accepts two clear images."""

    permission_classes = [IsBorrower]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        photos = [request.FILES.get('id_photo'), request.FILES.get('id_photo_2')]
        if not all(f and (f.content_type or '').startswith('image/') for f in photos):
            raise serializers.ValidationError({'id_photo': 'Les deux faces de la CIN sont requises.'})
        profile = get_profile(request.user)
        profile.id_photo, profile.id_photo_2 = photos
        profile.identity_status = 'verified'
        profile.save(update_fields=['id_photo', 'id_photo_2', 'identity_status', 'updated_at'])
        audit(request.user, 'identity.verified', profile)
        recompute(request.user)
        return Response(profile_public(profile))


class KashyConnectView(APIView):
    permission_classes = [IsBorrower]

    def post(self, request):
        profile = get_profile(request.user)
        wallet = kashy_client.link_wallet(request.user.phone, create=bool(request.data.get('create')))
        profile.kashy_status = 'linked'
        profile.kashy_wallet_id = wallet['wallet_id']
        profile.kashy_summary = kashy_client.activity_summary(request.user.phone)
        profile.save(update_fields=['kashy_status', 'kashy_wallet_id', 'kashy_summary', 'updated_at'])
        audit(request.user, 'kashy.linked', profile, wallet=wallet['wallet_id'])
        recompute(request.user)
        return Response(profile_public(profile))


class BankVerifyView(APIView):
    permission_classes = [IsBorrower]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        bank = request.data.get('bank_name')
        if bank not in bank_client.BANKS:
            raise serializers.ValidationError({'bank_name': 'Choisissez votre banque dans la liste.'})
        with transaction.atomic():
            profile = get_profile(request.user)
            profile.bank_name = bank
            profile.bank_status = 'pending'
            profile.save(update_fields=['bank_name', 'bank_status', 'updated_at'])
            job = create_job(request.user, 'BANK_VERIFY', profile, {'delay': 1.5})
            enqueue(job)
        audit(request.user, 'bank.verification_requested', profile, bank=bank)
        return Response(job.public(), status=202)

    def get(self, request):
        profile = get_profile(request.user)
        job = Job.objects.filter(kind='BANK_VERIFY', subject_type='BorrowerProfile', subject_id=str(profile.pk)).first()
        return job_status_response(job)


class FactListView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request):
        qs = request.user.facts.all()
        if request.query_params.get('status'):
            qs = qs.filter(status=request.query_params['status'])
        return Response([f.public() for f in qs])


class FactDecisionView(APIView):
    permission_classes = [IsBorrower]

    def post(self, request, pk=None, decision=None):
        status = {'confirm': 'confirmed', 'reject': 'rejected'}.get(decision)
        if not status:
            return Response({'detail': 'Action inconnue.'}, status=404)
        qs = request.user.facts.filter(status='proposed')
        if pk is not None:
            qs = qs.filter(pk=pk)
            if not qs.exists():
                return Response({'detail': 'Introuvable.'}, status=404)
        count = qs.update(status=status, decided_at=timezone.now())
        audit(request.user, f'facts.{status}', None, count=count, fact=pk)
        score = recompute(request.user)
        return Response({'updated': count, 'score': score['score']})
