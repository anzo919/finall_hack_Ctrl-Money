"""
What the assistant can do, as a closed list. Each tool declares its fields; code checks every value
the model proposes, works out what is missing, and runs the action with the same functions as the
app's own pages (so the same rules, ownership checks and audit apply).

Tools with `confirm=True` change the person's file: they run only after « Confirmer ».
Information tools answer at once, from code, with nothing changed.
"""

from __future__ import annotations

import re
import unicodedata

from rest_framework import serializers

from accounts.models import normalize_phone
from integrations import bank_client, kashy_client
from profiles.models import get_profile
from scoring.services import recompute, score_for

POOL = 'pool'


def fold(text) -> str:
    """Lower case, no accents: « Métier » and « metier » match."""
    text = unicodedata.normalize('NFKD', str(text or '')).encode('ascii', 'ignore').decode()
    return re.sub(r'\s+', ' ', text.lower()).strip()


def money(n) -> str:
    return f'{float(n):,.0f} TND'.replace(',', ' ')


# ---------- What the person can choose from ----------

def offer_choices(user) -> list[dict]:
    """Offers the person can apply to now (eligible with the institution's own weights), plus the solidarity pool."""
    from credit.models import Offer

    out = []
    for o in Offer.objects.filter(active=True).select_related('institution').order_by('institution__name'):
        if score_for(user, o.institution.weights)['score'] < o.min_score:
            continue
        out.append({'value': f'offer:{o.id}', 'label': f'{o.institution.name} · {o.product}',
                    'hint': f'{money(o.min_amount)} à {money(o.max_amount)}, {o.min_months} à {o.max_months} mois',
                    'min_amount': float(o.min_amount), 'max_amount': float(o.max_amount),
                    'min_months': o.min_months, 'max_months': o.max_months, 'keywords': names(o.institution)})
    out.append({'value': POOL, 'label': f'Fonds solidaire · {user.region or "ma région"}',
                'hint': 'Jusqu’à 10 000 TND, financé par les dons du mois', 'min_amount': 100, 'max_amount': 10000,
                'min_months': 3, 'max_months': 36, 'keywords': ['solidaire', 'fonds', 'pool', 'social']})
    return out


def names(institution) -> list[str]:
    """How a person names an institution: « Enda Tamweel », « Enda ». Two-letter initials are left out (« et »)."""
    full = fold(institution.name)
    return [full, full.split(' ')[0]] + ([fold(institution.initials)] if len(institution.initials) > 2 else [])


def out_of_reach(user, text) -> list[str]:
    """Institutions named in the message whose offers the person's score does not open yet, in words."""
    from credit.models import Offer

    f = fold(text)
    out = []
    for o in Offer.objects.filter(active=True).select_related('institution'):
        if not any(re.search(rf'\b{re.escape(k)}\b', f) for k in names(o.institution)):
            continue
        score = score_for(user, o.institution.weights)['score']
        if score < o.min_score:
            out.append(f'{o.institution.name} demande un score d’au moins {o.min_score} (le vôtre : {score})')
    return out


PAGES = [
    {'value': 'identity', 'label': 'Vérifier mon identité (CIN)', 'to': '/app/profile#identity'},
    {'value': 'documents', 'label': 'Ajouter mes documents', 'to': '/app/documents'},
    {'value': 'group', 'label': 'Mon groupe de garantie', 'to': '/app/group'},
    {'value': 'garant_label', 'label': 'Demander le label garant', 'to': '/garant'},
    {'value': 'requests', 'label': 'Mes demandes de crédit', 'to': '/app/requests'},
    {'value': 'solidarity', 'label': 'Faire un don au fonds solidaire', 'to': '/solidarity'},
    {'value': 'profile', 'label': 'Mon profil', 'to': '/app/profile'},
]


# ---------- Fields ----------

def _choice(field, options):
    return {**field, 'type': 'choice', 'options': [{k: o[k] for k in ('value', 'label', 'hint', 'keywords') if k in o} for o in options]}


