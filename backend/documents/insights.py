"""
Microfinance reasoning over what the AI read. Plain code: every figure shown on the activity
graph is computed here, with the calculation written next to it.

analyse() turns the extracted documents + voice note into the graph TEMPLATE stored on
BorrowerProfile.activity_map: five pillars of nodes, cross-document links, and for each node
the fact it proposes. documents/graph.py merges that template with the live fact statuses.

Evidence levels:
  proven    read on a document (a figure normalised by code from a document stays proven)
  estimated extrapolated by code from partial evidence; the calculation is always shown
  declared  said by the person (voice note, project text), not backed by a paper
  verified  checked by the platform itself (identity, Kashy)
"""

from __future__ import annotations

import re
import unicodedata
from collections import defaultdict
from datetime import date

GRAPH_VERSION = 2
WORKING_DAYS = 26  # a shop open six days a week

PILLARS = [
    {'id': 'identity', 'label': 'Identité & Confiance', 'tone': 'forest',
     'empty': 'Ajoutez votre CIN, votre patente ou une facture STEG à votre nom : elles confirment qui vous êtes et où vous travaillez.'},
    {'id': 'suppliers', 'label': 'Fournisseurs de stock', 'tone': 'sun',
     'empty': 'Photographiez une facture ou un bon de votre grossiste : elle montre ce que vous achetez et à qui.'},
    {'id': 'sales', 'label': 'Ventes & Revenus', 'tone': 'leaf',
     'empty': 'Photographiez une page de votre cahier de ventes, même écrite à la main : une seule journée suffit pour commencer.'},
    {'id': 'fixed', 'label': 'Charges fixes', 'tone': 'cream',
     'empty': 'Ajoutez votre dernière facture STEG ou SONEDE : elle montre vos charges et que vous payez à temps.'},
    {'id': 'credit', 'label': 'Projet de crédit', 'tone': 'sun',
     'empty': 'Expliquez votre projet en une note vocale : ce que vous achèteriez avec le crédit et ce que cela va changer.',
     'empty_short': 'À compléter (note vocale)'},
]

KIND_LABELS = {
    'cin': 'CIN', 'patente': 'Patente', 'facture': 'Facture fournisseur', 'utilite': 'Facture STEG / SONEDE',
    'ccp': 'Relevé CCP', 'ventes': 'Cahier de ventes', 'recu': 'Reçu', 'bilan': 'Bilan', 'autre': 'Autre', 'pending': 'En analyse',
}

MONTHS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']


# ---------------------------------------------------------------- helpers

def dt(n) -> str:
    """1234.5 -> '1 235 DT'"""
    return f'{n:,.0f} DT'.replace(',', ' ')


def _price(n) -> str:
    return f'{n:.2f} DT'.replace('.', ',')


def fdate(iso) -> str:
    try:
        d = date.fromisoformat(iso)
    except (TypeError, ValueError):
        return '—'
    return f'{d.day} {MONTHS_FR[d.month - 1]} {d.year}'


def _plain(s: str) -> str:
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9 ]+', ' ', s)


ADDRESS_ALIASES = {'av': 'avenue', 'bd': 'boulevard', 'r': 'rue', 'cite': 'cite'}
STOP = {'de', 'la', 'le', 'les', 'du', 'des', 'el', 'et', 'l', 'd', 'a', 'en', 'pour'}


def _tokens(s: str, aliases=None) -> set[str]:
    out = set()
    for t in _plain(s).split():
        t = (aliases or {}).get(t, t)
        if t not in STOP and (len(t) > 1 or t.isdigit()):
            out.add(t)
    return out


def same_address(a: str, b: str) -> bool:
    ta, tb = _tokens(a, ADDRESS_ALIASES), _tokens(b, ADDRESS_ALIASES)
    if not ta or not tb:
        return False
    return len(ta & tb) / min(len(ta), len(tb)) >= 0.75


def same_item(a: str, b: str) -> bool:
    ta = {t for t in _tokens(a) if not t.isdigit()}
    tb = {t for t in _tokens(b) if not t.isdigit()}
    if not ta or not tb:
        return False
    return len(ta & tb) / min(len(ta), len(tb)) >= 0.6


