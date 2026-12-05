"""
Read uploaded papers + a voice note. The AI only READS: it reports, piece by piece, what is
written on each paper. Every total, monthly estimate and cross-check is computed by code in
documents/insights.py.

Both extractors return the SAME normalized shape:
  {
    'documents': [doc, ...]  one per file, in upload order (see _doc for the fields),
    'transcript': str,
    'voice': {'activity_label', 'credit_use', 'customer_profile', 'cash_share', 'open_days_per_week',
              'declared_monthly_sales', 'suppliers', 'ccp'},
  }
- gemini_extract(): one multimodal Gemini call (images, PDFs, audio).
- offline_extract(): deterministic stand-in so the demo runs without an API key. It reads the
  file name (cin, patente, steg, sonede, ccp, cahier/ventes, facture...).
"""

from __future__ import annotations

import hashlib
import unicodedata
from datetime import date, timedelta

import logging

from common.ai import AIUnavailable, generate_json

logger = logging.getLogger(__name__)

KINDS = ('cin', 'patente', 'facture', 'utilite', 'ccp', 'ventes', 'recu', 'bilan', 'autre')

PROMPT = """Tu es un analyste de microfinance en Tunisie. Tu reçois les pièces d'une personne sans historique bancaire
(petit commerce, artisan, projet rural, souvent informel) : CIN, patente, factures de fournisseurs, factures STEG ou SONEDE,
relevés CCP de La Poste, pages de cahier de ventes écrites à la main, reçus, bilans. Parfois une note vocale (darija ou
français) explique le contexte. Activité déclarée : "{activity}". Projet : "{project}".

Ton rôle est de LIRE, pas de calculer : recopie ce qui est écrit, ne fais aucune moyenne ni estimation mensuelle.

Réponds UNIQUEMENT avec un objet JSON de cette forme :
{{
  "documents": [{{
    "index": 0,
    "kind": "cin | patente | facture | utilite | ccp | ventes | recu | bilan | autre",
    "issuer": "émetteur (ex. STEG, SONEDE, nom du grossiste) ou null",
    "counterparty": "fournisseur ou client concerné ou null",
    "role": "supplier si la personne paie, customer si elle est payée, null sinon",
    "holder": "nom du titulaire (CIN, patente, facture, compte) ou null",
    "address": "adresse complète telle qu'écrite ou null",
    "date": "AAAA-MM-JJ ou null",
    "period_start": "AAAA-MM-JJ ou null", "period_end": "AAAA-MM-JJ ou null",
    "amount": montant total TND ou null,
    "arrears": montant impayé / arriéré indiqué (0 si la facture indique aucun impayé) ou null,
    "consumption": "consommation (ex. 312 kWh, 18 m3) ou null",
    "items": [{{"name": "libellé tel qu'écrit", "product": "produit générique court en français, en minuscules (ex. lait, huile d'olive, pâtes, eau minérale)",
                "qty": nombre ou null, "unit": "kg, L, pack, pièce... ou null", "unit_price": nombre ou null,
                "piece_price": "prix d'UNE unité vendue au détail (ex. une brique dans un pack de 6) ou null", "total": nombre ou null}}],
    "sales": [{{"date": "AAAA-MM-JJ ou null", "label": "libellé traduit en français (traduis l'arabe ou la darija)",
                "product": "même vocabulaire générique que pour items", "qty": nombre ou null, "unit_price": prix d'une unité ou null,
                "amount": nombre ou null, "customer": "nom ou null"}}],
    "patente": {{"number": "...", "activity": "...", "since": "AAAA-MM-JJ"}} ou null,
    "account": {{"number": "4 derniers chiffres seulement", "balance": nombre ou null, "since": "AAAA-MM-JJ ou null", "credits": nombre de versements reçus ou null}} ou null,
    "confidence": "haute | moyenne | faible"
  }}],
  "transcript": "transcription française fidèle de la note vocale, ou chaîne vide",
  "voice": {{"activity_label": "activité précise en 2 à 5 mots en français (ex. Épicerie alimentation générale), d'après la patente, les factures, la note vocale et l'activité déclarée",
             "credit_use": "objectif de financement en une phrase en français clair, tiré de la note vocale ou du projet ; null si aucun besoin de crédit n'est exprimé (décrire son activité n'est pas un objectif de crédit)",
             "customer_profile": "qui achète (ex. clients de passage, boutiques) ou null",
             "cash_share": pourcentage des ventes payées en espèces ou null, "open_days_per_week": nombre ou null,
             "declared_monthly_sales": montant des ventes par mois annoncé ou null, "suppliers": ["..."], "ccp": true si la personne dit avoir un compte CCP}}
}}
Règles :
- Un élément de "documents" par fichier, dans l'ordre reçu (index 0 = premier fichier).
- Une facture STEG, SONEDE, téléphone ou internet est "utilite", jamais "facture".
- "sales" sert pour un cahier de ventes ou un reçu de vente : une ligne par vente écrite.
- N'invente pas : null si absent. Ne recopie jamais un numéro de CIN ou de compte complet."""

