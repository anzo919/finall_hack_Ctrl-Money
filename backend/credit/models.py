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
    Follows the IMF financing process ("exemple de processus de financement"):

    SUBMITTED ─(eligibility checked at submission)
      → INSTRUCTION      field visit, moral check, study & analysis          [internal work]
      → PRE_COMMITTEE    the agent's opinion goes to the committee           [internal work]
      → committee:  ACCORD → OFFER | REFUS → REJECTED | AJOURNEMENT → POSTPONED → (client replies) → INSTRUCTION
      → OFFER            the client accepts the approved terms (or declines → WITHDRAWN)
      → CONTRACT         the client and every garant sign
      → PAYMENT          a second agent validates the payment (four-eyes)
      → DISBURSED        money on Kashy, repayment schedule
      → CLOSED           last installment paid

    Social requests (no lender) stay SUBMITTED until the regional solidarity pool funds them.
    The client sees a simplified tracker (services.client_timeline); notes, opinion and minutes stay internal.
    """

    STATUSES = [
        ('SUBMITTED', 'Demande reçue'), ('INSTRUCTION', 'En instruction'), ('PRE_COMMITTEE', 'En comité'),
        ('POSTPONED', 'Ajournée — complément demandé'), ('OFFER', 'Offre envoyée'), ('CONTRACT', 'Contrat à signer'),
        ('PAYMENT', 'Paiement en validation'), ('DISBURSED', 'Fonds versés'), ('CLOSED', 'Remboursée'),
        ('REJECTED', 'Refusée'), ('WITHDRAWN', 'Retirée'),
    ]
    ACTIVE = ('SUBMITTED', 'INSTRUCTION', 'PRE_COMMITTEE', 'POSTPONED', 'OFFER', 'CONTRACT', 'PAYMENT')
    DECISIONS = [('accord', 'Accord'), ('refus', 'Refus'), ('ajournement', 'Ajournement')]
    SOURCES = [('lender', 'Institution'), ('pool', 'Fonds de solidarité')]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    borrower = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='credit_requests')
    offer = models.ForeignKey(Offer, null=True, blank=True, on_delete=models.SET_NULL)
    institution = models.ForeignKey(Institution, null=True, blank=True, on_delete=models.SET_NULL, related_name='requests')
    amount = models.DecimalField(max_digits=10, decimal_places=2)  # requested
    duration_months = models.PositiveSmallIntegerField()  # requested
    purpose = models.TextField()
    status = models.CharField(max_length=14, choices=STATUSES, default='SUBMITTED', db_index=True)
    funding_source = models.CharField(max_length=8, choices=SOURCES, default='lender')
    social = models.BooleanField(default=False)
    urgency = models.PositiveSmallIntegerField(default=2)  # 1..3, for the pool ranking
    local_impact = models.PositiveSmallIntegerField(default=2)  # 1..3
    is_renewal = models.BooleanField(default=False)  # client already repaid or received a credit here
    consent_at = models.DateTimeField()
    file_snapshot = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    decision_due = models.DateTimeField(null=True, blank=True)  # 5 days for a new file, 3 for a renewal

    # Instruction — internal to the institution.
    instructed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='+')
    instruction_started_at = models.DateTimeField(null=True, blank=True)
    visit_date = models.DateField(null=True, blank=True)  # the client sees the date, never the notes
    visit_done = models.BooleanField(default=False)
    visit_notes = models.TextField(blank=True)
    morality_notes = models.TextField(blank=True)
    analysis_notes = models.TextField(blank=True)

    # Pre-committee opinion — internal.
    opinion = models.JSONField(default=dict, blank=True)  # {amount, duration_months, conditions, note, by, at}
    opinion_at = models.DateTimeField(null=True, blank=True)

    # Committee decision. minutes = internal PV; client_message = what the client is told.
    decision = models.CharField(max_length=12, choices=DECISIONS, blank=True)
    approved_amount = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    approved_months = models.PositiveSmallIntegerField(null=True, blank=True)
    conditions = models.TextField(blank=True)  # shown to the client with the offer
    committee_minutes = models.TextField(blank=True)
    client_message = models.TextField(blank=True)
    requested_items = models.JSONField(default=list, blank=True)  # on ajournement, shown to the client
    client_reply = models.TextField(blank=True)
    client_replied_at = models.DateTimeField(null=True, blank=True)
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='+')
    decided_at = models.DateTimeField(null=True, blank=True)

    # Offer, contract, payment.
    offer_accepted_at = models.DateTimeField(null=True, blank=True)
    signers = models.JSONField(default=list, blank=True)  # [{user_id, name, role}] fixed when the offer is accepted
    contract_signed_at = models.DateTimeField(null=True, blank=True)
    validated_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='+')
    validated_at = models.DateTimeField(null=True, blank=True)
    disbursed_at = models.DateTimeField(null=True, blank=True)
    kashy_tx = models.CharField(max_length=40, blank=True)
    closed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']

    @property
    def final_amount(self) -> Decimal:
        return self.approved_amount or self.amount

    @property
    def final_months(self) -> int:
        return self.approved_months or self.duration_months

    @property
    def monthly_installment(self) -> Decimal:
        return (self.final_amount / self.final_months).quantize(Decimal('0.01'))


class ContractSignature(models.Model):
    request = models.ForeignKey(CreditRequest, on_delete=models.CASCADE, related_name='signatures')
    signer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='contract_signatures')
    role = models.CharField(max_length=10)  # client | garant
    signed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [('request', 'signer')]


class CreditEvent(models.Model):
    """Stage history. public=False events are only shown to the institution."""

    request = models.ForeignKey(CreditRequest, on_delete=models.CASCADE, related_name='events')
    stage = models.CharField(max_length=14)
    label = models.CharField(max_length=160)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='+')
    public = models.BooleanField(default=True)
    at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['at', 'id']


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
