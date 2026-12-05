import logging

from django.db import transaction

from common.ai import AIUnavailable, ai_available
from common.jobs import job_handler, set_progress
from profiles.models import ProfileFact, get_profile

from .extraction import build_activity_map, build_facts, gemini_extract, offline_extract
from .models import AnalysisBatch

logger = logging.getLogger(__name__)


def _read(field):
    field.open('rb')
    try:
        return field.read()
    finally:
        field.close()


@job_handler('ANALYZE_DOCS')
def analyze_documents(job):
    batch = AnalysisBatch.objects.select_related('owner').get(pk=job.subject_id)
    user = batch.owner
    profile = get_profile(user)
    docs = list(batch.documents.order_by('id'))

    # 1. Classification — read the files
    set_progress(job, 15)
    files = [{'name': d.original_name, 'size': d.size, 'mime_type': d.mime_type, 'data': _read(d.file)} for d in docs]
    voice = None
    if batch.voice_note:
        voice = {'mime_type': job.payload.get('voice_mime', 'audio/webm'), 'data': _read(batch.voice_note)}

    # 2. Extraction — Gemini when configured, offline otherwise
    set_progress(job, 40)
    engine = 'offline'
    result = None
    if ai_available():
        try:
            result = gemini_extract(files, voice, user.activity, profile.project_description)
            engine = 'gemini'
        except AIUnavailable as exc:
            logger.warning('Gemini unavailable, using offline extractor: %s', exc)
    if result is None:
        result = offline_extract(files, voice, user.activity, profile.project_description)
    set_progress(job, 75)

    # 3. Verification & storage — facts stay "proposed" until the person confirms them
    with transaction.atomic():
        for doc, data in zip(docs, result['documents']):
            doc.kind = data['kind']
            doc.extracted = data
            doc.save(update_fields=['kind', 'extracted'])
        batch.transcript = result['transcript']
        batch.result = result
        batch.engine = engine
        batch.save(update_fields=['transcript', 'result', 'engine'])

        user.facts.filter(status='proposed', source__in=('document', 'voice')).delete()
        for fact in build_facts(result):
            ProfileFact.objects.create(
                user=user, source='document', source_ref=str(batch.id),
                confidence='haute' if engine == 'gemini' else 'moyenne', **fact,
            )
        profile.activity_map = build_activity_map(result)
        profile.save(update_fields=['activity_map', 'updated_at'])

    from scoring.services import recompute

    recompute(user)