def fields_for(tool: str, user, params: dict) -> list[dict]:
    """The fields of a tool, with their live options and bounds (an offer's limits depend on the offer)."""
    if tool == 'credit_request':
        offers = offer_choices(user)
        chosen = next((o for o in offers if o['value'] == params.get('source')), None)
        lo_a, hi_a = (chosen['min_amount'], chosen['max_amount']) if chosen else (100, 70000)
        lo_m, hi_m = (chosen['min_months'], chosen['max_months']) if chosen else (3, 60)
        return [
            _choice({'name': 'source', 'label': 'Auprès de qui ?', 'question': 'Auprès de qui voulez-vous faire la demande ?'}, offers),
            {'name': 'amount', 'label': 'Montant (TND)', 'type': 'number', 'min': lo_a, 'max': hi_a,
             'question': f'Quel montant voulez-vous demander ? (entre {money(lo_a)} et {money(hi_a)})'},
            {'name': 'duration_months', 'label': 'Durée (mois)', 'type': 'number', 'min': lo_m, 'max': hi_m,
             'question': f'Sur combien de mois voulez-vous rembourser ? (de {lo_m} à {hi_m} mois)'},
            {'name': 'purpose', 'label': 'À quoi servira le crédit ?', 'type': 'text', 'min_length': 10,
             'question': 'À quoi servira ce crédit ? Une phrase suffit.'},
        ]
    if tool == 'guarantee_request':
        return [
            {'name': 'garant_phone', 'label': 'Numéro du garant', 'type': 'phone', 'question': 'Quel est le numéro de téléphone de votre garant ?'},
            {'name': 'amount', 'label': 'Montant à garantir (TND)', 'type': 'number', 'min': 100, 'max': 60000,
             'question': 'Quel montant doit-il garantir ?'},
            {'name': 'duration_months', 'label': 'Durée (mois)', 'type': 'number', 'min': 3, 'max': 60, 'default': 24,
             'question': 'Pour combien de mois ?'},
        ]
    if tool == 'bank_verify':
        return [_choice({'name': 'bank_name', 'label': 'Votre banque', 'question': 'Quelle est votre banque ?'}, [{'value': b, 'label': b} for b in bank_client.BANKS])]
    if tool == 'project':
        return [{'name': 'project_description', 'label': 'Votre projet en une phrase', 'type': 'text', 'min_length': 10,
                 'question': 'Décrivez votre projet en une phrase : ce que vous faites, et ce que vous voulez développer.'}]
    if tool == 'open_page':
        return [_choice({'name': 'page', 'label': 'Quelle page ?', 'question': 'Quelle page voulez-vous ouvrir ?'}, PAGES)]
    return []


def match_option(field, text):
    """The option a typed answer names: its value, its label, or a word of it (« le fonds solidaire », « Enda »)."""
    f = fold(text)
    if not f:
        return None
    for o in field['options']:
        if f in (fold(o['value']), fold(o['label'])) or (len(f) >= 3 and f in fold(o['label'])):
            return o['value']
    for o in field['options']:
        label = fold(o['label'])
        # Offers carry their own keywords (the institution's names); other options use the words of their label.
        keys = o.get('keywords') or [w for w in re.findall(r'[a-z0-9]+', label) if len(w) >= 2 and w not in _STOP]
        if any(re.search(rf'\b{re.escape(k)}\b', f) for k in [label, *keys]):
            return o['value']
    return None


_STOP = {'bank', 'banque', 'la', 'le', 'les', 'de', 'des', 'du', 'mon', 'ma', 'mes', 'un', 'une', 'au', 'aux',
         'faire', 'demander', 'ajouter', 'verifier', 'credit', 'projet', 'financement'}


def next_field(tool: str, user, params: dict, errors: dict):
    """The question to ask now: a refused value first, then the first missing field."""
    fields = fields_for(tool, user, params)
    wanted = {f['name'] for f in missing(tool, user, params)}
    return next((f for f in fields if f['name'] in errors), None) or next((f for f in fields if f['name'] in wanted), None)


def _number(raw):
    if isinstance(raw, (int, float)):
        return float(raw)
    text = fold(raw).replace(' ', '').replace('tnd', '').replace('dt', '').replace('dinars', '')
    m = re.match(r'^(\d+(?:[.,]\d+)?)(k|mille)?$', text)
    if not m:
        return None
    n = float(m.group(1).replace(',', '.'))
    return n * 1000 if m.group(2) else n


def clean_value(field: dict, raw):
    """(value, error). value is None when the raw value cannot be used."""
    if raw in (None, ''):
        return None, None
    kind = field['type']
    if kind == 'choice':
        values = {o['value'] for o in field['options']}
        if raw in values:
            return raw, None
        value = match_option(field, raw)  # the model or the person may give a label or a name
        return (value, None) if value else (None, 'Choisissez une des propositions.')
    if kind == 'number':
        n = _number(raw)
        if n is None:
            return None, 'Indiquez un nombre.'
        if n < field.get('min', 0) or n > field.get('max', 10**9):
            return None, f"Entre {field['min']:,.0f} et {field['max']:,.0f}.".replace(',', ' ')
        return int(n) if n == int(n) else n, None
    if kind == 'phone':
        phone = normalize_phone(str(raw))
        return (phone, None) if len(phone) == 8 else (None, 'Un numéro tunisien à 8 chiffres.')
    text = str(raw).strip()[:1000]
    if len(text) < field.get('min_length', 1):
        return None, 'Une phrase un peu plus précise, s’il vous plaît.'
    return text, None


