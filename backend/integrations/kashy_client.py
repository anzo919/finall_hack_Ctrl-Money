"""
Kashy wallet (https://kashy.tn) — MOCK.

Every Tamweel+ account is tied to a Kashy wallet: loans are paid into it, instalments and
donations are taken from it, and its history feeds the score. Kashy identifies people by mobile
number. There is no public API yet, so every number gets a stable, realistic wallet derived from a
hash of the phone. Replace the inside of these functions with HTTP calls; callers don't change.
"""

from __future__ import annotations

import hashlib
import uuid
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.utils import timezone


def _seed(phone: str) -> int:
    return int(hashlib.sha256(f'kashy:{phone}'.encode()).hexdigest(), 16)


def link_wallet(phone: str, create: bool = False) -> dict:
    s = _seed(phone)
    return {'wallet_id': f'KSH-{s % 10**8:08d}', 'created': bool(create)}


def activity_summary(phone: str) -> dict:
    """90-day activity used by the score: volume, regularity, incoming share, bills paid."""
    s = _seed(phone)
    monthly_volume = 900 + s % 2600  # TND
    tx_count = 25 + (s >> 8) % 90
    return {
        'monthly_volume': monthly_volume,
        'tx_count_90d': tx_count,
        'regularity': round(0.55 + ((s >> 16) % 40) / 100, 2),  # share of weeks with activity
        'incoming_share': round(0.35 + ((s >> 24) % 40) / 100, 2),
        'bills_paid_90d': 1 + (s >> 32) % 6,
    }


def credit(phone: str, amount: Decimal, reference: str) -> dict:
    """Send money to a wallet (loan disbursement, pool funding)."""
    return {'tx_id': f'KTX-{uuid.uuid4().hex[:10].upper()}', 'phone': phone, 'amount': str(amount), 'reference': reference}


def debit(phone: str, amount: Decimal, reference: str) -> dict:
    """Take money from a wallet (repayment, donation). The user confirms in the Kashy app in real life."""
    return {'tx_id': f'KTX-{uuid.uuid4().hex[:10].upper()}', 'phone': phone, 'amount': str(-amount), 'reference': reference}


# Everyday movements of the synthetic history: (label, sign). Amounts come from the phone's hash.
_EVERYDAY = [
    ('Paiement QR · épicerie', -1), ('Vente encaissée par QR', 1), ('Facture STEG payée', -1),
    ('Argent reçu d’un proche', 1), ('Recharge téléphonique', -1), ('Vente encaissée par QR', 1),
    ('Facture SONEDE payée', -1), ('Paiement QR · grossiste', -1), ('Vente encaissée par QR', 1),
]


def _at(day: date, hour: int):
    return timezone.make_aware(datetime.combine(day, time(hour, 0)))


def _platform_movements(phone: str) -> list[dict]:
    """In the mock, the movements Tamweel+ itself made (the real Kashy knows them on its own)."""
    from credit.models import CreditRequest, Installment
    from solidarity.models import Donation

    out = []
    for r in CreditRequest.objects.filter(borrower__phone=phone, disbursed_at__isnull=False):
        out.append({'id': r.kashy_tx or f'CREDIT-{r.id}', 'at': r.disbursed_at, 'label': 'Crédit versé par Tamweel+',
                    'amount': r.final_amount, 'source': 'tamweel'})
    for i in Installment.objects.filter(request__borrower__phone=phone, paid_at__isnull=False).select_related('request'):
        out.append({'id': i.kashy_tx or f'REPAY-{i.id}', 'at': i.paid_at, 'label': f'Échéance {i.number} remboursée',
                    'amount': -i.amount, 'source': 'tamweel'})
    for d in Donation.objects.filter(donor__phone=phone):
        out.append({'id': d.kashy_tx or f'DON-{d.id}', 'at': d.created_at, 'label': 'Don au fonds solidaire',
                    'amount': -d.amount, 'source': 'tamweel'})
    return out


def wallet(phone: str) -> dict:
    """Balance and latest movements of the wallet tied to this number."""
    s = _seed(phone)
    today = timezone.localdate()
    everyday = []
    for k, (label, sign) in enumerate(_EVERYDAY):
        amount = Decimal(8 + (s >> (k * 5)) % (120 if sign > 0 else 70)) + Decimal((s >> (k * 3)) % 100) / 100
        everyday.append({'id': f'KTX-{(s >> k) % 10**8:08d}', 'at': _at(today - timedelta(days=1 + k * 3), 9 + (s >> k) % 10),
                         'label': label, 'amount': sign * amount, 'source': 'kashy'})
    movements = sorted(everyday + _platform_movements(phone), key=lambda m: m['at'], reverse=True)
    opening = Decimal(150 + s % 650)
    balance = opening + sum((m['amount'] for m in movements), Decimal('0'))
    if balance < 0:  # the synthetic history must never leave the wallet overdrawn
        balance += -balance + Decimal(40 + s % 60)
    return {
        'wallet_id': link_wallet(phone)['wallet_id'],
        'balance': balance.quantize(Decimal('0.01')),
        'currency': 'TND',
        'as_of': timezone.now(),
        'movements': movements[:8],
    }
