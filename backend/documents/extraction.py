"""
Turn uploaded papers + a voice note into structured data.

Two extractors return the SAME normalized shape:
  {
    'documents': [{'index', 'kind', 'date', 'amount', 'counterparty', 'role': 'supplier'|'customer', 'items': [..]}],
    'transcript': str,
    'activity': {'center', 'suppliers': [], 'customers': [], 'monthly_income', 'monthly_costs', 'cash_share', 'credit_use'},
  }
- gemini_extract(): one multimodal Gemini call (images, PDFs, audio).
- offline_extract(): deterministic stand-in so the demo runs without an API key.
build_facts() and build_activity_map() then work from that shape only.
"""

from __future__ import annotations

import hashlib
from datetime import date, timedelta

from common.ai import generate_json

PROMPT = """Tu es un analyste de microfinance en Tunisie. Tu reçois les pièces d'une personne sans historique bancaire :
factures, bilans, reçus, notes de fournisseurs (photos ou PDF), et parfois une note vocale (en darija ou en français)
qui explique le contexte. Activité déclarée : "{activity}". Projet : "{project}".

Réponds UNIQUEMENT avec un objet JSON de cette forme :
{{
  "documents": [{{"index": 0, "kind": "facture|bilan|recu|autre", "date": "AAAA-MM-JJ ou null",
                  "amount": nombre en TND ou null, "counterparty": "nom ou null",
                  "role": "supplier si la personne paie, customer si elle est payée", "items": ["..."]}}],
  "transcript": "transcription française fidèle de la note vocale, ou chaîne vide",
  "activity": {{"center": "activité en 2 à 4 mots", "suppliers": ["..."], "customers": ["..."],
                "monthly_income": nombre ou null, "monthly_costs": nombre ou null,
                "cash_share": pourcentage des ventes en espèces ou null, "credit_use": "à quoi servirait le crédit"}}
}}
Un élément de "documents" par fichier, dans l'ordre reçu (index 0 = premier fichier). N'invente pas : null si absent."""


def gemini_extract(files, voice, activity: str, project: str) -> dict:
    parts = [(f['data'], f['mime_type']) for f in files]
    if voice:
        parts.append((voice['data'], voice['mime_type']))
    result = generate_json(PROMPT.format(activity=activity or 'non précisée', project=project or 'non précisé'), parts)
    return _normalize(result, len(files))


def _normalize(raw: dict, count: int) -> dict:
    docs = []
    for i in range(count):
        d = next((x for x in raw.get('documents', []) if x.get('index') == i), None) or {}
        docs.append({
            'index': i,
            'kind': d.get('kind') if d.get('kind') in ('facture', 'bilan', 'recu', 'autre') else 'autre',
            'date': d.get('date'),
            'amount': _num(d.get('amount')),
            'counterparty': d.get('counterparty'),
            'role': d.get('role') if d.get('role') in ('supplier', 'customer') else 'supplier',
            'items': [str(x) for x in (d.get('items') or [])][:6],
        })
    a = raw.get('activity') or {}
    return {
        'documents': docs,
        'transcript': raw.get('transcript') or '',
        'activity': {
            'center': a.get('center') or '',
            'suppliers': [str(x) for x in (a.get('suppliers') or [])][:4],
            'customers': [str(x) for x in (a.get('customers') or [])][:4],
            'monthly_income': _num(a.get('monthly_income')),
            'monthly_costs': _num(a.get('monthly_costs')),
            'cash_share': _num(a.get('cash_share')),
            'credit_use': a.get('credit_use') or '',
        },
    }


def _num(v):
    try:
        return round(float(v), 2) if v is not None else None
    except (TypeError, ValueError):
        return None


SUPPLIERS = ['Laine — Souk El Blaghjia', 'Teintures Sfax', 'Grossiste Ben Arous', 'Coopérative agricole', 'Matériaux Hammami']
CUSTOMERS = ['Boutiques de la Médina', 'Clients du marché hebdomadaire', 'Touristes (saison)', 'Restaurant El Ksar']


def _h(*parts) -> int:
    return int(hashlib.sha256('|'.join(map(str, parts)).encode()).hexdigest(), 16)