def merge(tool: str, user, params: dict, proposed: dict) -> tuple[dict, dict]:
    """Merge proposed values into params, field by field. Returns (params, errors)."""
    params = dict(params)
    errors = {}
    for _ in range(2):  # twice: choosing an offer changes the amount and duration bounds
        for field in fields_for(tool, user, params):
            name = field['name']
            if name in (proposed or {}):
                value, error = clean_value(field, proposed[name])
                if value is not None:
                    params[name] = value
                    errors.pop(name, None)
                elif error:
                    errors[name] = error
            elif name in params:  # re-check a kept value against bounds that may have moved
                value, error = clean_value(field, params[name])
                if value is None:
                    params.pop(name)
                    errors[name] = error
    return params, errors


def missing(tool: str, user, params: dict) -> list[dict]:
    return [f for f in fields_for(tool, user, params) if params.get(f['name']) in (None, '') and 'default' not in f]


def defaults(tool: str, user) -> dict:
    """Values the app already knows, so the person is not asked again."""
    if tool == 'credit_request':  # describing the project again is the point of the `project` tool: no default there
        text = get_profile(user).project_description.strip()
        if len(text) >= 10:
            return {'purpose': text}
    return {}


# ---------- Tools ----------

def _blocked(tool, user) -> str:
    """Why a tool cannot be used now, in words for the person (empty when it can)."""
    from credit.models import CreditRequest

    if tool == 'credit_request' and user.credit_requests.filter(status__in=CreditRequest.ACTIVE).exists():
        return 'Vous avez déjà une demande de crédit en cours. Je peux vous dire où elle en est.'
    if tool == 'bank_verify' and get_profile(user).bank_status in ('verified', 'pending'):
        return 'Votre compte bancaire est déjà vérifié ou en cours de vérification.'
    return ''


def shown(field: dict, value) -> str:
    """A value as the person reads it: the option's label, « 4 000 TND », « 18 mois »."""
    if value in (None, ''):
        return ''
    if field['type'] == 'choice':
        return next((o['label'] for o in field['options'] if o['value'] == value), str(value))
    if field['type'] == 'number':
        return money(value) if field['name'] == 'amount' else f'{value} mois'
    return str(value)


def summary(tool: str, user, params: dict) -> list[dict]:
    """The lines of the « Confirmer » card."""
    lines = []
    for field in fields_for(tool, user, params):
        value = params.get(field['name'], field.get('default'))
        if value not in (None, ''):
            lines.append({'label': field['label'], 'value': shown(field, value)})
    return lines


def run(tool: str, user, params: dict) -> dict:
    """Run a confirmed action with the app's own functions. Returns {'text', 'link'}."""
    if tool == 'credit_request':
        from credit.views import create_request

        source = params['source']
        d = {'consent': True, 'amount': params['amount'], 'duration_months': params['duration_months'],
             'purpose': params['purpose'], 'social': source == POOL}
        if source != POOL:
            d['offer'] = source.split(':', 1)[1]
        r = create_request(user, d)
        where = r.institution.name if r.institution else 'le fonds solidaire'
        return {'text': f'Votre demande de {money(r.amount)} sur {r.duration_months} mois est envoyée à {where}. '
                        'Vous pouvez la suivre étape par étape.',
                'link': {'to': '/app/requests', 'label': 'Suivre ma demande'}}
    if tool == 'guarantee_request':
        from guarantees.views import request_guarantee

        r = request_guarantee(user, {'garant_phone': params['garant_phone'], 'amount': params['amount'],
                                     'duration_months': params.get('duration_months', 24)})
        return {'text': f'Demande envoyée à {r.garant.display_name}. Vous serez notifié de sa réponse.',
                'link': {'to': '/app/garants', 'label': 'Mes garants'}}
    if tool == 'bank_verify':
        from profiles.views import start_bank_verification

        start_bank_verification(user, params['bank_name'])
        return {'text': f'Demande envoyée à {params["bank_name"]}. Le rapport arrive dans quelques instants et compte dans votre score.',
                'link': {'to': '/app/profile#bank', 'label': 'Voir mon compte bancaire'}}
    if tool == 'project':
        profile = get_profile(user)
        profile.project_description = params['project_description']
        profile.save(update_fields=['project_description', 'updated_at'])
        recompute(user)
        return {'text': 'Votre projet est enregistré. Il apparaîtra dans vos prochaines demandes.',
                'link': {'to': '/app/profile#project', 'label': 'Voir mon profil'}}
    raise serializers.ValidationError({'detail': 'Action inconnue.'})


