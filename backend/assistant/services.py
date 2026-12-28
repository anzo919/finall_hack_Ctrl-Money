"""
One turn of the assistant, and what the person sees of the conversation.

Pattern taken from Optiflows (claims/liability/chat.py + services.py): the model reads, code decides.
`apply_reading` turns the model's (or the keywords') reading into a prepared action, an answer from
code, or a link. Nothing in the person's file changes here: that happens only in `confirm`.
"""

from __future__ import annotations

from django.db import transaction
from rest_framework import serializers

from common.models import audit
from profiles.models import get_profile
from scoring.services import latest_score

from . import brain, tools
from .lang import detect_language, normalize
from .models import AgentAction, AgentMessage, AgentThread

OPEN = ('collecting', 'ready')
HISTORY = 8

SUGGESTIONS = [  # the server owns the text: the chips only send it as a message
    {'id': 'credit', 'label': 'Faire une demande de crédit', 'text': 'Je veux faire une demande de crédit'},
    {'id': 'score', 'label': 'Améliorer mon score', 'text': 'Comment améliorer mon score ?'},
    {'id': 'status', 'label': 'Où en est ma demande ?', 'text': 'Où en est ma demande ?'},
    {'id': 'garant', 'label': 'Demander un garant', 'text': 'Je veux demander un garant'},
    {'id': 'bank', 'label': 'Vérifier ma banque', 'text': 'Je veux vérifier mon compte bancaire'},
    {'id': 'wallet', 'label': 'Mon solde Kashy', 'text': 'Quel est mon solde Kashy ?'},
]

WELCOME = ('Bonjour ! Je suis l’assistant Tamweel+. Dites-moi ce que vous voulez faire, je prépare la démarche '
           'et je vous demande ce qui manque. Rien n’est envoyé sans votre confirmation.')


def current_thread(user) -> AgentThread:
    thread = AgentThread.objects.filter(owner=user, closed=False).first()
    return thread or AgentThread.objects.create(owner=user)


def open_action(thread):
    return thread.actions.filter(status__in=OPEN).first()


def conversation_lang(thread, chip: str = '') -> str:
    """The language of the conversation: the person's last message, unless they changed the panel's language since."""
    last = next((m for m in thread.messages.filter(role='user').exclude(status='failed').order_by('-created_at')[:20]
                 if m.payload.get('lang')), None)
    if last and (not chip or last.payload.get('chip', chip) == chip):
        return last.payload['lang']
    return chip or 'fr'


def message_lang(thread, text: str, chip: str) -> str:
    """The language to answer a message in: the one it is written in; when it gives no sign, the conversation's."""
    return detect_language(text, fallback=conversation_lang(thread, chip))


def say(thread, text, **payload) -> AgentMessage:
    """An assistant message. Its `lang` (the person's language) tells the panel how to show and read it."""
    payload.setdefault('lang', conversation_lang(thread))
    return AgentMessage.objects.create(thread=thread, role='assistant', text=text, payload=payload)


# ---------- What the person sees ----------

def message_public(m: AgentMessage) -> dict:
    return {'id': str(m.id), 'role': m.role, 'text': m.text, 'status': m.status, 'link': m.payload.get('link'),
            'field': m.payload.get('field', ''), 'choices': m.payload.get('choices', []), 'lang': m.payload.get('lang', 'fr'),
            'created_at': m.created_at.isoformat()}


def action_public(action: AgentAction, user) -> dict:
    spec = tools.TOOLS[action.tool]
    fields = tools.fields_for(action.tool, user, action.params)
    wanted = {f['name'] for f in tools.missing(action.tool, user, action.params)}
    out = []
    for f in fields:
        value = action.params.get(f['name'], f.get('default'))
        out.append({**{k: v for k, v in f.items() if k != 'options'},
                    'options': [{k: o[k] for k in ('value', 'label', 'hint') if k in o} for o in f.get('options', [])],
                    'value': value, 'shown': tools.shown(f, value), 'missing': f['name'] in wanted,
                    'error': action.errors.get(f['name'], '')})
    return {
        'id': action.id, 'tool': action.tool, 'label': spec['label'], 'status': action.status, 'asking': action.asking,
        'fields': out,
        'summary': tools.summary(action.tool, user, action.params),
        'steps': tools.agent_steps(action.tool, user, action.params) if action.status == 'ready' else [],
        'consent': ('En confirmant, vous acceptez de partager votre dossier avec le comité du fonds solidaire.'
                    if action.params.get('source') == tools.POOL else spec.get('consent', '')),
    }


def bundle(user) -> dict:
    thread = current_thread(user)
    action = open_action(thread)
    if action and tools.done_elsewhere(action.tool, user, action.params, action.created_at):
        action.status = 'done'  # finished in the page, with the robot or alone
        action.save(update_fields=['status', 'updated_at'])
        say(thread, 'C’est fait depuis la page. Merci ! Je reste là si vous avez besoin d’autre chose.')
        action = None
    messages = list(thread.messages.order_by('created_at'))
    return {
        'thread_id': thread.id,
        'welcome': WELCOME,
        'messages': [message_public(m) for m in messages],
        'action': action_public(action, user) if action else None,
        'pending': any(m.role == 'user' and m.status == 'pending' for m in messages),
        'suggestions': SUGGESTIONS,
    }