VOICE_ONLY = """
Cette fois tu ne reçois aucune pièce, seulement la note vocale s'il y en a une, et le texte du projet ci-dessus :
"documents" est une liste vide. Remplis "transcript" et "voice"."""


def shrink(data: bytes, mime: str, max_side: int = 1800) -> tuple[bytes, str]:
    """Phone photos are often 3-5 MB: resize big images before sending them. Smaller uploads
    are faster and far less likely to be cut by the network; the text stays readable."""
    if not mime.startswith('image/') or len(data) < 900_000:
        return data, mime
    try:
        from io import BytesIO

        from PIL import Image, ImageOps

        img = ImageOps.exif_transpose(Image.open(BytesIO(data))).convert('RGB')
        img.thumbnail((max_side, max_side))
        out = BytesIO()
        img.save(out, 'JPEG', quality=85)
        return out.getvalue(), 'image/jpeg'
    except Exception:  # noqa: BLE001 — send the original rather than fail
        return data, mime


def _read_with_retry(prompt, parts, attempts: int = 2):
    """A dropped connection on one piece should not leave it unread: try again, then give up."""
    import time

    for n in range(attempts):
        try:
            return generate_json(prompt, parts)
        except AIUnavailable:
            if n == attempts - 1:
                raise
            time.sleep(1.5 * (n + 1))