def agent_steps(tool: str, user, params: dict) -> list[dict]:
    """The same action done in the real page by the robot (frontend/src/context/AgentContext.jsx).
    Each step names a `data-agent-target`. The last step is the page's own send button: the robot
    stops on it and the person clicks it (it is marked `data-agent-final`)."""
    p = {**{f['name']: f.get('default') for f in fields_for(tool, user, params) if 'default' in f}, **params}
    if tool == 'credit_request':
        social = p.get('source') == POOL
        steps = [{'action': 'navigate', 'path': '/app/requests', 'label': 'J’ouvre vos demandes de crédit'}]
        if social:
            steps.append({'action': 'click', 'target': 'request-solidarity', 'label': 'J’ouvre la demande au fonds solidaire'})
        else:
            offer = p.get('source', '').split(':', 1)[-1]
            steps += [{'action': 'click', 'target': f'offer-{offer}', 'label': 'Je choisis l’offre'},
                      {'action': 'click', 'target': 'offer-apply', 'label': 'J’ouvre le formulaire'}]
        return steps + [
            {'action': 'type', 'target': 'credit-amount', 'value': str(p.get('amount', '')), 'label': 'Je saisis le montant'},
            {'action': 'type', 'target': 'credit-duration', 'value': str(p.get('duration_months', '')), 'label': 'Je choisis la durée'},
            {'action': 'type', 'target': 'credit-purpose', 'value': p.get('purpose', ''), 'label': 'J’écris l’objet du crédit'},
            {'action': 'highlight', 'target': 'credit-consent', 'label': 'Lisez et cochez votre accord', 'ms': 2200},
            {'action': 'click', 'target': 'credit-submit', 'label': 'À vous : cochez l’accord puis envoyez'},
        ]
    if tool == 'guarantee_request':
        return [
            {'action': 'navigate', 'path': '/app/garants', 'label': 'J’ouvre vos garants'},
            {'action': 'type', 'target': 'garant-phone', 'value': p.get('garant_phone', ''), 'label': 'Je saisis le numéro du garant'},
            {'action': 'click', 'target': 'garant-search', 'label': 'Je le recherche'},
            {'action': 'type', 'target': 'garant-amount', 'value': str(p.get('amount', '')), 'label': 'Je saisis le montant'},
            {'action': 'type', 'target': 'garant-duration', 'value': str(p.get('duration_months', '')), 'label': 'Je choisis la durée'},
            {'action': 'click', 'target': 'garant-submit', 'label': 'À vous : envoyez la demande'},
        ]
    if tool == 'bank_verify':
        return [
            {'action': 'navigate', 'path': '/app/profile', 'label': 'J’ouvre votre profil'},
            {'action': 'scroll', 'target': 'profile-bank', 'label': 'Section banque'},
            {'action': 'type', 'target': 'bank-select', 'value': p.get('bank_name', ''), 'label': 'Je choisis votre banque'},
            {'action': 'click', 'target': 'bank-verify', 'label': 'À vous : autorisez la vérification'},
        ]
    if tool == 'project':
        return [
            {'action': 'navigate', 'path': '/app/profile', 'label': 'J’ouvre votre profil'},
            {'action': 'scroll', 'target': 'profile-project', 'label': 'Section projet'},
            {'action': 'type', 'target': 'project-input', 'value': p.get('project_description', ''), 'label': 'J’écris votre projet'},
            {'action': 'click', 'target': 'project-save', 'label': 'À vous : enregistrez'},
        ]
    return []


def done_elsewhere(tool: str, user, params: dict, since) -> bool:
    """True when the person finished this action in the page (with the robot or alone)."""
    if tool in ('credit_request', 'bank_verify'):
        return bool(_blocked(tool, user))
    if tool == 'project':
        return bool(params.get('project_description')) and get_profile(user).project_description == params['project_description']
    if tool == 'guarantee_request':
        return user.guarantees_requested.filter(garant__phone=params.get('garant_phone', ''), created_at__gte=since).exists()
    return False