# ---------- A turn ----------

QUESTION_WORDS = ('comment', 'ou ', 'quand', 'combien', 'est-ce', 'quel', 'quelle', 'pourquoi', 'qu est', 'c est quoi')


def looks_like_question(text: str) -> bool:
    f = tools.fold(normalize(text)).replace('’', ' ').replace("'", ' ')
    return '?' in text or f.startswith(QUESTION_WORDS)


def _join(*parts) -> str:
    return ' '.join(p.strip() for p in parts if p and p.strip())


def _set_values(action: AgentAction, user, proposed: dict):
    params, errors = tools.merge(action.tool, user, action.params, proposed)
    action.params, action.errors = params, errors
    nxt = tools.next_field(action.tool, user, params, errors)
    action.asking = nxt['name'] if nxt else ''
    action.status = 'collecting' if tools.missing(action.tool, user, params) else 'ready'
    action.save()


def _keep_going(action: AgentAction, user, lead: str = '') -> dict:
    """The reply that moves the action on: the next question (with its choices), or the recap to confirm."""
    if action.status == 'ready':
        return {'text': _join(lead, 'J’ai tout ce qu’il faut. Vérifiez le récapitulatif ci-dessous, puis confirmez.')}
    field = tools.next_field(action.tool, user, action.params, action.errors)
    error = action.errors.get(field['name'])
    question = _join(f'Cette réponse ne convient pas : {error}' if error else '', field['question'])
    choices = [{k: o[k] for k in ('value', 'label', 'hint') if k in o} for o in field.get('options', [])]
    return {'text': _join(lead, question), 'field': field['name'], 'choices': choices}


def _own_values(action: AgentAction, user, tool: str, proposed: dict, text: str) -> dict:
    """The values that belong to the action in progress. A plain answer fills the question just asked,
    even when it talks about a project (« c'est pour mon projet de pâtisserie »)."""
    names = {f['name']: f for f in tools.fields_for(action.tool, user, action.params)}
    own = {k: v for k, v in (proposed or {}).items() if k in names}
    asked = names.get(action.asking)
    answers = tool in (action.tool, 'none', 'project')
    if not own and answers and asked and asked['type'] == 'text' and not looks_like_question(text):
        own = {asked['name']: text.strip()}
    return own


def apply_reading(thread, user, reading: dict, text: str = '') -> dict:
    """Prepares, completes or cancels the action, and says what comes next. Facts come from code."""
    pending = open_action(thread)
    tool = reading['tool'] if reading['tool'] in tools.TOOLS else 'none'
    answer = reading.get('answer', '')
    params = reading.get('params') or {}

    if reading.get('cancel') and pending:
        pending.status = 'cancelled'
        pending.save(update_fields=['status', 'updated_at'])
        return {'text': answer or 'C’est annulé, rien n’a été envoyé. Je reste là si vous voulez faire autre chose.'}

    if pending:
        label = tools.TOOLS[pending.tool]['noun']
        if tool in tools.INFO_TOOLS and not (tool == 'request_status' and pending.tool == 'credit_request'):
            info = tools.info(tool, user)
            return {**_keep_going(pending, user, lead=_join(info['text'], 'Reprenons :')), 'link': info['link']}
        if tool == 'request_status':  # « et ma demande ? » while it is being prepared here
            done = ', '.join(l['value'] for l in tools.summary(pending.tool, user, pending.params))
            lead = 'Votre demande de crédit est en cours de préparation avec moi, elle n’est pas encore envoyée.'
            return _keep_going(pending, user, lead=_join(lead, f'J’ai noté : {done}.' if done else ''))
        if tool == 'open_page':
            page, _ = tools.clean_value(tools.fields_for('open_page', user, {})[0], params.get('page'))
            target = next((p for p in tools.PAGES if p['value'] == page), None)
            if target:
                return {**_keep_going(pending, user, lead=f'Voici la page « {target["label"]} ». Pour votre {label}, reprenons :'),
                        'link': {'to': target['to'], 'label': target['label']}}
        before = dict(pending.params)
        _set_values(pending, user, _own_values(pending, user, tool, params, text))
        if pending.params != before or pending.errors:
            return _keep_going(pending, user, lead=answer if tool == pending.tool else '')
        if tool in tools.ACTION_TOOLS and tool != pending.tool:
            lead = f'Terminons d’abord votre {label}. Pour faire autre chose, dites « annuler ».'
        elif tool == pending.tool:
            lead = f'Votre {label} est toujours en préparation.'
        else:
            lead = answer or 'Je n’ai pas bien compris.'
        return _keep_going(pending, user, lead=lead)

    if tool in tools.ACTION_TOOLS:
        why = tools.blocked(tool, user)
        if why:
            link = {'to': '/app/requests', 'label': 'Voir ma demande'} if tool == 'credit_request' else \
                {'to': '/app/profile#bank', 'label': 'Mon compte bancaire'}
            return {'text': why, 'link': link}
        action = AgentAction(thread=thread, tool=tool, params=tools.defaults(tool, user))
        _set_values(action, user, params)
        far = tools.out_of_reach(user, normalize(text)) if tool == 'credit_request' and 'source' not in action.params else []
        if far:  # the person named a lender their score does not open yet: say so, from code
            lead = f'{" ; ".join(far)}. Voici les offres ouvertes à votre profil.'
            return {**_keep_going(action, user, lead=lead), 'link': {'to': '/app/profile', 'label': 'Améliorer mon score'}}
        return _keep_going(action, user, lead=answer or f'Très bien, je remplis votre {tools.TOOLS[tool]["noun"]} avec vous.')

    if tool == 'open_page':
        page, _ = tools.clean_value(tools.fields_for('open_page', user, {})[0], params.get('page'))
        target = next((p for p in tools.PAGES if p['value'] == page), None)
        if target:
            return {'text': answer or f'Cette démarche se fait depuis sa page : « {target["label"]} ».',
                    'link': {'to': target['to'], 'label': target['label']}}
        return {'text': answer or 'Quelle page voulez-vous ouvrir ?', 'link': {'to': '/app/profile', 'label': 'Mon profil'}}

    if tool in tools.INFO_TOOLS:
        info = tools.info(tool, user)  # facts come from code, never from the model
        return {'text': info['text'], 'link': info['link']}

    return {'text': answer or brain.read_offline(user, None, '')['answer']}


