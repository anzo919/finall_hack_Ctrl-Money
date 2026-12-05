"""
Kashy wallet (Tunisie Telecom / Viamobile) — MOCK.

Kashy identifies users by mobile number. There is no public API yet, so every number gets a
stable, realistic wallet history derived from a hash of the phone. Replace with HTTP calls.
"""

from __future__ import annotations

import hashlib
import uuid
from decimal import Decimal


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