def gemini_extract(files, voice, activity: str, project: str, on_progress=None) -> dict:
    """One Gemini call per piece, four at a time, plus one for the voice note and project text.
    Each piece is read alone: every cross-document link is made by code afterwards, so nothing
    is lost, and the progress shown is the real number of pieces read.
    on_progress(done, total, label) is called from this thread as each call returns."""
    from concurrent.futures import ThreadPoolExecutor, wait, FIRST_COMPLETED

    prompt = PROMPT.format(activity=activity or 'non précisée', project=project or 'non précisé')
    tasks = {('doc', i): [shrink(f['data'], f['mime_type'])] for i, f in enumerate(files)}
    if voice or project:
        tasks[('voice', 0)] = [(voice['data'], voice['mime_type'])] if voice else []
    labels = {('doc', i): f['name'] for i, f in enumerate(files)} | {('voice', 0): 'note vocale' if voice else 'description du projet'}
    total, done, results, failed = len(tasks), 0, {}, []
    with ThreadPoolExecutor(max_workers=4) as pool:
        pending = {pool.submit(_read_with_retry, prompt if key[0] == 'doc' else prompt + VOICE_ONLY, parts): key for key, parts in tasks.items()}
        while pending:
            finished, _ = wait(pending, timeout=1.5, return_when=FIRST_COMPLETED)
            if not finished and on_progress:
                on_progress(done, total, None)  # heartbeat: the bar creeps while the AI reads
            for fut in finished:
                key = pending.pop(fut)
                done += 1
                try:
                    results[key] = fut.result()
                except AIUnavailable as exc:
                    failed.append(key)
                    logger.warning('Gemini could not read %s: %s', labels[key], exc)
                if on_progress:
                    on_progress(done, total, labels[key])
    if files and all(('doc', i) in failed for i in range(len(files))):
        raise AIUnavailable('no piece could be read')
    docs = []
    for i in range(len(files)):
        raw = results.get(('doc', i)) or {}
        doc = (raw.get('documents') or [{}])[0] if isinstance(raw.get('documents'), list) else {}
        docs.append({**(doc if isinstance(doc, dict) else {}), 'index': i} if raw else {'index': i, 'confidence': 'faible', 'unread': True})
    v = results.get(('voice', 0)) or {}
    voice_block = dict(v.get('voice') or {}) if isinstance(v.get('voice'), dict) else {}
    # The precise activity is best read on the patente or the invoices.
    for i in range(len(files)):
        label = ((results.get(('doc', i)) or {}).get('voice') or {}).get('activity_label') if isinstance((results.get(('doc', i)) or {}).get('voice'), dict) else None
        if label and (not voice_block.get('activity_label') or (docs[i].get('kind') == 'patente')):
            voice_block['activity_label'] = label
    return normalize({'documents': docs, 'transcript': v.get('transcript') or '', 'voice': voice_block}, len(files))


# ---------------------------------------------------------------- normalization

def _num(v):
    try:
        return round(float(v), 2) if v not in (None, '') else None
    except (TypeError, ValueError):
        return None


def _str(v, n=160):
    return str(v).strip()[:n] if v not in (None, '') else None


def _date(v):
    try:
        return date.fromisoformat(str(v)[:10]).isoformat() if v else None
    except ValueError:
        return None


UTILITY_WORDS = ('steg', 'sonede', 'telecom', 'ooredoo', 'orange tunisie', 'topnet', 'electricite', 'distribution des eaux')
NAME_HINTS = [('patente', 'patente'), ('cin', 'cin'), ('identit', 'cin'), ('steg', 'utilite'), ('sonede', 'utilite'), ('ccp', 'ccp'),
              ('cahier', 'ventes'), ('recette', 'ventes'), ('vente', 'ventes')]


def _plain(s) -> str:
    return unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode().lower()


def _kind(d: dict, filename: str = '') -> str:
    kind = d.get('kind') if d.get('kind') in KINDS else 'autre'
    who = _plain(f"{d.get('issuer') or ''} {d.get('counterparty') or ''}")
    if kind in ('facture', 'recu', 'autre') and any(w in who for w in UTILITY_WORDS):
        return 'utilite'  # a utility bill is a fixed cost, never a stock supplier
    if kind == 'autre':
        name = _plain(filename)
        kind = next((k for hint, k in NAME_HINTS if hint in name), kind)
    return kind


