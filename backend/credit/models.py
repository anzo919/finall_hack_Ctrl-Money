import uuid
from decimal import Decimal

from django.conf import settings
from django.db import models


class Institution(models.Model):
    KINDS = [('imf', 'Institution de microfinance'), ('bank', 'Banque')]

    name = models.CharField(max_length=120, unique=True)
    initials = models.CharField(max_length=4)
    kind = models.CharField(max_length=8, choices=KINDS, default='imf')
    description = models.CharField(max_length=240, blank=True)
    # Score weights agreed with this lender; empty = platform defaults (scoring.models.DEFAULT_WEIGHTS).
    weights = models.JSONField(default=dict, blank=True)

    def __str__(self):
        return self.name


class Offer(models.Model):
    institution = models.ForeignKey(Institution, on_delete=models.CASCADE, related_name='offers')
    product = models.CharField(max_length=120)
    min_amount = models.DecimalField(max_digits=10, decimal_places=2, default=500)
    max_amount = models.DecimalField(max_digits=10, decimal_places=2)
    min_months = models.PositiveSmallIntegerField(default=6)
    max_months = models.PositiveSmallIntegerField(default=36)
    min_score = models.PositiveSmallIntegerField(default=40)
    rate_label = models.CharField(max_length=60, default='Selon profil')
    fees_label = models.CharField(max_length=60, default='Selon barème')
    active = models.BooleanField(default=True)

    def __str__(self):
        return f'{self.institution} — {self.product}'


class CreditRequest(models.Model):
    """
    SUBMITTED → EVALUATING → APPROVED → DISBURSED
                           ↘ REJECTED
    Social requests (no lender) wait for the regional solidarity pool, which approves and disburses them.
    """

    STATUSES = [
        ('SUBMITTED', 'Demande soumise'), ('EVALUATING', "En cours d'évaluation"), ('APPROVED', 'Approuvée'),
        ('REJECTED', 'Refusée'), ('DISBURSED', 'Fonds versés'),
    ]
    SOURCES = [('lender', 'Institution'), ('pool', 'Fonds de solidarité')]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    borrower = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='credit_requests')
    offer = models.ForeignKey(Offer, null=True, blank=True, on_delete=models.SET_NULL)
    institution = models.ForeignKey(Institution, null=True, blank=True, on_delete=models.SET_NULL, related_name='requests')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    duration_months = models.PositiveSmallIntegerField()
    purpose = models.TextField()
    status = models.CharField(max_length=12, choices=STATUSES, default='SUBMITTED', db_index=True)
    funding_source = models.CharField(max_length=8, choices=SOURCES, default='lender')
    social = models.BooleanField(default=False)
    urgency = models.PositiveSmallIntegerField(default=2)  # 1..3, for the pool ranking
    local_impact = models.PositiveSmallIntegerField(default=2)  # 1..3
    consent_at = models.DateTimeField()
    file_snapshot = models.JSONField(default=dict, blank=True)
    decision_note = models.TextField(blank=True)
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)
    evaluated_at = models.DateTimeField(null=True, blank=True)
    decided_at = models.DateTimeField(null=True, blank=True)
    disbursed_at = models.DateTimeField(null=True, blank=True)
    kashy_tx = models.CharField(max_length=40, blank=True)

    class Meta:
        ordering = ['-created_at']

    @property
    def monthly_installment(self) -> Decimal:
        return (self.amount / self.duration_months).quantize(Decimal('0.01'))


class Installment(models.Model):
    request = models.ForeignKey(CreditRequest, on_delete=models.CASCADE, related_name='installments')
    number = models.PositiveSmallIntegerField()
    due_date = models.DateField()
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    paid_at = models.DateTimeField(null=True, blank=True)
    kashy_tx = models.CharField(max_length=40, blank=True)

    class Meta:
        ordering = ['number']
        unique_together = [('request', 'number')]