def _utility(issuer: str) -> str | None:
    p = _plain(issuer)
    if 'steg' in p or 'electricite' in p:
        return 'steg'
    if 'sonede' in p or 'eaux' in p:
        return 'sonede'
    return None


def slug(s: str) -> str:
    return re.sub(r'[^a-z0-9]+', '-', _plain(s)).strip('-')[:28] or 'x'


def _months(start, end, default=1) -> int:
    try:
        days = (date.fromisoformat(end) - date.fromisoformat(start)).days + 1
    except (TypeError, ValueError):
        return default
    return max(1, round(days / 30.4))


def rounded(n: float) -> int:
    """Estimates are never shown to the dinar: to the nearest 10 DT, or 50 DT above 1 000 DT."""
    step = 50 if abs(n) >= 1000 else 10
    return int(round(n / step) * step)


def dt_range(low, high) -> str:
    return f"{f'{low:,.0f}'.replace(',', chr(0x202f))} – {dt(high)}"


def factures(n: int) -> str:
    return f"{n} facture{'s' if n > 1 else ''} fournie{'s' if n > 1 else ''}"


def node(nid, pillar, label, value, evidence, *, sources=(), detail=(), calc=None, fact=None, metric=None, headline=False, range_=None):
    return {
        'id': nid, 'pillar': pillar, 'label': label, 'value': value, 'evidence': evidence,
        'sources': list(dict.fromkeys(sources)), 'detail': [list(x) for x in detail if x[1] not in (None, '')],
        'calc': calc, 'fact': fact, 'metric': metric, 'headline': headline, 'range': list(range_) if range_ else None,
    }


def fact(key, label, value, category, amount=None):
    return {'key': key, 'label': label, 'value': value, 'category': category, 'amount': amount}


def _plausibility(monthly_sales: float, nodes: list[dict]) -> str:
    """A sales estimate far above what the person buys is flagged, not hidden."""
    stock = next((n['metric'][1] for n in nodes if n['id'] == 'sup:monthly'), None)
    if stock and monthly_sales > 5 * stock:
        return (f' Attention : c’est plus de 5 fois les achats de stock (≈ {dt(stock)} / mois). '
                'La journée relevée était peut-être exceptionnelle.')
    return ''


# ---------------------------------------------------------------- analysis

