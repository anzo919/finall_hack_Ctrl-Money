"""
Background job runner, adapted from Optiflows claims/jobs.py.

- Every job is a Job row, so status survives a restart and the UI can poll it.
- Work runs in a daemon thread (no Redis/Celery in this project).
- Handlers register with @job_handler('KIND') and receive (job).
- With JOBS_ASYNC=False (tests) the job runs inline after commit.
"""

from __future__ import annotations

import logging
import threading

from django.conf import settings
from django.db import close_old_connections, transaction
from django.utils import timezone

from .models import Job

logger = logging.getLogger(__name__)

_HANDLERS = {}


def job_handler(kind):
    def register(fn):
        _HANDLERS[kind] = fn
        return fn

    return register


def create_job(owner, kind, subject, payload=None):
    """Create a QUEUED job; any active job of the same kind on the same subject is superseded."""
    subject_type, subject_id = subject.__class__.__name__, str(subject.pk)
    Job.objects.filter(
        kind=kind, subject_type=subject_type, subject_id=subject_id, state__in=('QUEUED', 'RUNNING')
    ).update(state='FAILED', error='Remplacé par une nouvelle analyse', finished_at=timezone.now())
    return Job.objects.create(
        owner=owner, kind=kind, subject_type=subject_type, subject_id=subject_id, payload=payload or {}
    )


def enqueue(job):
    """Start the job once the current transaction has committed."""

    def start():
        if getattr(settings, 'JOBS_ASYNC', True):
            threading.Thread(target=_run_in_thread, args=(str(job.id),), daemon=True).start()
        else:
            execute(str(job.id))

    transaction.on_commit(start)


def retry(job):
    if not job.can_retry:
        return False
    job.state = 'QUEUED'
    job.error = ''
    job.progress = 0
    job.stage = ''
    job.save(update_fields=['state', 'error', 'progress', 'stage', 'updated_at'])
    enqueue(job)
    return True


def set_progress(job, value, stage=None):
    job.progress = max(job.progress, min(100, int(value)))  # never moves backwards
    fields = ['progress', 'updated_at']
    if stage is not None:
        job.stage = stage[:160]
        fields.append('stage')
    job.save(update_fields=fields)


def _run_in_thread(job_id):
    try:
        execute(job_id)
    finally:
        close_old_connections()


def execute(job_id):
    try:
        job = Job.objects.get(id=job_id)
    except Job.DoesNotExist:
        logger.error('Job %s not found', job_id)
        return
    if job.state not in ('QUEUED', 'RUNNING'):
        return

    handler = _HANDLERS.get(job.kind)
    job.state = 'RUNNING'
    job.attempts += 1
    job.started_at = timezone.now()
    job.error = ''
    job.save(update_fields=['state', 'attempts', 'started_at', 'error', 'updated_at'])

    try:
        if handler is None:
            raise ValueError(f'No handler for job kind {job.kind}')
        handler(job)
        job.state = 'SUCCEEDED'
        job.progress = 100
        job.finished_at = timezone.now()
        job.save(update_fields=['state', 'progress', 'finished_at', 'updated_at'])
    except Exception as exc:  # noqa: BLE001 — every failure must land on the job row
        logger.exception('Job %s failed', job_id)
        job.state = 'FAILED'
        job.error = str(exc)[:2000]
        job.finished_at = timezone.now()
        job.save(update_fields=['state', 'error', 'finished_at', 'updated_at'])