def _doc(i: int, d: dict, filename: str = '') -> dict:
    d = dict(d)
    d['items'] = [x if isinstance(x, dict) else {'name': x} for x in (d.get('items') or []) if x]
    items = [
        {'name': _str(x.get('name'), 80), 'product': _str(x.get('product'), 40), 'qty': _num(x.get('qty')), 'unit': _str(x.get('unit'), 12),
         'unit_price': _num(x.get('unit_price')), 'piece_price': _num(x.get('piece_price')), 'total': _num(x.get('total'))}
        for x in (d.get('items') or []) if isinstance(x, dict) and x.get('name')
    ][:12]
    sales = []
    for x in (d.get('sales') or [])[:40]:
        if not isinstance(x, dict):
            continue
        qty, amount, price = _num(x.get('qty')), _num(x.get('amount')), _num(x.get('unit_price'))
        if price is None and amount and qty:
            price = round(amount / qty, 3)  # the notebook writes the line total: the unit price follows
        sales.append({'date': _date(x.get('date')), 'label': _str(x.get('label'), 80), 'product': _str(x.get('product'), 40), 'qty': qty,
                      'unit_price': price, 'amount': amount, 'customer': _str(x.get('customer'), 80)})
    patente = d.get('patente') if isinstance(d.get('patente'), dict) else None
    account = d.get('account') if isinstance(d.get('account'), dict) else None
    return {
        'index': i,
        'kind': _kind(d, filename),
        'issuer': _str(d.get('issuer')),
        'counterparty': _str(d.get('counterparty')),
        'role': d.get('role') if d.get('role') in ('supplier', 'customer') else None,
        'holder': _str(d.get('holder')),
        'address': _str(d.get('address'), 200),
        'date': _date(d.get('date')),
        'period_start': _date(d.get('period_start')),
        'period_end': _date(d.get('period_end')),
        'amount': _num(d.get('amount')),
        'arrears': _num(d.get('arrears')),
        'consumption': _str(d.get('consumption'), 40),
        'items': items,
        'sales': sales,
        'patente': {'number': _str(patente.get('number'), 30), 'activity': _str(patente.get('activity'), 80), 'since': _date(patente.get('since'))} if patente else None,
        'account': {'number': _str(account.get('number'), 8), 'balance': _num(account.get('balance')), 'since': _date(account.get('since')),
                    'credits': _num(account.get('credits'))} if account else None,
        'confidence': d.get('confidence') if d.get('confidence') in ('haute', 'moyenne', 'faible') else 'moyenne',
        'unread': bool(d.get('unread')),
    }


def upgrade(extracted: dict, filename: str = '') -> dict:
    """Bring a stored extraction (also from before the graph rewrite) to the current shape.
    Idempotent. An old customer receipt (role "customer", no sales lines) becomes one sales line."""
    e = _doc(extracted.get('index', 0), extracted, filename)
    if e['kind'] in ('autre', 'recu', 'ventes') and extracted.get('role') == 'customer' and not e['sales'] and e['amount']:
        e['kind'] = 'ventes'
        e['sales'] = [{'date': e['date'], 'label': ', '.join(i['name'] for i in e['items'][:4]) or 'Ventes', 'qty': None,
                       'unit_price': None, 'amount': e['amount'], 'customer': e['counterparty']}]
    return e


def normalize(raw: dict, count: int) -> dict:
    docs = []
    for i in range(count):
        d = next((x for x in raw.get('documents', []) if isinstance(x, dict) and x.get('index') == i), None) or {}
        docs.append(_doc(i, d))
    v = raw.get('voice') if isinstance(raw.get('voice'), dict) else {}
    return {
        'documents': docs,
        'transcript': raw.get('transcript') or '',
        'voice': {
            'activity_label': _str(v.get('activity_label'), 60),
            'credit_use': _str(v.get('credit_use'), 300),
            'customer_profile': _str(v.get('customer_profile')),
            'cash_share': _num(v.get('cash_share')),
            'open_days_per_week': _num(v.get('open_days_per_week')),
            'declared_monthly_sales': _num(v.get('declared_monthly_sales')),
            'suppliers': [str(x)[:80] for x in (v.get('suppliers') or [])][:4],
            'ccp': bool(v.get('ccp')),
        },
    }


# ---------------------------------------------------------------- offline extractor

def _h(*parts) -> int:
    return int(hashlib.sha256('|'.join(map(str, parts)).encode()).hexdigest(), 16)


