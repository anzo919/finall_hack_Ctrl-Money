"""
The activity graph the borrower, the lender file, and later the financial dashboard and the
credit profile report all read.

The analysis (documents/insights.py) stores a TEMPLATE on BorrowerProfile.activity_map. Here
it is merged with what is true right now:
  - the status of each node's fact: rejected facts disappear, confirmed ones turn solid;
  - live platform checks (identity verified, Kashy linked, project text).
So confirming or rejecting a fact shows on the graph at the next read, with nothing to rebuild.
"""

from __future__ import annotations

from .insights import GRAPH_VERSION, KIND_LABELS, PILLARS, dt, rounded

EVIDENCE_LABELS = {'proven': 'Prouvé par document', 'estimated': 'Estimé', 'declared': 'Déclaré', 'verified': 'Vérifié'}


def sync_facts(user, template: dict, batch_ref: str, confidence: str) -> None:
    """One ProfileFact per template node, matched by node id. A confirmed or rejected fact keeps
    its status while its value is unchanged; a changed value goes back to "proposed"."""
    from profiles.models import ProfileFact

    existing = {f.node: f for f in user.facts.filter(source__in=('document', 'voice')).exclude(node='')}
    for n in template['nodes']:
        spec = n.get('fact')
        if not spec:
            continue
        source = 'voice' if n['evidence'] == 'declared' else 'document'
        f = existing.pop(n['id'], None)
        if f and f.value == spec['value'][:200]:
            f.label, f.amount, f.category, f.source, f.source_ref = spec['label'][:120], spec['amount'], spec['category'], source, batch_ref
            f.save(update_fields=['label', 'amount', 'category', 'source', 'source_ref'])
            continue
        if f:
            f.delete()
        ProfileFact.objects.create(
            user=user, node=n['id'], key=spec['key'][:40], label=spec['label'][:120], value=spec['value'][:200], amount=spec['amount'],
            category=spec['category'], source=source, source_ref=batch_ref,
            confidence=confidence if n['evidence'] == 'proven' else 'moyenne' if n['evidence'] == 'estimated' else 'faible',
        )
    # Proposals that no longer match a node go. Decided facts stay: they are the person's history.
    stale = [f.pk for f in existing.values() if f.status == 'proposed']
    user.facts.filter(pk__in=stale).delete()
    user.facts.filter(node='', status='proposed', source__in=('document', 'voice')).delete()  # pre-graph proposals


def _live_nodes(user, profile, docs) -> list[dict]:
    out = []
    cin_docs = [d.id for d in docs.values() if d.kind == 'cin']
    if profile.identity_status == 'verified':
        out.append({'id': 'kyc:identity', 'pillar': 'identity', 'label': 'Identité', 'value': 'CIN vérifiée (recto et verso)',
                    'evidence': 'verified', 'sources': cin_docs, 'detail': [['Titulaire', user.display_name]],
                    'calc': 'Photos des deux faces de la CIN contrôlées à l’inscription.'})
    elif cin_docs:
        out.append({'id': 'kyc:identity', 'pillar': 'identity', 'label': 'Identité', 'value': 'CIN fournie, à vérifier', 'evidence': 'proven',
                    'sources': cin_docs, 'detail': [], 'calc': 'Terminez la vérification d’identité dans « Mon profil ».'})
    if profile.kashy_status == 'linked' and profile.kashy_summary:
        k = profile.kashy_summary
        out.append({'id': 'kyc:kashy', 'pillar': 'identity', 'label': 'Portefeuille Kashy', 'value': f"{k.get('tx_count_90d', 0)} opérations en 90 jours",
                    'evidence': 'verified', 'sources': [], 'detail': [['Portefeuille', profile.kashy_wallet_id],
                                                                       ['Volume mensuel', dt(k.get('monthly_volume', 0))]],
                    'calc': 'Historique lu directement chez Kashy.'})
        if k.get('bills_paid_90d'):
            out.append({'id': 'fixed:kashy', 'pillar': 'fixed', 'label': 'Factures payées via Kashy', 'value': f"{k['bills_paid_90d']} en 90 jours",
                        'evidence': 'verified', 'sources': [], 'detail': [], 'calc': 'Paiements de factures relevés sur le portefeuille Kashy.'})
    return out


