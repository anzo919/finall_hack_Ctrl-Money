"""
Bank verification — MOCK.

Real flow (concept doc §3): we send the user's documents to their bank, the bank returns a report.
Here the report is derived from the user's id so it is stable between runs.
"""

from __future__ import annotations

import hashlib
import time

BANKS = ['BIAT', 'STB', 'BNA', 'Attijari Bank', 'Amen Bank', 'UIB', 'BH Bank', 'La Poste (CCP)']


def request_report(bank_name: str, user_id: int, delay: float = 0.0) -> dict:
    if delay:
        time.sleep(delay)
    s = int(hashlib.sha256(f'bank:{user_id}:{bank_name}'.encode()).hexdigest(), 16)
    return {
        'bank': bank_name,
        'account_age_months': 6 + s % 60,
        'average_balance': 300 + (s >> 8) % 4000,
        'regular_income': bool((s >> 16) % 4),  # 3 in 4 have a regular income
        'incidents_12m': (s >> 20) % 3 if (s >> 24) % 5 == 0 else 0,
        'statement_months': 6,
    }
