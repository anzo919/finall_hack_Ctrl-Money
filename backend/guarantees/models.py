from decimal import Decimal

from django.conf import settings
from django.db import models
from django.db.models import Sum


class GarantProfile(models.Model):
    """
    The garant label of a person (any individual account can ask for it). The person files a request
    with the needed proofs; it is checked against the criteria (guarantees.views.garant_criteria) and
    the label becomes active only after that review.
    """

    STATUSES = [('draft', 'Brouillon'), ('pending', 'En validation'), ('active', 'Actif'), ('rejected', 'Refusé')]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='garant_profile')
    function = models.CharField(max_length=120, blank=True)
    company = models.CharField(max_length=160, blank=True)
    address = models.CharField(max_length=160, blank=True)
    monthly_income = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    commitments = models.CharField(max_length=160, blank=True, default='Aucun')
    status = models.CharField(max_length=10, choices=STATUSES, default='draft')
    validation_route = models.CharField(max_length=20, blank=True)  # documents | wallet
    review_note = models.CharField(max_length=240, blank=True)  # why a request was refused, shown to the person
    submitted_at = models.DateTimeField(null=True, blank=True)
    validated_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    @property
    def capacity(self) -> Decimal:
        """How much this person can guarantee in total: about one year of income, capped."""
        return min(Decimal(self.monthly_income or 0) * 12, Decimal('60000')).quantize(Decimal('1'))

    @property
    def committed(self) -> Decimal:
        total = self.user.guarantees_given.filter(status='accepted').aggregate(s=Sum('amount'))['s']
        return total or Decimal('0')

    @property
    def stability(self) -> str:
        return 'Élevée' if self.monthly_income >= 2500 else 'Moyenne' if self.monthly_income >= 1200 else 'Faible'


class GarantDocument(models.Model):
    garant = models.ForeignKey(GarantProfile, on_delete=models.CASCADE, related_name='documents')
    title = models.CharField(max_length=120)
    file = models.FileField(upload_to='garants/')
    status = models.CharField(max_length=10, default='valid')
    verified_at = models.DateTimeField(auto_now_add=True)


class GuaranteeRequest(models.Model):
    STATUSES = [('pending', 'En attente'), ('accepted', 'Acceptée'), ('declined', 'Déclinée'), ('cancelled', 'Annulée')]

    borrower = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='guarantees_requested')
    garant = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='guarantees_given')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    duration_months = models.PositiveSmallIntegerField(default=24)
    institution_name = models.CharField(max_length=120, blank=True)
    message = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=STATUSES, default='pending', db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']


class GuaranteeGroup(models.Model):
    name = models.CharField(max_length=120)
    region = models.CharField(max_length=40, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)


class GroupMembership(models.Model):
    STATUSES = [('invited', 'Invité'), ('active', 'Membre')]
    ROLES = [('coordinator', 'Coordinatrice / coordinateur'), ('member', 'Membre')]

    group = models.ForeignKey(GuaranteeGroup, on_delete=models.CASCADE, related_name='memberships')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='group_memberships')
    role = models.CharField(max_length=12, choices=ROLES, default='member')
    status = models.CharField(max_length=10, choices=STATUSES, default='invited')
    invited_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='+')
    joined_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = [('group', 'user')]