# What a supplier invoice and a sales page hold, per kind of activity. One item is both bought
# and resold, so the offline demo shows an observed margin.
CATALOGS = {
    'tissage': {
        'supplier': 'Laine — Souk El Blaghjia',
        'buy': [('Laine teinte', 'kg', 14.0, 30), ('Teinture naturelle', 'lot', 35.0, 2), ('Fil de chaîne coton', 'bobine', 9.5, 6)],
        'sell': [('Laine teinte', 'kg', 19.0, 2), ('Coussin tissé', 'pièce', 45.0, 1)],
        'credit_use': 'Acheter un deuxième métier à tisser pour livrer deux boutiques de plus',
    },
    'epicerie': {
        'supplier': 'Grossiste Ben Arous',
        'buy': [('Lait demi-écrémé 1 L', 'brique', 1.35, 48), ('Huile végétale 1 L', 'bouteille', 4.2, 24), ('Sucre 1 kg', 'paquet', 1.6, 30)],
        'sell': [('Lait demi-écrémé 1 L', 'brique', 1.6, 22), ('Huile végétale 1 L', 'bouteille', 4.9, 7), ('Pain', 'pièce', 0.25, 60)],
        'credit_use': 'Acheter un réfrigérateur vitrine pour vendre les produits frais',
    },
    'couture': {
        'supplier': 'Tissus Ennour',
        'buy': [('Tissu coton', 'm', 8.0, 30), ('Fil à coudre', 'bobine', 2.5, 12), ('Boutons', 'sachet', 3.0, 5)],
        'sell': [('Retouche', 'pièce', 8.0, 6), ('Robe sur mesure', 'pièce', 85.0, 1), ('Tissu coton', 'm', 11.0, 4)],
        'credit_use': 'Acheter une surjeteuse pour accepter les commandes des écoles',
    },
    'default': {
        'supplier': 'Grossiste régional',
        'buy': [('Marchandise A', 'pièce', 6.0, 40), ('Marchandise B', 'pièce', 12.0, 15)],
        'sell': [('Marchandise A', 'pièce', 8.5, 14), ('Marchandise B', 'pièce', 16.0, 4)],
        'credit_use': 'Augmenter le stock pour vendre davantage',
    },
}

STREETS = ['Rue Ali Belhouane', 'Avenue de la République', 'Rue Ibn Khaldoun', 'Rue de la Mosquée', 'Avenue Habib Bourguiba']


def _catalog(activity: str) -> dict:
    a = (activity or '').lower()
    if any(k in a for k in ('tiss', 'tapis', 'laine', 'mergoum')):
        return CATALOGS['tissage']
    if any(k in a for k in ('épic', 'epic', 'aliment', 'commerce', 'boutique')):
        return CATALOGS['epicerie']
    if any(k in a for k in ('cout', 'tissu', 'confection')):
        return CATALOGS['couture']
    return CATALOGS['default']


def _first_of_month(d: date, back: int) -> date:
    y, m = d.year, d.month - back
    while m <= 0:
        y, m = y - 1, m + 12
    return date(y, m, 1)


