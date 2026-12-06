import uuid

from django.conf import settings
from django.db import models


class Job(models.Model):
    """
    Durable record of background work (AI analysis, bank verification).
    Generalized from Optiflows ClaimJob: the subject is any row, named by type + id.
    """

    STATE_CHOICES = [(s, s.title()) for s in ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED')]
    MAX_ATTEMPTS = 3

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='jobs')
    kind = models.CharField(max_length=40)
    subject_type = models.CharField(max_length=40)
    subject_id = models.CharField(max_length=64)
    state = models.CharField(max_length=20, choices=STATE_CHOICES, default='QUEUED', db_index=True)
    progress = models.PositiveSmallIntegerField(default=0)
    stage = models.CharField(max_length=160, blank=True, default='')  # what the job is doing now, shown to the person
    attempts = models.PositiveSmallIntegerField(default=0)
    payload = models.JSONField(default=dict, blank=True)
    error = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['subject_type', 'subject_id', '-created_at'])]

    def __str__(self):
        return f'{self.kind} {self.state}'

    @property
    def can_retry(self):
        return self.state == 'FAILED' and self.attempts < self.MAX_ATTEMPTS

    def public(self):
        return {
            'id': str(self.id),
            'kind': self.kind,
            'state': self.state,
            'progress': self.progress,
            'stage': self.stage,
            'error': self.error,
            'can_retry': self.can_retry,
        }


class AuditEvent(models.Model):
    """Who did what to which record. Lenders rely on this trail when they read a file."""

    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=60)
    subject_type = models.CharField(max_length=40, blank=True)
    subject_id = models.CharField(max_length=64, blank=True)
    data = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.action} {self.subject_type}:{self.subject_id}'


def audit(actor, action, subject=None, **data):
    AuditEvent.objects.create(
        actor=actor if getattr(actor, 'is_authenticated', False) else None,
        action=action,
        subject_type=subject.__class__.__name__ if subject is not None else '',
        subject_id=str(subject.pk) if subject is not None else '',
        data=data,
    )


class Notification(models.Model):
    """In-app message for one person (garant accepted, new request, credit stage…). Shown under the bell."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='notifications')
    kind = models.CharField(max_length=40)
    title = models.CharField(max_length=160)
    body = models.CharField(max_length=300, blank=True, default='')
    link = models.CharField(max_length=120, blank=True, default='')  # frontend route to open
    read_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['user', '-created_at'], name='common_notif_user_created_idx')]

    def __str__(self):
        return f'{self.kind} → {self.user_id}'

    def public(self):
        return {
            'id': self.id, 'kind': self.kind, 'title': self.title, 'body': self.body, 'link': self.link,
            'read': self.read_at is not None, 'created_at': self.created_at.isoformat(),
        }


def notify(user, kind, title, body='', link=''):
    if user is None:
        return None
    return Notification.objects.create(user=user, kind=kind, title=title[:160], body=body[:300], link=link[:120])
