from django.contrib.auth.models import AbstractUser
from django.db import models

REGIONS = [
    'Tunis', 'Ariana', 'Ben Arous', 'Manouba', 'Nabeul', 'Zaghouan', 'Bizerte', 'Béja', 'Jendouba', 'Kef',
    'Siliana', 'Sousse', 'Monastir', 'Mahdia', 'Sfax', 'Kairouan', 'Kasserine', 'Sidi Bouzid', 'Gabès',
    'Médenine', 'Tataouine', 'Gafsa', 'Tozeur', 'Kébili',
]


class User(AbstractUser):
    """
    One account per phone number. `username` holds the phone so Django auth and JWT work unchanged;
    the phone is also the Kashy wallet identity.
    """

    # Two kinds of account can sign up: a person or a charity. Being a garant is not an account type:
    # it is a label a person asks for and earns (guarantees.GarantProfile). Lender agents are created
    # by their institution, never through sign-up.
    ROLE_BORROWER = 'borrower'
    ROLE_ORG = 'org'
    ROLE_LENDER = 'lender_agent'
    ROLE_CHOICES = [
        (ROLE_BORROWER, 'Particulier'),
        (ROLE_ORG, 'Organisation caritative'),
        (ROLE_LENDER, 'Agent IMF / banque'),
    ]
    SIGNUP_ROLES = [ROLE_BORROWER, ROLE_ORG]

    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default=ROLE_BORROWER)
    phone = models.CharField(max_length=20, unique=True)
    cin = models.CharField(max_length=8, blank=True)
    region = models.CharField(max_length=40, blank=True)
    activity = models.CharField(max_length=120, blank=True)
    institution = models.ForeignKey(
        'credit.Institution', null=True, blank=True, on_delete=models.SET_NULL, related_name='agents'
    )

    REQUIRED_FIELDS = ['phone']

    @property
    def display_name(self):
        return self.get_full_name() or self.phone


def normalize_phone(raw: str) -> str:
    digits = ''.join(c for c in (raw or '') if c.isdigit())
    if digits.startswith('216') and len(digits) == 11:
        digits = digits[3:]
    return digits
