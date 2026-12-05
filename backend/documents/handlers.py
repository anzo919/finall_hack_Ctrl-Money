import logging
import time
from collections import Counter

from django.conf import settings
from django.db import transaction

from common.ai import AIUnavailable, ai_available
from common.jobs import job_handler, set_progress
from profiles.models import get_profile

from .extraction import gemini_extract, offline_extract, upgrade
from .graph import sync_facts
from .insights import KIND_LABELS, analyse, merge_voice
from .models import AnalysisBatch

logger = logging.getLogger(__name__)

REASONING_PACE = 0.5  # seconds each reasoning step stays on screen
OFFLINE_PACE = 0.4  # seconds per piece in the offline demo (skipped when jobs run inline, as in tests)


def _read(field):
    field.open('rb')
    try:
        return field.read()
    finally:
        field.close()


def rebuild_graph(user, batch_ref: str = '', confidence: str = 'moyenne', progress=None) -> dict:
    """Re-run the reasoning over EVERY analysed document of the person, so evidence from earlier
    uploads still counts and cross-document links span batches. Facts follow the new nodes."""
    profile = get_profile(user)
    docs, seen = [], set()
    for d in user.documents.exclude(kind='pending').order_by('created_at', 'id'):
        if not d.extracted:
            continue
        e = upgrade(d.extracted, d.original_name)
        if e != d.extracted or e['kind'] != d.kind:
            d.extracted, d.kind = e, e['kind']
            d.save(update_fields=['extracted', 'kind'])
        # The same paper sent twice must not count twice.
        fingerprint = (e['kind'], e['date'], e['amount'], e['counterparty'], e['holder'], len(e['sales']))
        if fingerprint in seen and (e['date'] or e['amount']) and not e.get('unread'):
            continue
        seen.add(fingerprint)
        docs.append({'id': d.id, 'name': d.original_name, 'extracted': e})
    voice = merge_voice([b.result for b in AnalysisBatch.objects.filter(owner=user).exclude(result={})])
    has_voice = AnalysisBatch.objects.filter(owner=user).exclude(voice_note='').exists()
    template = analyse(docs, voice, {'has_voice': has_voice, 'progress': progress})
    if progress:
        progress(95, f"Préparation de {sum(1 for n in template['nodes'] if n.get('fact'))} informations à confirmer")
    with transaction.atomic():
        sync_facts(user, template, batch_ref, confidence)
        profile.activity_map = template
        profile.save(update_fields=['activity_map', 'updated_at'])
    return template


READ_START, READ_END = 8, 70


@job_handler('ANALYZE_DOCS')
def analyze_documents(job):
    batch = AnalysisBatch.objects.select_related('owner').get(pk=job.subject_id)
    user = batch.owner
    profile = get_profile(user)
    docs = list(batch.documents.order_by('id'))
    def say(value, stage=None):
        set_progress(job, value, stage)
        if stage and value >= 72 and settings.JOBS_ASYNC:
            time.sleep(REASONING_PACE)  # each reasoning step is instant: leave it on screen long enough to read

    # 1. Collect the pieces
    say(3, f"Préparation de {len(docs)} pièce{'s' if len(docs) > 1 else ''}" + (' et de la note vocale' if batch.voice_note else ''))
    files = [{'name': d.original_name, 'size': d.size, 'mime_type': d.mime_type, 'data': _read(d.file)} for d in docs]
    voice = None
    if batch.voice_note:
        voice = {'mime_type': job.payload.get('voice_mime', 'audio/webm'), 'data': _read(batch.voice_note)}

    # 2. Reading — Gemini reads each piece (progress follows the pieces actually read), offline otherwise
    say(READ_START, 'Lecture des pièces par l’IA')
    span = READ_END - READ_START

    def on_read(done, total, label):
        if label is None:  # heartbeat while a piece is being read: creep, never past the next piece
            ceiling = READ_START + span * (done + 1) / total - 1
            if job.progress < ceiling:
                say(job.progress + 1)
            return
        say(READ_START + span * done / total, f'Pièce lue {done} sur {total} : {label}')

    engine = 'offline'
    result = None
    if ai_available():
        try:
            result = gemini_extract(files, voice, user.activity, profile.project_description, on_read)
            engine = 'gemini'
        except AIUnavailable as exc:
            logger.warning('Gemini unavailable, using offline extractor: %s', exc)
    if result is None:
        result = offline_extract(files, voice, user.activity, profile.project_description,
                                 {'name': user.display_name, 'region': user.region})
        total = len(files) + (1 if voice else 0)
        for i, f in enumerate(files + ([{'name': 'note vocale'}] if voice else []), start=1):
            if settings.JOBS_ASYNC:
                time.sleep(OFFLINE_PACE)  # the demo extractor is instant: pace it so the steps can be followed
            on_read(i, total, f['name'])

    # 3. Classification saved
    with transaction.atomic():
        for doc, data in zip(docs, result['documents']):
            data = upgrade(data, doc.original_name)
            doc.kind = data['kind']
            doc.extracted = data
            doc.save(update_fields=['kind', 'extracted'])
        batch.transcript = result['transcript']
        batch.result = result
        batch.engine = engine
        batch.save(update_fields=['transcript', 'result', 'engine'])
    kinds = Counter(KIND_LABELS.get(d.kind, d.kind) for d in docs)
    say(72, 'Pièces classées : ' + ', '.join(f'{n} {k.lower()}' for k, n in kinds.most_common()))

    # 4. Reasoning — code computes; facts stay "proposed" until the person confirms them
    rebuild_graph(user, str(batch.id), 'haute' if engine == 'gemini' else 'moyenne', progress=say)

    from scoring.services import recompute

    say(98, 'Mise à jour de votre profil')
    recompute(user)
    unread = [d.original_name for d in docs if d.extracted.get('unread')]
    say(100, 'Analyse terminée' + (f" · {len(unread)} pièce(s) non lue(s) : {', '.join(unread[:3])}" if unread else ''))
