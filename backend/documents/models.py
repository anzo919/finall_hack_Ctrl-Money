import uuid

from django.conf import settings
from django.db import models


class AnalysisBatch(models.Model):
    """One upload session: documents + optional voice note, analysed together by one job."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='batches')
    voice_note = models.FileField(upload_to='voice/', blank=True)
    transcript = models.TextField(blank=True)
    result = models.JSONField(default=dict, blank=True)
    engine = models.CharField(max_length=12, blank=True)  # gemini | offline
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class Document(models.Model):
    KINDS = [
        ('cin', 'CIN'), ('patente', 'Patente'), ('facture', 'Facture fournisseur'), ('utilite', 'Facture STEG / SONEDE'),
        ('ccp', 'Relevé CCP'), ('ventes', 'Cahier de ventes'), ('recu', 'Reçu'), ('bilan', 'Bilan'), ('autre', 'Autre'),
        ('pending', 'En analyse'),
    ]

    batch = models.ForeignKey(AnalysisBatch, on_delete=models.CASCADE, related_name='documents')
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='documents')
    file = models.FileField(upload_to='documents/')
    original_name = models.CharField(max_length=200)
    mime_type = models.CharField(max_length=80)
    size = models.PositiveIntegerField()
    kind = models.CharField(max_length=10, choices=KINDS, default='pending')
    extracted = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def public(self):
        return {
            'id': self.id, 'name': self.original_name, 'kind': self.kind, 'kind_label': self.get_kind_display(),
            'size': self.size, 'mime_type': self.mime_type, 'extracted': self.extracted,
            'created_at': self.created_at.isoformat(), 'url': self.file.url if self.file else None,
        }