def analyse(docs: list[dict], voice: dict, ctx: dict) -> dict:
    """
    docs: [{'id', 'name', 'extracted'}] for every analysed document of the person.
    voice: merged voice-note facts (see extraction.normalize).
    ctx:   {'today'} (tests pin the date).
    """
    today = ctx.get('today') or date.today()
    say = ctx.get('progress') or (lambda value, stage: None)  # the analysis job shows each step
    by_kind = defaultdict(list)
    for d in docs:
        by_kind[d['extracted'].get('kind') or 'autre'].append(d)
    nodes, links = [], []

    # ---- Identité & Confiance
    say(76, 'Vérification de l’identité : CIN, patente, adresse')
    for d in by_kind['patente'][:1]:
        p = d['extracted'].get('patente') or {}
        since = p.get('since') or d['extracted'].get('date')
        years = None
        try:
            years = (today - date.fromisoformat(since)).days // 365
        except (TypeError, ValueError):
            pass
        value = f'Active depuis {fdate(since)}' if since else 'Patente fournie'
        if years is not None:
            value = f"{years} an{'s' if years > 1 else ''} d’ancienneté" if years >= 1 else 'Moins d’un an d’ancienneté'
        nodes.append(node('kyc:patente', 'identity', 'Patente', value, 'proven', sources=[d['id']],
                          detail=[('Activité', p.get('activity')), ('Depuis le', fdate(since) if since else None), ('N°', p.get('number'))],
                          fact=fact('patente', 'Ancienneté de la patente', value, 'activity')))

    # Address: read on CIN, patente, utility bills, CCP, invoices addressed to the person.
    addressed = [d for d in docs if d['extracted'].get('address')]
    if addressed:
        groups = []
        for d in addressed:
            for g in groups:
                if same_address(g[0]['extracted']['address'], d['extracted']['address']):
                    g.append(d)
                    break
            else:
                groups.append([d])
        best = max(groups, key=len)
        addr = next((d['extracted']['address'] for d in best if d['extracted'].get('kind') != 'cin'), best[0]['extracted']['address'])
        kinds = list(dict.fromkeys(KIND_LABELS.get(d['extracted'].get('kind'), 'Document') for d in best))
        if len(best) >= 2:
            value = f'Même adresse sur {len(best)} documents'
            calc = 'Adresse retrouvée sur : ' + ', '.join(kinds) + '.'
        else:
            value = 'Adresse relevée sur 1 document'
            calc = 'Ajoutez une autre pièce à votre adresse (STEG, SONEDE, patente) pour la confirmer.'
        detail = [('Adresse', addr)]
        if len(groups) > 1:
            detail.append(('À vérifier', f'{len(groups) - 1} autre(s) adresse(s) différente(s) sur vos pièces'))
        nodes.append(node('kyc:address', 'identity', 'Adresse vérifiée' if len(best) >= 2 else 'Adresse', value, 'proven',
                          sources=[d['id'] for d in best], detail=detail, calc=calc,
                          fact=fact('address', 'Adresse', f'{addr} ({len(best)} doc.)', 'other')))

    for d in by_kind['ccp'][:1]:
        a = d['extracted'].get('account') or {}
        value = 'Compte postal actif'
        if a.get('since'):
            value += f' depuis {fdate(a["since"])}'
        nodes.append(node('kyc:ccp', 'identity', 'Compte CCP', value, 'proven', sources=[d['id']],
                          detail=[('Compte', f'•••• {a["number"]}' if a.get('number') else None),
                                  ('Solde relevé', dt(a['balance']) if a.get('balance') is not None else None),
                                  ('Versements reçus', f"{a['credits']:.0f}" if a.get('credits') else None)],
                          fact=fact('ccp', 'Compte CCP', value, 'other')))
    if not by_kind['ccp'] and voice.get('ccp'):
        nodes.append(node('kyc:ccp', 'identity', 'Compte CCP', 'Compte CCP mentionné', 'declared',
                          calc='Dit dans la note vocale. Ajoutez un relevé CCP pour le prouver.',
                          fact=fact('ccp', 'Compte CCP', 'Mentionné dans la note vocale', 'other')))

    # ---- Charges fixes: utilities normalised to a month, arrears checked
    say(80, f"Charges fixes : {len(by_kind['utilite'])} facture(s) STEG / SONEDE ramenée(s) au mois")
    utilities = by_kind['utilite']
    per_issuer = defaultdict(list)
    for d in utilities:
        per_issuer[(d['extracted'].get('issuer') or d['extracted'].get('counterparty') or 'Facture').strip()].append(d)
    for issuer, ds in per_issuer.items():
        months_total, amount_total, lines = 0, 0.0, []
        kind_of = _utility(issuer)
        for d in ds:
            e = d['extracted']
            if e.get('amount') is None:
                continue
            default = {'steg': 2, 'sonede': 3}.get(kind_of, 1)
            m = _months(e.get('period_start'), e.get('period_end'), default)
            months_total += m
            amount_total += e['amount']
            lines.append(f"{dt(e['amount'])} pour {m} mois" + (f" ({fdate(e['period_start'])} → {fdate(e['period_end'])})" if e.get('period_start') else ''))
        if not months_total:
            continue
        monthly = amount_total / months_total
        label = {'steg': 'Électricité (STEG)', 'sonede': 'Eau (SONEDE)'}.get(kind_of, issuer)
        last = max(ds, key=lambda d: d['extracted'].get('date') or '')['extracted']
        nodes.append(node(f'fixed:{kind_of or slug(issuer)}', 'fixed', label, f'≈ {dt(monthly)} / mois', 'proven', sources=[d['id'] for d in ds],
                          detail=[('Factures', str(len(ds))), ('Consommation', last.get('consumption')), ('Dernière période', fdate(last.get('period_end')) if last.get('period_end') else None)],
                          calc='Ramené au mois : ' + ' ; '.join(lines) + f' → {dt(amount_total)} ÷ {months_total} mois.',
                          fact=fact(f'fixed_{kind_of or slug(issuer)}'[:40], f'Charge fixe — {label}', f'≈ {dt(monthly)} / mois', 'cost', round(monthly, 2)),
                          metric=('fixed_month', round(monthly, 2))))
    with_arrears = [d for d in utilities if d['extracted'].get('arrears') is not None]
    if with_arrears:
        due = sum(d['extracted']['arrears'] for d in with_arrears)
        if due <= 0:
            value = f"Aucun impayé sur {len(with_arrears)} facture{'s' if len(with_arrears) > 1 else ''}"
        else:
            value = f'Impayé de {dt(due)}'
        nodes.append(node('fixed:discipline', 'fixed', 'Discipline de paiement', value, 'proven', sources=[d['id'] for d in with_arrears],
                          calc='Montant « arriéré / impayé » lu sur chaque facture.',
                          fact=fact('payment_discipline', 'Factures payées à temps' if due <= 0 else 'Impayés', value, 'other')))

    # ---- Fournisseurs de stock (never utilities)
    say(84, 'Fournisseurs de stock : regroupement des factures d’achat')
    purchases = [d for d in by_kind['facture'] + by_kind['recu']
                 if d['extracted'].get('role') != 'customer' and not d['extracted'].get('sales') and d['extracted'].get('amount') is not None]
    per_supplier = defaultdict(list)
    for d in purchases:
        per_supplier[d['extracted'].get('counterparty') or d['extracted'].get('issuer') or 'Fournisseur non nommé'].append(d)
    for name, ds in sorted(per_supplier.items(), key=lambda kv: -sum(d['extracted']['amount'] for d in kv[1]))[:5]:
        total = sum(d['extracted']['amount'] for d in ds)
        items = list(dict.fromkeys(i['name'] for d in ds for i in d['extracted'].get('items') or []))
        dates = sorted(d['extracted']['date'] for d in ds if d['extracted'].get('date'))
        nodes.append(node(f'sup:{slug(name)}', 'suppliers', name, f"{dt(total)} sur {factures(len(ds))}", 'proven',
                          sources=[d['id'] for d in ds],
                          detail=[('Articles', ', '.join(items[:5])), ('Période', f'{fdate(dates[0])} → {fdate(dates[-1])}' if len(dates) > 1 else fdate(dates[0]) if dates else None)],
                          fact=fact('supplier', 'Fournisseur de stock', name, 'supplier', round(total, 2))))
    for name in voice.get('suppliers') or []:
        if not any(same_item(name, s) for s in per_supplier):
            nodes.append(node(f'sup:{slug(name)}', 'suppliers', name, 'Cité dans la note vocale', 'declared',
                              calc='Ajoutez une facture de ce fournisseur pour le prouver.',
                              fact=fact('supplier', 'Fournisseur (déclaré)', name, 'supplier')))
    if purchases:
        total = sum(d['extracted']['amount'] for d in purchases)
        dates = sorted(d['extracted']['date'] for d in purchases if d['extracted'].get('date'))
        span = (date.fromisoformat(dates[-1]) - date.fromisoformat(dates[0])).days if len(dates) >= 2 else 0
        n = len(purchases)
        if span >= 20:
            # Invoices spread over several weeks: a monthly figure is a fair estimate.
            months = max(1, round(span / 30.4) + 1)
            monthly = total / months
            nodes.append(node('sup:monthly', 'suppliers', 'Achats estimés', f'≈ {dt(rounded(monthly))} / mois', 'estimated',
                              sources=[d['id'] for d in purchases], headline=True,
                              calc=f'{dt(total)} justifiés sur {factures(n)} entre {fdate(dates[0])} et {fdate(dates[-1])}, soit ≈ {months} mois. '
                                   'C’est un minimum : les factures non fournies ne sont pas comptées.',
                              fact=fact('monthly_costs', 'Achats de stock estimés (pièces fournies)', f'≈ {dt(rounded(monthly))} / mois', 'cost', round(monthly, 2)),
                              metric=('stock_month', round(monthly, 2))))
        else:
            # A few invoices close together are not a month of purchases: shown as observed, never extrapolated.
            when = f'du {fdate(dates[0])} au {fdate(dates[-1])}' if span else (f'le {fdate(dates[0])}' if dates else '')
            nodes.append(node('sup:observed', 'suppliers', 'Achats justifiés', f'{dt(total)} sur {factures(n)}', 'proven',
                              sources=[d['id'] for d in purchases], headline=True,
                              calc=f'Montant lu sur les {factures(n)} ({when}). C’est un échantillon de vos achats, pas leur total : '
                                   'il n’est ni ramené au mois ni retiré des ventes. D’autres factures permettront d’estimer vos achats mensuels.',
                              fact=fact('stock_observed', 'Achats justifiés (pièces fournies)', f'{dt(total)} sur {factures(n)}', 'cost', round(total, 2)),
                              metric=('stock_observed', round(total, 2))))

    # ---- Ventes & Revenus: observed days stay visible, the month is an estimate
    say(88, 'Ventes : montants constatés et fourchette prudente')
    sales_docs = [d for d in by_kind['ventes'] + by_kind['recu'] if d['extracted'].get('sales')]
    entries = [(d, s) for d in sales_docs for s in d['extracted']['sales']]
    observed_total = sum((s.get('amount') or (s.get('qty') or 0) * (s.get('unit_price') or 0)) for _d, s in entries)
    days = sorted({s.get('date') or d['extracted'].get('date') or d['id'] for d, s in entries}, key=str)
    if entries and observed_total > 0:
        n_days = len(days)
        sample = '1 jour de ventes fourni' if n_days == 1 else f'{n_days} jours de ventes fournis'
        when = f' ({fdate(days[0])})' if n_days == 1 and isinstance(days[0], str) else ''
        nodes.append(node('sales:observed', 'sales', 'Ventes justifiées', f'{dt(observed_total)} sur {sample}', 'proven',
                          sources=[d['id'] for d in sales_docs],
                          detail=[('Lignes de vente', str(len(entries))), ('Moyenne par jour fourni', dt(observed_total / n_days))],
                          calc=f'Somme des ventes écrites sur les pièces fournies (cahier, reçus){when}.',
                          fact=fact('sales_observed', 'Ventes justifiées (pièces fournies)', f'{dt(observed_total)} sur {sample}', 'income', round(observed_total, 2))))
        open_days = voice.get('open_days_per_week')
        month_days = round(open_days * 4.33) if open_days else WORKING_DAYS
        monthly = observed_total / n_days * month_days
        basis = f'ouvert {open_days:.0f} jours sur 7, selon la note vocale' if open_days else 'hypothèse : ouvert 6 jours sur 7'
        # The shorter the sample, the wider the range: never a figure to the dinar from one page.
        spread = 0.3 if n_days == 1 else 0.2 if n_days < 7 else 0.1
        low, high = rounded(monthly * (1 - spread)), rounded(monthly * (1 + spread))
        nodes.append(node('sales:monthly', 'sales', 'Ventes estimées', f'{dt_range(low, high)} / mois', 'estimated',
                          sources=[d['id'] for d in sales_docs], headline=True, range_=(low, high),
                          calc=f'Extrapolé à partir de {sample} : {dt(observed_total / n_days)} par jour × {month_days} jours ({basis}) '
                               f'≈ {dt(round(monthly))}. L’échantillon est court, d’où une fourchette prudente de ± {spread * 100:.0f} %. '
                               'D’autres pages du cahier la resserreront.'
                               + _plausibility(monthly, nodes),
                          detail=[('Jours fournis', str(n_days)), ('Jours comptés par mois', str(month_days)), ('Valeur centrale', f'≈ {dt(round(monthly))}')],
                          fact=fact('monthly_income', 'Ventes mensuelles estimées', f'{dt_range(low, high)} / mois', 'income', round(monthly, 2)),
                          metric=('sales_month', round(monthly))))
    elif voice.get('declared_monthly_sales'):
        v = voice['declared_monthly_sales']
        nodes.append(node('sales:monthly', 'sales', 'Ventes annoncées (non justifiées)', f'≈ {dt(v)} / mois', 'declared', headline=True,
                          calc='Montant dit dans la note vocale. Une page du cahier de ventes permettrait de le vérifier.',
                          fact=fact('monthly_income', 'Revenu mensuel déclaré', f'≈ {dt(v)} / mois', 'income', round(v, 2)),
                          metric=('sales_month', round(v, 2))))

    named = list(dict.fromkeys(s.get('customer') for _d, s in entries if s.get('customer')))
    named += [d['extracted']['counterparty'] for d in by_kind['facture'] if d['extracted'].get('role') == 'customer' and d['extracted'].get('counterparty')]
    for name in list(dict.fromkeys(named))[:3]:
        nodes.append(node(f'cus:{slug(name)}', 'sales', 'Client régulier', name, 'proven',
                          sources=[d['id'] for d, s in entries if s.get('customer') == name] or
                                  [d['id'] for d in by_kind['facture'] if d['extracted'].get('counterparty') == name],
                          fact=fact('customer', 'Client', name, 'customer')))
    anonymous = sum(1 for _d, s in entries if not s.get('customer'))
    if anonymous:
        nodes.append(node('cus:walkin', 'sales', 'Clientèle', 'Clients de passage (vente au détail)', 'proven',
                          sources=[d['id'] for d in sales_docs],
                          calc=f'{anonymous} vente(s) sans nom de client dans le cahier : vente au comptoir.',
                          fact=fact('customer', 'Clientèle', 'Clients de passage (vente au détail)', 'customer')))
    elif voice.get('customer_profile'):
        nodes.append(node('cus:profile', 'sales', 'Clientèle', voice['customer_profile'], 'declared', calc='Dit dans la note vocale.',
                          fact=fact('customer', 'Clientèle', voice['customer_profile'], 'customer')))
    if voice.get('cash_share') is not None:
        nodes.append(node('sales:cash', 'sales', 'Paiement en espèces', f"{voice['cash_share']:.0f} % des ventes", 'declared',
                          calc='Dit dans la note vocale.',
                          fact=fact('cash_share', 'Ventes en espèces', f"{voice['cash_share']:.0f} %", 'income')))

    # ---- Cross-document: an item bought on an invoice and resold in the sales book = observed gross margin
    say(92, 'Recoupements entre pièces : articles achetés et revendus, adresses')
    matches = []
    for d in purchases:
        for it in d['extracted'].get('items') or []:
            buy = it.get('piece_price') or it.get('unit_price')
            if not buy:
                continue
            for sd, s in entries:
                sell = s.get('unit_price')
                if not sell:
                    continue
                same = (same_item(it['product'], s['product']) if it.get('product') and s.get('product')
                        else same_item(it['name'], s.get('label') or ''))
                rate = (sell - buy) / sell
                if same and 0 < rate <= 0.6:  # outside this range the units differ (pack vs piece): not a margin
                    matches.append((it, d, s, sd, buy, sell, rate))
    if matches:
        rates = sorted(m[6] for m in matches)
        mid = len(rates) // 2
        pct = round((rates[mid] if len(rates) % 2 else (rates[mid - 1] + rates[mid]) / 2) * 100)  # one rounded value, used everywhere
        rate = pct / 100
        names = list(dict.fromkeys((m[2].get('product') or m[2].get('label') or m[0]['name']) for m in matches))
        lines = [f"{(s.get('product') or s.get('label') or it['name']).capitalize()} acheté {_price(buy)}, vendu {_price(sell)} l’unité : {r * 100:.0f} %"
                 for it, _d, s, _sd, buy, sell, r in matches[:3]]
        nodes.append(node('sales:margin', 'sales', 'Marge brute observée', f"≈ {pct} % sur {len(names)} article{'s' if len(names) > 1 else ''} recoupé{'s' if len(names) > 1 else ''}", 'proven',
                          sources=list(dict.fromkeys([m[1]['id'] for m in matches] + [m[3]['id'] for m in matches])),
                          detail=[('Articles recoupés', ', '.join(names[:4])), ('Recoupements', str(len(matches)))],
                          calc='Mêmes articles sur une facture d’achat et dans le cahier de ventes. ' + ' ; '.join(lines) + '.'
                               + (f' Valeur médiane sur {len(matches)} articles.' if len(matches) > 1 else ''),
                          fact=fact('margin', 'Marge brute observée', f'≈ {pct} %', 'other'),
                          metric=('margin_rate', rate)))
        supplier_nodes = list(dict.fromkeys(f"sup:{slug(m[1]['extracted'].get('counterparty') or m[1]['extracted'].get('issuer') or 'Fournisseur non nommé')}" for m in matches))
        links.append({'id': 'link:margin', 'kind': 'margin', 'label': f'Marge brute ≈ {pct} %',
                      'nodes': supplier_nodes + ['sales:observed', 'sales:margin'], 'anchor': 'sales:margin',
                      'description': f"Les mêmes articles ({', '.join(names[:3])}) apparaissent sur une facture d’achat et dans le cahier de ventes : "
                                     'la différence entre prix d’achat et prix de vente donne la marge brute réelle.'})

    addr_node = next((n for n in nodes if n['id'] == 'kyc:address'), None)
    if addr_node and len(addr_node['sources']) >= 2:
        linked = [n['id'] for n in nodes if n['id'] != 'kyc:address' and set(n['sources']) & set(addr_node['sources'])]
        links.append({'id': 'link:address', 'kind': 'address', 'label': f"Adresse × {len(addr_node['sources'])}",
                      'nodes': ['kyc:address'] + linked, 'anchor': 'kyc:address',
                      'description': addr_node['calc']})

    # ---- Projet de crédit
    if voice.get('credit_use'):
        nodes.append(node('credit:voice', 'credit', 'Usage prévu', voice['credit_use'], 'declared',
                          calc='Objectif de financement exprimé dans la note vocale ou le projet, reformulé en français.', headline=True,
                          fact=fact('credit_use', 'Usage du crédit', voice['credit_use'][:200], 'activity')))

    # The business at the centre: the AI's precise label, else the patente's activity.
    patente_activity = next(((d['extracted'].get('patente') or {}).get('activity') for d in by_kind['patente']), None)
    label = voice.get('activity_label') or (patente_activity.strip().capitalize() if patente_activity else None)

    # How much of the activity the pieces cover. Separate from how strong each proof is:
    # a trader who kept few invoices is not a risky trader.
    sales_days = len(days) if entries else 0
    p_dates = sorted(d['extracted']['date'] for d in purchases if d['extracted'].get('date'))
    coverage = {
        'sales_days': sales_days,
        'purchase_invoices': len(purchases),
        'purchase_span_days': (date.fromisoformat(p_dates[-1]) - date.fromisoformat(p_dates[0])).days if len(p_dates) >= 2 else 0,
        'utility_bills': len(utilities),
        'utility_months': sum(_months(d['extracted'].get('period_start'), d['extracted'].get('period_end'),
                                      {'steg': 2, 'sonede': 3}.get(_utility(d['extracted'].get('issuer') or d['extracted'].get('counterparty') or ''), 1))
                              for d in utilities),
        'has_voice': bool(ctx.get('has_voice')),
        'unread': [d['name'] for d in docs if d['extracted'].get('unread')],
    }

    return {'version': GRAPH_VERSION, 'generated_at': today.isoformat(), 'activity_label': label, 'coverage': coverage,
            'nodes': nodes, 'links': links}


def merge_voice(results: list[dict]) -> dict:
    """Voice facts from all batches, newest first: the latest answer wins, field by field."""
    out = {'suppliers': []}
    for r in results:
        v = r.get('voice') or {}
        a = r.get('activity') or {}  # batches analysed before the graph rewrite
        legacy = {'credit_use': a.get('credit_use'), 'cash_share': a.get('cash_share')}
        for k, val in (legacy | {k: x for k, x in v.items() if x not in (None, '', [], False)}).items():
            if val in (None, '', [], False):
                continue
            if k == 'suppliers':
                out['suppliers'] += [s for s in val if s not in out['suppliers']]
            else:
                out.setdefault(k, val)
    return out