def live_graph(user, profile=None, confirmed_only: bool = False) -> dict:
    from profiles.models import get_profile

    profile = profile or get_profile(user)
    template = profile.activity_map if (profile.activity_map or {}).get('version') == GRAPH_VERSION else {'nodes': [], 'links': []}
    facts = {f.node: f for f in user.facts.exclude(node='')}
    docs = {d.id: d for d in user.documents.all()}

    nodes = []
    for n in template['nodes']:
        n = dict(n)
        if n.get('fact'):
            f = facts.get(n['id'])
            if f is None or f.status == 'rejected' or (confirmed_only and f.status != 'confirmed'):
                continue
            n['status'], n['fact_id'] = f.status, f.id
        else:
            n['status'], n['fact_id'] = 'info', None
        n['sources'] = [s for s in n['sources'] if s in docs]
        nodes.append(n)
    for n in _live_nodes(user, profile, docs):
        nodes.append(n | {'status': 'verified' if n['evidence'] == 'verified' else 'info', 'fact_id': None, 'fact': None, 'metric': None,
                          'headline': False})

    visible = {n['id'] for n in nodes}
    links = []
    for link in template['links']:
        members = [x for x in link['nodes'] if x in visible]
        if link['anchor'] in visible and len(members) >= 2:
            links.append(link | {'nodes': members})
    for n in nodes:
        n['links'] = [lk['id'] for lk in links if n['id'] in lk['nodes']]
        n['evidence_label'] = EVIDENCE_LABELS[n['evidence']]

    metrics = {}
    for n in nodes:
        if not n.get('metric'):
            continue
        name, value = n['metric']
        m = metrics.setdefault(name, {'value': 0.0, 'evidence': n['evidence'], 'status': n['status'], 'range': n.get('range')})
        m['value'] = round(m['value'] + value, 3) if name == 'fixed_month' else value
    # Surplus = estimated sales × observed gross margin − fixed costs. Never sales minus a few
    # invoices: partial purchases set against a full month would inflate the margin.
    # Computed from the very numbers shown, so anyone can redo it by hand.
    if 'sales_month' in metrics and 'margin_rate' in metrics:
        sales = round(metrics['sales_month']['value'])
        pct = round(metrics['margin_rate']['value'] * 100)
        fixed = round(metrics.get('fixed_month', {}).get('value', 0))
        net = round(sales * pct / 100 - fixed)
        low, high = metrics['sales_month'].get('range') or (sales, sales)
        metrics['net_month'] = {
            'value': net, 'evidence': 'estimated', 'status': 'computed',
            'range': sorted([rounded(low * pct / 100 - fixed), rounded(high * pct / 100 - fixed)]),
            'calc': f'{dt(sales)} × {pct} % − {dt(fixed)} ≈ {dt(net)}',
            'basis': 'Ventes estimées (valeur centrale) × marge brute observée − charges fixes. La fourchette suit celle des ventes.',
        }

    pillars = []
    for p in PILLARS:
        own = [n for n in nodes if n['pillar'] == p['id']]
        own.sort(key=lambda n: (not n.get('headline'), {'verified': 0, 'proven': 1, 'estimated': 2, 'declared': 3}[n['evidence']]))
        head = next((n for n in own if n.get('headline')), None)
        if p['id'] == 'fixed' and 'fixed_month' in metrics:
            summary = f"≈ {dt(metrics['fixed_month']['value'])} / mois"
        elif p['id'] == 'identity' and own:
            k = sum(1 for n in own if n['evidence'] in ('verified', 'proven'))
            summary = f"{k} preuve{'s' if k > 1 else ''} de confiance" if k else 'Déclaré seulement'
        elif head:
            summary = head['value']
        else:
            summary = f"{len(own)} élément{'s' if len(own) > 1 else ''}" if own else None
        counts = {e: sum(1 for n in own if n['evidence'] == e) for e in EVIDENCE_LABELS}
        pillars.append(p | {'summary': summary, 'nodes': own, 'counts': counts,
                            'pending': sum(1 for n in own if n['status'] == 'proposed')})

    used = {s for n in nodes for s in n['sources']}
    return {
        'quality': _quality(template.get('coverage') or {}, {n['id']: n for n in nodes}, confirmed_only),
        'version': GRAPH_VERSION,
        'center': {'label': template.get('activity_label') or user.activity or 'Mon activité', 'subtitle': ', '.join(x for x in [user.display_name, user.region] if x)},
        'pillars': pillars,
        'links': links,
        'metrics': metrics,
        'documents': {
            str(d.id): {'id': d.id, 'name': d.original_name, 'kind': d.kind, 'kind_label': KIND_LABELS.get(d.kind, d.kind),
                        'mime_type': d.mime_type, 'url': d.file.url if d.file else None, 'date': d.extracted.get('date')}
            for d in docs.values() if d.id in used
        },
        'pending': sum(p['pending'] for p in pillars),
        'has_evidence': bool(template['nodes']),
        'confirmed_only': confirmed_only,
    }


