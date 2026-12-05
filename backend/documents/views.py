from django.conf import settings
from django.db import transaction
from rest_framework import serializers
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from common import jobs
from common.models import Job, audit
from common.permissions import IsBorrower
from common.throttling import HeavyActionThrottle
from common.views import job_status_response

from .models import AnalysisBatch, Document

ALLOWED = ('image/', 'application/pdf')
MAX_BYTES = 15 * 1024 * 1024


def batch_job(batch):
    return Job.objects.filter(kind='ANALYZE_DOCS', subject_type='AnalysisBatch', subject_id=str(batch.pk)).first()


def batch_public(batch):
    job = batch_job(batch)
    return {
        'id': str(batch.id),
        'created_at': batch.created_at.isoformat(),
        'engine': batch.engine,
        'transcript': batch.transcript,
        'documents': [d.public() for d in batch.documents.all()],
        'job': job.public() if job else None,
    }


class BatchCreateView(APIView):
    permission_classes = [IsBorrower]
    parser_classes = [MultiPartParser, FormParser]
    throttle_classes = [HeavyActionThrottle]

    def post(self, request):
        files = request.FILES.getlist('files')
        voice = request.FILES.get('voice')
        if not files:
            raise serializers.ValidationError({'files': 'Ajoutez au moins un document.'})
        if len(files) > settings.MAX_UPLOAD_FILES:
            raise serializers.ValidationError({'files': f'{settings.MAX_UPLOAD_FILES} fichiers maximum.'})
        for f in files:
            if not (f.content_type or '').startswith(ALLOWED):
                raise serializers.ValidationError({'files': f'Format non accepté : {f.name} (PDF, JPG, PNG).'})
            if f.size > MAX_BYTES:
                raise serializers.ValidationError({'files': f'{f.name} dépasse 15 Mo.'})
        if voice and not (voice.content_type or '').startswith('audio/'):
            raise serializers.ValidationError({'voice': 'La note vocale doit être un fichier audio.'})

        with transaction.atomic():
            batch = AnalysisBatch.objects.create(owner=request.user, voice_note=voice or '')
            for f in files:
                Document.objects.create(
                    batch=batch, owner=request.user, file=f, original_name=f.name[:200],
                    mime_type=f.content_type, size=f.size,
                )
            job = jobs.create_job(request.user, 'ANALYZE_DOCS', batch, {'voice_mime': voice.content_type if voice else ''})
            jobs.enqueue(job)
        audit(request.user, 'documents.uploaded', batch, count=len(files), voice=bool(voice))
        return Response(batch_public(batch), status=202)


def _own_batch(request, pk):
    return AnalysisBatch.objects.filter(owner=request.user, pk=pk).first()


class BatchDetailView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request, pk):
        batch = _own_batch(request, pk)
        if not batch:
            return Response({'detail': 'Introuvable.'}, status=404)
        return Response(batch_public(batch) | {'result': batch.result})


class BatchStatusView(APIView):
    """Thin poll — status only, never the documents (Optiflows status/ pattern)."""

    permission_classes = [IsBorrower]

    def get(self, request, pk):
        batch = _own_batch(request, pk)
        if not batch:
            return Response({'detail': 'Introuvable.'}, status=404)
        return job_status_response(batch_job(batch))


class BatchRetryView(APIView):
    permission_classes = [IsBorrower]

    def post(self, request, pk):
        batch = _own_batch(request, pk)
        job = batch_job(batch) if batch else None
        if not job or not jobs.retry(job):
            return Response({'detail': 'Nouvelle tentative impossible.'}, status=400)
        return Response(job.public(), status=202)


class DocumentListView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request):
        latest = AnalysisBatch.objects.filter(owner=request.user).first()
        return Response({
            'documents': [d.public() for d in request.user.documents.all()],
            'latest_batch': batch_public(latest) if latest else None,
        })
