import time

from django.conf import settings
from django.utils import timezone

from common.jobs import job_handler, set_progress
from common.models import audit, notify

from .models import GarantProfile
from .services import garant_criteria, income_route


@job_handler('GARANT_REVIEW')
def review_garant(job):
    """Re-check every criterion at review time: the label is granted only if they all still hold."""
    g = GarantProfile.objects.select_related('user').get(pk=job.subject_id)
    set_progress(job, 20, 'Vérification de votre dossier')
    if settings.JOBS_ASYNC:
        time.sleep(job.payload.get('delay', 0))  # the demo review is instant: leave the "en validation" state visible
    missing = [c['label'] for c in garant_criteria(g.user, g) if not c['done']]
    set_progress(job, 80, 'Décision')
    if missing:
        g.status, g.review_note = 'rejected', 'Critères non remplis : ' + ', '.join(missing).lower() + '.'
        g.save(update_fields=['status', 'review_note'])
        audit(g.user, 'garant.rejected', g, missing=missing)
        notify(g.user, 'garant.rejected', 'Votre demande de label garant est à compléter', g.review_note, '/garant')
        return
    g.status, g.review_note = 'active', ''
    g.validation_route = income_route(g.user, g)
    g.validated_at = timezone.now()
    g.save(update_fields=['status', 'review_note', 'validation_route', 'validated_at'])
    audit(g.user, 'garant.validated', g, route=g.validation_route)
    notify(g.user, 'garant.validated', 'Vous avez le label garant',
           'Vos proches peuvent maintenant vous demander de vous porter garant.', '/garant')