def offline_extract(files, voice, activity: str, project: str, context: dict | None = None) -> dict:
    ctx = context or {}
    name = ctx.get('name') or 'Titulaire'
    region = ctx.get('region') or 'Tunis'
    street = STREETS[_h(name) % len(STREETS)]
    number = 5 + _h(name, 'n') % 60
    address = f'{number}, {street}, {region}'
    cat = _catalog(activity)
    today = date.today()
    docs = []
    supplier_seen = 0
    for i, f in enumerate(files):
        n = f['name'].lower()
        s = _h(n, name)  # not the file size: the demo pieces show the same figures the extractor returns
        d = {'index': i, 'confidence': 'moyenne'}
        if 'cin' in n or 'identit' in n:
            # The CIN writes the address its own way: the cross-check must still match it.
            d |= {'kind': 'cin', 'holder': name, 'address': f"{number} {street.replace('Avenue', 'Av.').upper()} {region.upper()}",
                  'date': date(today.year - 4, 3, 12).isoformat()}
        elif 'patente' in n:
            since = date(today.year - (3 + s % 6), 1 + s % 12, 1)
            d |= {'kind': 'patente', 'holder': name, 'address': address, 'date': since.isoformat(),
                  'patente': {'number': f'{s % 10**7:07d}', 'activity': activity or 'Commerce de détail', 'since': since.isoformat()}}
        elif 'steg' in n or 'electric' in n:
            start, end = _first_of_month(today, 3), _first_of_month(today, 1) - timedelta(days=1)
            amount = float(70 + s % 90)
            d |= {'kind': 'utilite', 'issuer': 'STEG', 'holder': name, 'address': address, 'date': (end + timedelta(days=12)).isoformat(),
                  'period_start': start.isoformat(), 'period_end': end.isoformat(), 'amount': amount, 'arrears': 0.0,
                  'consumption': f'{180 + s % 260} kWh'}
        elif 'sonede' in n:
            start, end = _first_of_month(today, 4), _first_of_month(today, 1) - timedelta(days=1)
            d |= {'kind': 'utilite', 'issuer': 'SONEDE', 'holder': name, 'address': address, 'date': (end + timedelta(days=15)).isoformat(),
                  'period_start': start.isoformat(), 'period_end': end.isoformat(), 'amount': float(28 + s % 40), 'arrears': 0.0,
                  'consumption': f'{14 + s % 20} m3'}
        elif 'ccp' in n or 'poste' in n:
            d |= {'kind': 'ccp', 'issuer': 'La Poste Tunisienne', 'holder': name, 'address': address, 'date': (today - timedelta(days=9)).isoformat(),
                  'account': {'number': f'{s % 10**4:04d}', 'balance': float(300 + s % 1200), 'since': date(today.year - 2, 6, 1).isoformat(),
                              'credits': float(4 + s % 6)}}
        elif any(k in n for k in ('cahier', 'vente', 'journal', 'caisse')):
            day = (today - timedelta(days=3 + s % 10)).isoformat()
            sales = [{'date': day, 'label': lbl, 'qty': float(q), 'unit_price': p, 'amount': round(p * q, 2), 'customer': None}
                     for lbl, _u, p, q in cat['sell']]
            d |= {'kind': 'ventes', 'date': day, 'amount': round(sum(x['amount'] for x in sales), 2), 'sales': sales, 'confidence': 'faible'}
        elif 'bilan' in n:
            d |= {'kind': 'bilan', 'date': date(today.year - 1, 12, 31).isoformat(), 'amount': float(4000 + s % 9000)}
        else:
            # Supplier invoice. Later invoices come from the same supplier, a month apart.
            when = today - timedelta(days=12 + 30 * supplier_seen + s % 6)
            factor = 1 + (s % 3) / 10
            items = [{'name': lbl, 'qty': float(round(q * factor)), 'unit': u, 'unit_price': p, 'total': round(p * round(q * factor), 2)}
                     for lbl, u, p, q in cat['buy']]
            d |= {'kind': 'recu' if any(k in n for k in ('recu', 'reçu', 'ticket')) else 'facture', 'issuer': cat['supplier'],
                  'counterparty': cat['supplier'], 'role': 'supplier', 'holder': name, 'date': when.isoformat(),
                  'amount': round(sum(x['total'] for x in items), 2), 'items': items}
            supplier_seen += 1
        docs.append(d)

    raw = {'documents': docs, 'transcript': '', 'voice': {}}
    if voice:
        raw['transcript'] = (
            f"J'achète ma marchandise chez {cat['supplier']}, à peu près chaque mois. "
            "Je vends surtout à des clients de passage, presque toujours en espèces, six jours sur sept. "
            f"Avec le crédit, je voudrais : {(project or cat['credit_use']).rstrip('.').lower()}."
        )
        raw['voice'] = {'credit_use': project or cat['credit_use'], 'customer_profile': 'Clients de passage', 'cash_share': 85,
                        'open_days_per_week': 6, 'suppliers': [cat['supplier']], 'ccp': False}
    return normalize(raw, len(files))