def offline_extract(files, voice, activity: str, project: str) -> dict:
    docs = []
    today = date.today()
    for i, f in enumerate(files):
        name = f['name'].lower()
        s = _h(name, f['size'])
        kind = (
            'bilan' if 'bilan' in name
            else 'recu' if any(k in name for k in ('recu', 'reçu', 'ticket', 'receipt'))
            else 'facture'
        )
        is_sale = any(k in name for k in ('vente', 'client', 'sale'))
        docs.append({
            'index': i,
            'kind': kind,
            'date': (today - timedelta(days=10 + (s % 80))).isoformat(),
            'amount': float(4000 + s % 9000) if kind == 'bilan' else float(180 + s % 1400),
            'counterparty': (CUSTOMERS if is_sale else SUPPLIERS)[s % 4],
            'role': 'customer' if is_sale else 'supplier',
            'items': ['Matière première'] if not is_sale else ['Produits finis'],
        })
    costs = sum(d['amount'] for d in docs if d['role'] == 'supplier' and d['kind'] != 'bilan') or 600.0
    suppliers = list(dict.fromkeys(d['counterparty'] for d in docs if d['role'] == 'supplier'))[:3]
    customers = list(dict.fromkeys(d['counterparty'] for d in docs if d['role'] == 'customer'))[:3] or CUSTOMERS[:2]
    transcript = ''
    if voice:
        transcript = (
            f"C'est mon fournisseur principal, {suppliers[0] if suppliers else 'le grossiste'}, je lui achète chaque mois. "
            "Je vends surtout au marché et aux boutiques, presque toujours en espèces."
        )
    return {
        'documents': docs,
        'transcript': transcript,
        'activity': {
            'center': activity or 'Mon activité',
            'suppliers': suppliers,
            'customers': customers,
            'monthly_income': round(costs * 1.8, 0),
            'monthly_costs': round(costs, 0),
            'cash_share': 70.0,
            'credit_use': project or 'Augmenter la production',
        },
    }


def build_facts(result: dict) -> list[dict]:
    a = result['activity']
    facts = []
    if a.get('monthly_income'):
        facts.append({'key': 'monthly_income', 'label': 'Revenu mensuel estimé', 'value': f"≈ {a['monthly_income']:,.0f} TND".replace(',', ' '),
                      'amount': a['monthly_income'], 'category': 'income'})
    if a.get('monthly_costs'):
        facts.append({'key': 'monthly_costs', 'label': 'Achats mensuels', 'value': f"≈ {a['monthly_costs']:,.0f} TND".replace(',', ' '),
                      'amount': a['monthly_costs'], 'category': 'cost'})
    if a.get('cash_share') is not None:
        facts.append({'key': 'cash_share', 'label': 'Ventes en espèces', 'value': f"{a['cash_share']:.0f} %", 'category': 'income'})
    for name in a.get('suppliers', []):
        facts.append({'key': 'supplier', 'label': 'Fournisseur régulier', 'value': name, 'category': 'supplier'})
    for name in a.get('customers', []):
        facts.append({'key': 'customer', 'label': 'Client', 'value': name, 'category': 'customer'})
    if a.get('center'):
        facts.append({'key': 'activity', 'label': 'Activité', 'value': a['center'], 'category': 'activity'})
    return facts


def build_activity_map(result: dict) -> dict:
    """Shape consumed by the frontend ActivityMindMap component."""
    a = result['activity']
    fmt = lambda n: f"≈ {n:,.0f} DT / mois".replace(',', ' ')  # noqa: E731
    income = [fmt(a['monthly_income'])] if a.get('monthly_income') else []
    if a.get('cash_share') is not None:
        income.append(f"{a['cash_share']:.0f} % en espèces")
    return {
        'center': a.get('center') or 'Mon activité',
        'branches': [
            {'id': 'suppliers', 'label': 'Fournisseurs', 'tone': 'sun', 'items': a.get('suppliers') or ['—']},
            {'id': 'customers', 'label': 'Clients', 'tone': 'leaf', 'items': a.get('customers') or ['—']},
            {'id': 'income', 'label': 'Revenus', 'tone': 'forest', 'items': income or ['—']},
            {'id': 'credit', 'label': 'Avec le crédit', 'tone': 'sun', 'items': [a.get('credit_use') or '—']},
        ],
    }