def _say_reply(thread, reply: dict, **extra):
    return say(thread, reply['text'], link=reply.get('link'), field=reply.get('field', ''),
               choices=reply.get('choices', []), **extra)


def run_turn(message: AgentMessage):
    """The job's body: read the person's message and answer it."""
    thread = message.thread
    user = thread.owner
    history = list(thread.messages.filter(status='completed').exclude(id=message.id).order_by('-created_at')[:HISTORY])[::-1]
    lang = (message.payload or {}).get('lang', 'fr')
    reading = brain.read(user, get_profile(user), latest_score(user), open_action(thread), history, message.text, lang)
    with transaction.atomic():
        _say_reply(thread, apply_reading(thread, user, reading, message.text), engine=reading['engine'], lang=lang)
        message.status = 'completed'
        message.save(update_fields=['status'])


# ---------- The person's own moves on the cards ----------

def _owned_open(user, action_id) -> AgentAction:
    action = AgentAction.objects.filter(id=action_id, thread__owner=user, thread__closed=False, status__in=OPEN).first()
    if not action:
        raise serializers.ValidationError({'detail': 'Cette démarche n’est plus en cours.'})
    return action


def fill(user, action_id, values: dict, chip: str = ''):
    """A button or the card's form: the answer shows in the conversation, then the next question. No AI.
    A tapped answer (a lender's name, a number) says nothing of the language: the conversation's is kept."""
    action = _owned_open(user, action_id)
    lang = conversation_lang(action.thread, chip)
    values = values if isinstance(values, dict) else {}
    fields = {f['name']: f for f in tools.fields_for(action.tool, user, action.params)}
    said = [tools.shown(fields[k], v) if fields[k]['type'] == 'choice' else str(v)
            for k, v in values.items() if k in fields and v not in (None, '')]
    if not said:
        raise serializers.ValidationError({'detail': 'Indiquez une réponse.'})
    with transaction.atomic():
        AgentMessage.objects.create(thread=action.thread, role='user', text=' · '.join(said)[:1000],
                                    payload={'lang': lang, 'chip': chip or lang})
        _set_values(action, user, values)
        _say_reply(action.thread, _keep_going(action, user))
    return action


def cancel(user, action_id):
    action = _owned_open(user, action_id)
    action.status = 'cancelled'
    action.save(update_fields=['status', 'updated_at'])
    say(action.thread, 'C’est annulé. Rien n’a été envoyé.')


def confirm(user, action_id):
    """Runs the action with the app's own functions. A refusal leaves the card open with the reason."""
    action = _owned_open(user, action_id)
    if action.status != 'ready' or tools.missing(action.tool, user, action.params):
        raise serializers.ValidationError({'detail': 'Il manque encore des informations.'})
    why = tools.blocked(action.tool, user)
    if why:
        raise serializers.ValidationError({'detail': why})
    try:
        with transaction.atomic():
            result = tools.run(action.tool, user, action.params)
            action.status, action.result = 'done', result
            action.save(update_fields=['status', 'result', 'updated_at'])
            audit(user, 'assistant.action', action, tool=action.tool)
            say(action.thread, result['text'], link=result['link'])
    except serializers.ValidationError as exc:
        raise serializers.ValidationError({'detail': tools.error_text(exc)}) from exc


def reset(user):
    thread = AgentThread.objects.filter(owner=user, closed=False).first()
    if thread:
        thread.actions.filter(status__in=OPEN).update(status='cancelled')
        thread.closed = True
        thread.save(update_fields=['closed'])