def info(tool: str, user) -> dict:
    """Information tools: answered by code, nothing changes."""
    if tool == 'score_tips':
        s = score_for(user)
        todo = sorted((x for x in s['next_steps'] if not x['done']), key=lambda x: -x['points'])[:3]
        if not todo:
            return {'text': f'Votre score est de {s["score"]}/100 et toutes les étapes sont faites. Bravo !', 'link': None}
        tips = ' '.join(f'{i}. {x["title"]} (+{x["points"]} pts).' for i, x in enumerate(todo, 1))
        return {'text': f'Votre score est de {s["score"]}/100 ({s["level"]}). Ce qui le ferait le plus monter : {tips}',
                'link': {'to': '/app/profile', 'label': 'Ouvrir mon profil'}}
    if tool == 'offers':
        offers = [o for o in offer_choices(user) if o['value'] != POOL]
        if not offers:
            return {'text': 'Aucune offre des institutions n’est encore ouverte à votre score. Le fonds solidaire de votre région '
                            'peut financer votre projet en attendant, jusqu’à 10 000 TND.', 'link': {'to': '/app/requests?social=1', 'label': 'Demande solidaire'}}
        lines = ' '.join(f'• {o["label"]} : {o["hint"]}.' for o in offers)
        return {'text': f'Offres ouvertes à votre profil : {lines}', 'link': {'to': '/app/requests', 'label': 'Voir les offres'}}
    if tool == 'request_status':
        r = user.credit_requests.select_related('institution').order_by('-created_at').first()
        if not r:
            return {'text': 'Vous n’avez pas encore fait de demande de crédit. Voulez-vous en préparer une ?', 'link': None}
        where = r.institution.name if r.institution else 'le fonds solidaire'
        due = f' Décision attendue avant le {r.decision_due:%d/%m}.' if r.decision_due and r.status in ('SUBMITTED', 'INSTRUCTION', 'PRE_COMMITTEE') else ''
        return {'text': f'Votre demande de {money(r.amount)} auprès de {where} : {r.get_status_display().lower()}.{due}',
                'link': {'to': '/app/requests', 'label': 'Voir le détail'}}
    if tool == 'wallet_balance':
        if get_profile(user).kashy_status != 'linked':
            return {'text': 'Votre portefeuille Kashy n’est pas encore lié.', 'link': {'to': '/connect/kashy', 'label': 'Lier Kashy'}}
        w = kashy_client.wallet(user.phone)
        return {'text': f'Solde de votre portefeuille Kashy : {float(w["balance"]):,.3f} DT.'.replace(',', ' '),
                'link': {'to': '/app', 'label': 'Voir mes mouvements'}}
    return {'text': '', 'link': None}


TOOLS = {
    'credit_request': {'noun': 'demande de crédit', 'label': 'Faire une demande de crédit', 'confirm': True,
                       'consent': 'En confirmant, vous acceptez de partager votre dossier avec cette institution.'},
    'guarantee_request': {'noun': 'demande de garant', 'label': 'Demander un garant', 'confirm': True, 'consent': ''},
    'bank_verify': {'noun': 'vérification bancaire', 'label': 'Vérifier mon compte bancaire', 'confirm': True,
                    'consent': 'En confirmant, vous autorisez votre banque à nous transmettre un rapport (jamais vos codes).'},
    'project': {'noun': 'description de projet', 'label': 'Décrire mon projet', 'confirm': True, 'consent': ''},
    'open_page': {'label': 'Ouvrir une page', 'confirm': False},
    'score_tips': {'label': 'Améliorer mon score', 'confirm': False},
    'offers': {'label': 'Voir les offres', 'confirm': False},
    'request_status': {'label': 'Suivre ma demande', 'confirm': False},
    'wallet_balance': {'label': 'Mon solde Kashy', 'confirm': False},
}
ACTION_TOOLS = [t for t, spec in TOOLS.items() if spec['confirm']]
INFO_TOOLS = ['score_tips', 'offers', 'request_status', 'wallet_balance']


def blocked(tool, user) -> str:
    return _blocked(tool, user)


def error_text(exc) -> str:
    """A DRF validation error, in one sentence."""
    detail = getattr(exc, 'detail', exc)
    if isinstance(detail, dict):
        first = next(iter(detail.values()))
        return str(first[0] if isinstance(first, list) else first)
    if isinstance(detail, list):
        return str(detail[0])
    return str(detail)

