"""
Trust score — plain, explainable code. No model ever sets the score.

Each source yields a ratio in [0, 1] plus the reasons behind it. Weights (default or per
lender, see credit.Institution.weights) turn ratios into points; the score is their sum
over 100. The concept doc leaves weights open "to be agreed with partner IMFs": that is
exactly what the per-lender weights are for.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .models import DEFAULT_WEIGHTS

LABELS = {
    'kashy': 'Portefeuille Kashy',
    'bank': 'Vérification bancaire',
    'documents': 'Analyse IA des documents',
    'profile': 'Profil complet',
    'social': 'Confiance sociale',
    'repayment': 'Historique de remboursement',
}


@dataclass
class Inputs:
    """Everything the engine looks at, gathered by services.gather_inputs()."""

    identity_verified: bool = False
    has_region: bool = False
    has_activity: bool = False
    has_project: bool = False
    kashy: dict = field(default_factory=dict)  # empty when not linked
    bank_status: str = 'none'
    bank_report: dict = field(default_factory=dict)
    documents_analysed: int = 0
    confirmed_facts: dict = field(default_factory=dict)  # category -> count
    proposed_facts: int = 0
    accepted_guarantees: int = 0
    group_members: int = 0  # active members in the user's group, 0 when none
    installments_paid_on_time: int = 0
    installments_late: int = 0


def _clamp(x):
    return max(0.0, min(1.0, x))


def source_ratios(i: Inputs) -> dict:
    r = {}
    if i.kashy:
        volume = _clamp(i.kashy.get('monthly_volume', 0) / 3000)
        r['kashy'] = _clamp(0.45 * i.kashy.get('regularity', 0) + 0.35 * volume + 0.2 * _clamp(i.kashy.get('bills_paid_90d', 0) / 3))
    else:
        r['kashy'] = 0.0

    if i.bank_status == 'verified':
        b = i.bank_report
        r['bank'] = _clamp(0.6 + (0.25 if b.get('regular_income') else 0) + (0.15 if b.get('account_age_months', 0) >= 12 else 0)
                           - 0.2 * b.get('incidents_12m', 0))
    else:
        r['bank'] = 0.0

    f = i.confirmed_facts
    docs = _clamp(i.documents_analysed / 3) * 0.4
    income = 0.3 if f.get('income') else 0.0
    network = _clamp((f.get('supplier', 0) + f.get('customer', 0)) / 3) * 0.3
    r['documents'] = _clamp(docs + income + network)

    r['profile'] = (0.4 * i.identity_verified + 0.2 * i.has_region + 0.2 * i.has_activity + 0.2 * i.has_project)

    social = 0.0
    if i.accepted_guarantees:
        social += 0.6
    if i.group_members >= 3:
        social += 0.4
    elif i.group_members >= 2:
        social += 0.2
    r['social'] = _clamp(social)

    total = i.installments_paid_on_time + i.installments_late
    r['repayment'] = _clamp(i.installments_paid_on_time / 6) * (i.installments_paid_on_time / total) if total else 0.0
    return r


def next_steps(i: Inputs, weights: dict) -> list[dict]:
    w = weights
    steps = [
        ('identity', 'docs', 'Vérifiez votre identité', 'Une photo de votre CIN suffit', i.identity_verified, round(w['profile'] * 0.4)),
        ('kashy', 'kashy', 'Connectez votre portefeuille Kashy', 'Vos paiements deviennent un historique', bool(i.kashy), round(w['kashy'] * 0.7)),
        ('documents', 'docs', 'Ajoutez 3 mois de factures', 'Photo ou PDF, l’IA les classe', i.documents_analysed >= 3, round(w['documents'] * 0.4)),
        ('facts', 'docs', 'Confirmez les informations extraites', f'{i.proposed_facts} information(s) à vérifier', i.proposed_facts == 0 and bool(i.confirmed_facts), round(w['documents'] * 0.6)),
        ('bank', 'bank', 'Vérifiez votre compte bancaire', 'Nous contactons votre banque pour vous', i.bank_status == 'verified', round(w['bank'] * 0.85)),
        ('project', 'docs', 'Décrivez votre projet', 'Ce que le crédit va changer', i.has_project, round(w['profile'] * 0.2)),
        ('garant', 'garant', 'Demandez un garant', 'Une personne de confiance se porte garante', i.accepted_guarantees > 0, round(w['social'] * 0.6)),
        ('group', 'group', 'Rejoignez un Groupe de Garantie', 'Mutualisez la confiance avec vos proches', i.group_members >= 3, round(w['social'] * 0.4)),
    ]
    return [
        {'id': sid, 'icon': icon, 'title': title, 'description': desc, 'done': bool(done), 'points': pts}
        for sid, icon, title, desc, done, pts in steps
    ]


def level(score: int) -> str:
    return 'Excellent' if score >= 80 else 'Bon' if score >= 60 else 'Moyen' if score >= 40 else 'À construire'


def compute(i: Inputs, weights: dict | None = None) -> dict:
    weights = {**DEFAULT_WEIGHTS, **(weights or {})}
    total_w = sum(weights.values()) or 1
    ratios = source_ratios(i)
    sources = []
    raw = 0.0
    for key in DEFAULT_WEIGHTS:
        max_pts = weights[key] * 100 / total_w
        pts = ratios[key] * max_pts
        raw += pts
        sources.append({'id': key, 'label': LABELS[key], 'points': round(pts), 'max': round(max_pts), 'ratio': round(ratios[key], 2)})
    score = round(raw)

    kashy_reg = i.kashy.get('regularity', 0) if i.kashy else 0
    axes = [
        {'label': 'Stabilité revenus', 'value': round(100 * _clamp(0.5 * kashy_reg + 0.5 * ratios['bank'] + (0.3 if i.confirmed_facts.get('income') else 0)))},
        {'label': 'Activité', 'value': round(100 * _clamp(0.5 * ratios['kashy'] + 0.5 * ratios['documents']))},
        {'label': 'Garanties', 'value': round(100 * ratios['social'])},
        {'label': 'Documents', 'value': round(100 * _clamp(0.6 * ratios['documents'] + 0.4 * ratios['profile']))},
        {'label': 'Remboursement', 'value': round(100 * ratios['repayment'])},
    ]
    steps = next_steps(i, weights)
    completion = round(100 * sum(s['done'] for s in steps) / len(steps))

    strengths = []
    if kashy_reg >= 0.7:
        strengths.append('Bonne régularité des paiements Kashy')
    if i.confirmed_facts.get('income'):
        strengths.append('Revenus confirmés par les documents')
    if (i.confirmed_facts.get('supplier', 0) + i.confirmed_facts.get('customer', 0)) >= 2:
        strengths.append('Réseau de fournisseurs et clients identifié')
    if i.bank_status == 'verified':
        strengths.append('Compte bancaire vérifié')
    if i.accepted_guarantees:
        strengths.append('Garant validé')
    if i.group_members >= 3:
        strengths.append('Membre d’un Groupe de Garantie')

    return {
        'score': score, 'level': level(score), 'completion': completion,
        'sources': sources, 'axes': axes, 'next_steps': steps, 'strengths': strengths, 'weights': weights,
    }