def _quality(cov: dict, nodes: dict, confirmed_only: bool) -> dict:
    """Two separate readings of a file. Proof reliability: how solid the evidence we have is.
    Coverage: how much of the activity the pieces show. Few invoices lowers coverage, never reliability."""
    signals = []
    if 'kyc:identity' in nodes and nodes['kyc:identity']['evidence'] == 'verified':
        signals.append('Identité vérifiée')
    if 'kyc:patente' in nodes:
        signals.append(f"Patente · {nodes['kyc:patente']['value'].lower()}")
    if 'kyc:address' in nodes and len(nodes['kyc:address']['sources']) >= 2:
        signals.append(f"Adresse concordante sur {len(nodes['kyc:address']['sources'])} pièces")
    if 'fixed:discipline' in nodes and nodes['fixed:discipline']['value'].startswith('Aucun'):
        signals.append('Aucun impayé STEG / SONEDE')
    if 'sales:margin' in nodes and 3 <= (nodes['sales:margin'].get('metric') or ['', 0])[1] * 100 <= 45:
        signals.append('Marge brute cohérente avec le secteur')
    if 'kyc:kashy' in nodes:
        signals.append('Historique Kashy')
    if 'kyc:ccp' in nodes and nodes['kyc:ccp']['evidence'] == 'proven':
        signals.append('Compte CCP')
    k = len(signals)
    reliability = {'level': 'high' if k >= 4 else 'good' if k >= 2 else 'low',
                   'label': 'Élevée' if k >= 4 else 'Bonne' if k >= 2 else 'À renforcer', 'signals': signals}

    unread = cov.get('unread') or []
    days, inv, span = cov.get('sales_days', 0), cov.get('purchase_invoices', 0), cov.get('purchase_span_days', 0)
    bills, bill_months, voice = cov.get('utility_bills', 0), cov.get('utility_months', 0), cov.get('has_voice', False)
    parts = [
        ('Ventes', 0 if not days else 1 if days == 1 else 2 if days < 7 else 3, 3,
         f"{days} jour{'s' if days > 1 else ''} fourni{'s' if days > 1 else ''}" if days else 'aucune page',
         None if days >= 7 else 'Quelques pages de plus du cahier de ventes (idéalement une semaine) resserreront la fourchette.' if days
         else 'Une photo du cahier de ventes, même une seule journée, montrera votre activité.'),
        ('Achats', 0 if not inv else 1 if span < 20 else 2 if span < 75 else 3, 3,
         f"{inv} facture{'s' if inv > 1 else ''}" + (f' sur {round(span / 30.4) + 1} mois' if span >= 20 else '') if inv else 'aucune facture',
         None if span >= 75 else 'Des factures d’autres semaines ou d’un autre mois permettront d’estimer vos achats mensuels.' if inv
         else 'Une facture de votre grossiste montrera ce que vous achetez.'),
        ('Charges', 0 if not bills else 1 if bill_months < 4 else 2, 2,
         f'{bill_months} mois couverts' if bills else 'aucune facture',
         None if bill_months >= 4 else 'Une facture STEG ou SONEDE plus ancienne confirmera la régularité de vos paiements.' if bills
         else 'Une facture STEG ou SONEDE montrera vos charges et vos paiements à temps.'),
        ('Note vocale', 1 if voice else 0, 1, 'fournie' if voice else 'absente',
         None if voice else 'Une note vocale d’une minute sur votre activité et votre projet de crédit complétera le dossier.'),
    ]
    points = sum(p[1] for p in parts)
    level = 'solid' if points >= 7 else 'moderate' if points >= 4 else 'partial'
    coverage = {
        'level': level, 'label': {'solid': 'Solide', 'moderate': 'Modérée', 'partial': 'Partielle'}[level], 'points': points, 'max': 9,
        'parts': [{'label': p[0], 'score': p[1], 'max': p[2], 'value': p[3]} for p in parts],
        'next_steps': ([f"{len(unread)} pièce{'s' if len(unread) > 1 else ''} n’a pas pu être lue ({', '.join(unread[:3])}) : renvoyez-la, de préférence en photo nette."]
                       if unread else []) + [p[4] for p in parts if p[4]][:3],
        'unread': unread,
    }
    return {'reliability': reliability, 'coverage': coverage}
