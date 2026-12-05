from django.conf import settings
from django.db import models


class BorrowerProfile(models.Model):
    IDENTITY = [('none', 'Non fournie'), ('verified', 'Vérifiée')]
    KASHY = [('none', 'Non connecté'), ('linked', 'Connecté')]
    BANK = [('none', 'Non fourni'), ('pending', 'En cours'), ('verified', 'Vérifié'), ('failed', 'Échec')]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='profile')
    project_description = models.TextField(blank=True)
    identity_status = models.CharField(max_length=12, choices=IDENTITY, default='none')
    # Both faces of the CIN. Captured in whatever order the borrower chose.
    id_photo = models.ImageField(upload_to='identity/', blank=True)
    id_photo_2 = models.ImageField(upload_to='identity/', blank=True)
    kashy_status = models.CharField(max_length=12, choices=KASHY, default='none')
    kashy_wallet_id = models.CharField(max_length=30, blank=True)
    kashy_summary = models.JSONField(default=dict, blank=True)
    bank_status = models.CharField(max_length=12, choices=BANK, default='none')
    bank_name = models.CharField(max_length=60, blank=True)
    bank_report = models.JSONField(default=dict, blank=True)
    activity_map = models.JSONField(default=dict, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f'Profil {self.user}'


def get_profile(user) -> BorrowerProfile:
    profile, _ = BorrowerProfile.objects.get_or_create(user=user)
    return profile


class ProfileFact(models.Model):
    """
    One fact about the person's activity, proposed by the AI (or a bank/Kashy report)
    and confirmed or rejected by the person. Only confirmed facts feed the score —
    the Optiflows rule: the model proposes, the human commits, code decides.
    """

    CATEGORIES = [
        ('income', 'Revenu'), ('cost', 'Charge'), ('supplier', 'Fournisseur'),
        ('customer', 'Client'), ('activity', 'Activité'), ('other', 'Autre'),
    ]
    SOURCES = [('document', 'Document'), ('voice', 'Note vocale'), ('bank', 'Banque'), ('kashy', 'Kashy'), ('manual', 'Saisie')]
    STATUSES = [('proposed', 'Proposé'), ('confirmed', 'Confirmé'), ('rejected', 'Rejeté')]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='facts')
    key = models.CharField(max_length=40)
    # The activity-graph node this fact stands for (documents/insights.py). Empty for facts from other sources.
    node = models.CharField(max_length=64, blank=True, db_index=True)
    label = models.CharField(max_length=120)
    value = models.CharField(max_length=200)
    amount = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    category = models.CharField(max_length=12, choices=CATEGORIES, default='other')
    source = models.CharField(max_length=12, choices=SOURCES, default='document')
    source_ref = models.CharField(max_length=64, blank=True)
    confidence = models.CharField(max_length=10, default='moyenne')
    status = models.CharField(max_length=10, choices=STATUSES, default='proposed', db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['status', '-created_at']

    def public(self):
        return {
            'id': self.id, 'key': self.key, 'node': self.node, 'label': self.label, 'value': self.value,
            'amount': float(self.amount) if self.amount is not None else None,
            'category': self.category, 'source': self.source, 'confidence': self.confidence, 'status': self.status,
        }
