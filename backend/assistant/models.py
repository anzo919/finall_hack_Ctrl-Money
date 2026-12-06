"""
The Tamweel+ assistant: a conversation per person, and the one action it is preparing.

The model only proposes: which tool, and the values it read in the person's words. Code checks
every value against the tool's fields (assistant/tools.py), asks for what is missing, and runs
the action only after the person presses « Confirmer ».
"""

import uuid

from django.conf import settings
from django.db import models


class AgentThread(models.Model):
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='assistant_threads')
    closed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class AgentMessage(models.Model):
    ROLES = [('user', 'Personne'), ('assistant', 'Assistant')]
    STATUSES = [('pending', 'En cours'), ('completed', 'Terminé'), ('failed', 'Échec')]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    thread = models.ForeignKey(AgentThread, on_delete=models.CASCADE, related_name='messages')
    role = models.CharField(max_length=10, choices=ROLES)
    text = models.TextField()
    status = models.CharField(max_length=10, choices=STATUSES, default='completed')
    client_msg_id = models.UUIDField(null=True, blank=True)  # the browser's id: a retried send is not a second message
    payload = models.JSONField(default=dict, blank=True)  # assistant side: link, engine, the question's field and choices
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']
        constraints = [models.UniqueConstraint(fields=['thread', 'client_msg_id'], name='assistant_unique_client_msg')]


class AgentAction(models.Model):
    """The action being prepared. `collecting` while a field is missing, `ready` once it can be confirmed."""

    STATUSES = [('collecting', 'Infos à compléter'), ('ready', 'À confirmer'), ('done', 'Fait'),
                ('cancelled', 'Annulé'), ('failed', 'Échec')]

    thread = models.ForeignKey(AgentThread, on_delete=models.CASCADE, related_name='actions')
    tool = models.CharField(max_length=40)
    params = models.JSONField(default=dict, blank=True)
    errors = models.JSONField(default=dict, blank=True)  # field -> why the value was refused
    asking = models.CharField(max_length=40, blank=True)  # the field the last question was about
    status = models.CharField(max_length=12, choices=STATUSES, default='collecting', db_index=True)
    result = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
