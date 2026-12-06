"""
Credit request lifecycle, modelled on the IMF financing process.

Every stage change goes through a function here: it checks the current stage, records a CreditEvent and
the audit trail. Views only parse input and call these. See models.CreditRequest for the stage diagram.
"""

from datetime import date, timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from common.models import audit, notify
from integrations import kashy_client
from profiles.models import get_profile
from scoring.services import score_for

from .models import ContractSignature, CreditEvent, CreditRequest, Installment

DECISION_DAYS_NEW = 5  # "délai max de 5 jours pour nouveau dossier
DECISION_DAYS_RENEWAL = 3  # et 3 jours pour renouvellement"
PAYMENT_HOURS = 24  # signature and payment validation: 24 h when the file is complete


def _add_months(d: date, n: int) -> date:
    y, m = divmod(d.month - 1 + n, 12)
    return date(d.year + y, m + 1, min(d.day, 28))


def _fmt(d):
    return timezone.localtime(d).strftime('%d/%m/%Y') if d else None


def _require(req, *stages):
    if req.status not in stages:
        raise serializers.ValidationError({'detail': f'Action impossible à l’étape « {req.get_status_display()} ».'})


def event(req, stage, label, actor=None, public=True):
    CreditEvent.objects.create(request=req, stage=stage, label=label, actor=actor, public=public)
    # The client hears about public steps they did not take themselves.
    if public and (actor is None or actor.pk != req.borrower_id):
        notify(req.borrower, f'credit.{stage.lower()}', label, 'Demande de crédit' + (f' · {req.institution.name}' if req.institution_id else ''), '/app/requests')


# ---------------------------------------------------------------- applicant file

def _confirmed_graph(user, profile):
    """Only what the borrower confirmed (plus platform checks) reaches the lender."""
    from documents.graph import live_graph

    g = live_graph(user, profile, confirmed_only=True)
    return g if any(p['nodes'] for p in g['pillars']) else None


def build_file(user, institution=None) -> dict:
    """
    The applicant file a lender receives (concept doc: "What microfinance institutions get").
    Frozen into CreditRequest.file_snapshot at submission, with the lender's own weights.
    """
    from guarantees.models import GroupMembership, GuaranteeRequest
    from guarantees.views import group_public

    profile = get_profile(user)
    score = score_for(user, institution.weights if institution else None)
    guarantees = GuaranteeRequest.objects.filter(borrower=user, status='accepted').select_related('garant')
    membership = GroupMembership.objects.filter(user=user, status='active').select_related('group').first()
    return {
        'borrower': {
            'name': user.display_name, 'phone': user.phone, 'cin': user.cin, 'region': user.region, 'activity': user.activity,
            'identity_verified': profile.identity_status == 'verified',
        },
        'project': profile.project_description,
        'score': score,
        'kashy': profile.kashy_summary if profile.kashy_status == 'linked' else None,
        'bank': profile.bank_report if profile.bank_status == 'verified' else None,
        'facts': [f.public() for f in user.facts.filter(status='confirmed')],
        'activity_map': _confirmed_graph(user, profile),
        'documents': [
            {'name': d.original_name, 'kind': d.get_kind_display(), 'amount': d.extracted.get('amount'), 'date': d.extracted.get('date'),
             'counterparty': d.extracted.get('counterparty')}
            for d in user.documents.exclude(kind='pending')
        ],
        'guarantees': [
            {'garant': g.garant.display_name, 'function': getattr(getattr(g.garant, 'garant_profile', None), 'function', ''),
             'amount': float(g.amount), 'accepted_at': g.decided_at.isoformat() if g.decided_at else None}
            for g in guarantees
        ],
        'group': group_public(membership.group) if membership else None,
        'generated_at': timezone.now().isoformat(),
    }


# ---------------------------------------------------------------- stages

def submit(user, *, offer, amount, months, purpose, social, urgency, local_impact) -> CreditRequest:
    """Eligibility (score, amount, duration) is checked by the caller before this runs."""
    institution = offer.institution if offer else None
    renewal = bool(institution) and user.credit_requests.filter(institution=institution, status__in=('DISBURSED', 'CLOSED')).exists()
    now = timezone.now()
    req = CreditRequest.objects.create(
        borrower=user, offer=offer, institution=institution, amount=amount, duration_months=months, purpose=purpose,
        social=social, funding_source='pool' if social else 'lender', urgency=urgency, local_impact=local_impact,
        is_renewal=renewal, consent_at=now, file_snapshot=build_file(user, institution),
        decision_due=None if social else now + timedelta(days=DECISION_DAYS_RENEWAL if renewal else DECISION_DAYS_NEW),
    )
    event(req, 'SUBMITTED', 'Demande envoyée', user)
    if not social:
        event(req, 'SUBMITTED', 'Éligibilité vérifiée', public=True)
    audit(user, 'credit.submitted', req, institution=institution.name if institution else 'pool')
    return req


def start_instruction(req, agent):
    """The first agent who opens a new file takes it."""
    if req.status != 'SUBMITTED' or req.social:
        return
    req.status = 'INSTRUCTION'
    req.instructed_by = agent
    req.instruction_started_at = timezone.now()
    req.save(update_fields=['status', 'instructed_by', 'instruction_started_at'])
    event(req, 'INSTRUCTION', 'Dossier pris en charge', agent)


INSTRUCTION_FIELDS = ('visit_date', 'visit_done', 'visit_notes', 'morality_notes', 'analysis_notes')


def save_instruction(req, agent, data: dict):
    _require(req, 'INSTRUCTION')
    changed = []
    planned_before = req.visit_date
    done_before = req.visit_done
    for f in INSTRUCTION_FIELDS:
        if f in data:
            setattr(req, f, data[f])
            changed.append(f)
    req.save(update_fields=changed or None)
    if req.visit_date and req.visit_date != planned_before and not req.visit_done:
        event(req, 'INSTRUCTION', f'Visite prévue le {req.visit_date:%d/%m/%Y}', agent)
    if req.visit_done and not done_before:
        event(req, 'INSTRUCTION', 'Visite effectuée', agent)


def send_to_committee(req, agent, *, amount: Decimal, months: int, conditions: str, note: str):
    _require(req, 'INSTRUCTION')
    missing = []
    if not req.visit_done:
        missing.append('la visite')
    if not req.morality_notes.strip():
        missing.append('l’enquête de moralité')
    if not req.analysis_notes.strip():
        missing.append('l’analyse')
    if missing:
        raise serializers.ValidationError({'detail': 'Complétez d’abord ' + ', '.join(missing) + '.'})
    _check_terms(req, amount, months)
    if not note.strip():
        raise serializers.ValidationError({'note': 'Rédigez l’avis pour le comité.'})
    now = timezone.now()
    req.opinion = {
        'amount': float(amount), 'duration_months': months, 'conditions': conditions.strip(), 'note': note.strip(),
        'by': agent.display_name, 'at': now.isoformat(),
    }
    req.opinion_at = now
    req.status = 'PRE_COMMITTEE'
    req.save(update_fields=['opinion', 'opinion_at', 'status'])
    event(req, 'PRE_COMMITTEE', 'Dossier présenté au comité', agent)
    audit(agent, 'credit.pre_committee', req, amount=float(amount), months=months)


def committee_decide(req, agent, *, decision, amount=None, months=None, conditions='', minutes='', client_message='', requested_items=()):
    _require(req, 'PRE_COMMITTEE')
    if decision not in ('accord', 'refus', 'ajournement'):
        raise serializers.ValidationError({'decision': 'Choisissez accord, refus ou ajournement.'})
    if not minutes.strip():
        raise serializers.ValidationError({'minutes': 'Le PV du comité est obligatoire.'})
    now = timezone.now()
    req.decision = decision
    req.committee_minutes = minutes.strip()
    req.client_message = client_message.strip()
    req.decided_by = agent
    req.decided_at = now
    if decision == 'accord':
        amount = Decimal(str(amount if amount is not None else req.opinion.get('amount', req.amount)))
        months = int(months or req.opinion.get('duration_months') or req.duration_months)
        _check_terms(req, amount, months)
        req.approved_amount, req.approved_months = amount, months
        req.conditions = (conditions or req.opinion.get('conditions', '')).strip()
        req.status = 'OFFER'
        event(req, 'OFFER', 'Accord du comité', agent)
    elif decision == 'refus':
        if not req.client_message:
            raise serializers.ValidationError({'client_message': 'Expliquez le refus au client.'})
        req.status = 'REJECTED'
        event(req, 'REJECTED', 'Demande refusée', agent)
    else:
        items = [str(i).strip() for i in requested_items if str(i).strip()]
        if not items:
            raise serializers.ValidationError({'requested_items': 'Listez ce que le client doit compléter.'})
        req.requested_items = items
        req.client_reply = ''
        req.client_replied_at = None
        req.status = 'POSTPONED'
        event(req, 'POSTPONED', 'Décision ajournée : complément demandé', agent)
    req.save()
    audit(agent, f'credit.committee.{decision}', req)


def client_reply(req, user, text: str):
    _require(req, 'POSTPONED')
    if len(text.strip()) < 5:
        raise serializers.ValidationError({'reply': 'Expliquez ce que vous avez ajouté ou corrigé.'})
    now = timezone.now()
    req.client_reply = text.strip()[:2000]
    req.client_replied_at = now
    req.status = 'INSTRUCTION'
    req.decision = ''
    req.decision_due = now + timedelta(days=DECISION_DAYS_RENEWAL)
    # The file is refreshed: new documents, garants or score since submission are now part of it.
    req.file_snapshot = build_file(req.borrower, req.institution)
    req.save(update_fields=['client_reply', 'client_replied_at', 'status', 'decision', 'decision_due', 'file_snapshot'])
    event(req, 'INSTRUCTION', 'Complément envoyé par le client', user)
    audit(user, 'credit.client_reply', req)


def accept_offer(req, user):
    from guarantees.models import GuaranteeRequest

    _require(req, 'OFFER')
    signers = [{'user_id': user.id, 'name': user.display_name, 'role': 'client'}]
    for g in GuaranteeRequest.objects.filter(borrower=user, status='accepted').select_related('garant'):
        if all(s['user_id'] != g.garant_id for s in signers):
            signers.append({'user_id': g.garant_id, 'name': g.garant.display_name, 'role': 'garant'})
    req.signers = signers
    req.offer_accepted_at = timezone.now()
    req.status = 'CONTRACT'
    req.save(update_fields=['signers', 'offer_accepted_at', 'status'])
    event(req, 'CONTRACT', 'Offre acceptée', user)
    audit(user, 'credit.offer_accepted', req)


def decline_offer(req, user):
    _require(req, 'OFFER')
    req.status = 'WITHDRAWN'
    req.save(update_fields=['status'])
    event(req, 'WITHDRAWN', 'Offre déclinée par le client', user)
    audit(user, 'credit.offer_declined', req)


WITHDRAWABLE = ('SUBMITTED', 'INSTRUCTION', 'PRE_COMMITTEE', 'POSTPONED', 'OFFER')


def withdraw(req, user, reason: str = ''):
    """The client takes their request back, at any stage before the contract is signed."""
    _require(req, *WITHDRAWABLE)
    req.status = 'WITHDRAWN'
    req.save(update_fields=['status'])
    event(req, 'WITHDRAWN', 'Demande retirée par le client' + (f' : {reason[:200]}' if reason else ''), user)
    audit(user, 'credit.withdrawn', req, reason=reason[:200])


def sign_contract(req, user):
    _require(req, 'CONTRACT')
    role = next((s['role'] for s in req.signers if s['user_id'] == user.id), None)
    if not role:
        raise serializers.ValidationError({'detail': 'Vous n’êtes pas signataire de ce contrat.'})
    _, created = ContractSignature.objects.get_or_create(request=req, signer=user, defaults={'role': role})
    if created:
        event(req, 'CONTRACT', f'Contrat signé par {user.display_name}' if role == 'garant' else 'Contrat signé', user)
        audit(user, 'credit.contract_signed', req, role=role)
    if req.signatures.count() >= len(req.signers):
        req.contract_signed_at = timezone.now()
        req.status = 'PAYMENT'
        req.save(update_fields=['contract_signed_at', 'status'])
        event(req, 'PAYMENT', 'Contrat complet, paiement en validation')


def validate_payment(req, agent):
    """Second level of validation (BOF2): never the agent who recorded the committee decision."""
    _require(req, 'PAYMENT')
    if req.decided_by_id == agent.id:
        raise serializers.ValidationError({'detail': 'Un autre agent doit valider le paiement (double validation).'})
    req.validated_by = agent
    req.validated_at = timezone.now()
    req.save(update_fields=['validated_by', 'validated_at'])
    event(req, 'PAYMENT', 'Paiement validé', agent, public=False)
    audit(agent, 'credit.payment_validated', req)
    return disburse(req, agent)


@transaction.atomic
def disburse(req, actor=None):
    """Send the money to the borrower's Kashy wallet and create the repayment schedule."""
    amount, months = req.final_amount, req.final_months
    tx = kashy_client.credit(req.borrower.phone, amount, reference=f'CREDIT-{req.id}')
    req.status = 'DISBURSED'
    req.disbursed_at = timezone.now()
    req.kashy_tx = tx['tx_id']
    req.save(update_fields=['status', 'disbursed_at', 'kashy_tx'])
    start = timezone.localdate()
    per = req.monthly_installment
    for n in range(1, months + 1):
        Installment.objects.create(request=req, number=n, due_date=_add_months(start, n),
                                   amount=per if n < months else amount - per * (months - 1))
    event(req, 'DISBURSED', f'{amount:.0f} TND versés sur Kashy', actor)
    audit(actor, 'credit.disbursed', req, amount=float(amount), months=months, kashy_tx=tx['tx_id'],
          source=req.funding_source)
    return tx


def close_if_repaid(req):
    if req.status == 'DISBURSED' and not req.installments.filter(paid_at__isnull=True).exists():
        req.status = 'CLOSED'
        req.closed_at = timezone.now()
        req.save(update_fields=['status', 'closed_at'])
        event(req, 'CLOSED', 'Crédit entièrement remboursé')


def _check_terms(req, amount, months):
    o = req.offer
    if amount <= 0 or (o and not (o.min_amount <= amount <= o.max_amount)):
        raise serializers.ValidationError({'amount': f'Entre {o.min_amount:.0f} et {o.max_amount:.0f} TND pour cette offre.' if o else 'Montant invalide.'})
    if months <= 0 or (o and not (o.min_months <= months <= o.max_months)):
        raise serializers.ValidationError({'duration_months': f'Entre {o.min_months} et {o.max_months} mois.' if o else 'Durée invalide.'})


# ---------------------------------------------------------------- what each side sees

def client_timeline(req) -> list[dict]:
    """The client's tracker: seven plain steps. Internal work (visit notes, opinion, minutes) never appears."""
    if req.social:
        funded = req.status in ('DISBURSED', 'CLOSED')
        return [
            {'title': 'Demande envoyée', 'subtitle': f'Le {_fmt(req.created_at)}', 'status': 'done'},
            {'title': 'Classement par le fonds solidaire', 'status': 'done' if funded else 'current',
             'subtitle': f'Financée le {_fmt(req.decided_at)}' if funded else 'Attribution à la fin du mois'},
            {'title': 'Versement sur Kashy', 'status': 'done' if funded else 'pending',
             'subtitle': f'Le {_fmt(req.disbursed_at)}' if funded else 'Sur votre portefeuille Kashy'},
        ]

    who = req.institution.name if req.institution else 'l’institution'
    s = req.status
    order = {'SUBMITTED': 2, 'INSTRUCTION': 2, 'PRE_COMMITTEE': 3, 'POSTPONED': 3, 'OFFER': 4, 'CONTRACT': 5, 'PAYMENT': 6,
             'DISBURSED': 7, 'CLOSED': 7, 'REJECTED': 3, 'WITHDRAWN': 4}[s]
    due = f'Réponse attendue avant le {_fmt(req.decision_due)}' if req.decision_due else None

    if s == 'SUBMITTED':
        study = f'En attente de prise en charge par {who}'
    elif s == 'INSTRUCTION':
        if req.visit_done:
            study = 'Visite effectuée, analyse en cours'
        elif req.visit_date:
            study = f'Visite prévue le {req.visit_date:%d/%m/%Y}'
        else:
            study = f'Votre dossier est étudié par {who}'
    else:
        study = 'Visite et analyse terminées'

    signed = req.signatures.count()
    steps = [
        ('Demande envoyée', f'Le {_fmt(req.created_at)}'),
        ('Éligibilité vérifiée', 'Votre profil remplit les conditions de l’offre'),
        ('Étude de votre dossier', study),
        ('Décision du comité', {
            'PRE_COMMITTEE': due or 'Votre dossier est présenté au comité',
            'POSTPONED': 'Le comité demande un complément',
            'REJECTED': f'Demande refusée le {_fmt(req.decided_at)}',
        }.get(s, f'Accord le {_fmt(req.decided_at)}' if req.decision == 'accord' else due)),
        ('Offre de financement', 'Votre réponse est attendue' if s == 'OFFER' else
         'Offre déclinée' if s == 'WITHDRAWN' else f'{req.final_amount:.0f} TND sur {req.final_months} mois' if req.decision == 'accord' else None),
        ('Signature du contrat', f'{signed}/{len(req.signers)} signature(s)' if s == 'CONTRACT' else
         f'Signé le {_fmt(req.contract_signed_at)}' if req.contract_signed_at else 'Par vous et vos garants'),
        ('Versement sur Kashy', 'Validation du paiement en cours' if s == 'PAYMENT' else
         f'{req.final_amount:.0f} TND versés le {_fmt(req.disbursed_at)}' if req.disbursed_at else 'Sur votre portefeuille Kashy'),
    ]
    stop = {'REJECTED': 4, 'WITHDRAWN': 5}.get(s, len(steps))
    out = []
    for i, (title, subtitle) in enumerate(steps[:stop]):
        if i < order:
            status = 'done'
        elif i == order:
            status = 'current'
        else:
            status = 'pending'
        if (s == 'REJECTED' and i == 3) or (s == 'WITHDRAWN' and i == 4):
            status = 'failed'
        elif s == 'POSTPONED' and i == 3:
            status = 'attention'
        out.append({'title': title, 'subtitle': subtitle, 'status': status})
    return out


LENDER_STAGES = [
    ('SUBMITTED', 'Réception'), ('INSTRUCTION', 'Instruction'), ('PRE_COMMITTEE', 'Comité'), ('OFFER', 'Offre'),
    ('CONTRACT', 'Contrat'), ('PAYMENT', 'Paiement'), ('DISBURSED', 'Décaissé'),
]


def lender_stage_index(req) -> int:
    return {'POSTPONED': 1, 'REJECTED': 2, 'WITHDRAWN': 3, 'CLOSED': 6}.get(req.status, next(
        (i for i, (k, _) in enumerate(LENDER_STAGES) if k == req.status), 0))


def sla(req) -> dict | None:
    """Deadline the institution is held to at the current stage."""
    now = timezone.now()
    if req.status in ('SUBMITTED', 'INSTRUCTION', 'PRE_COMMITTEE') and req.decision_due:
        due, what = req.decision_due, 'Décision'
    elif req.status == 'PAYMENT' and req.contract_signed_at:
        due, what = req.contract_signed_at + timedelta(hours=PAYMENT_HOURS), 'Paiement'
    else:
        return None
    hours = (due - now).total_seconds() / 3600
    if hours < 0:
        label = f'{what} en retard'
    elif hours < 24:
        label = f'{what} sous {max(1, round(hours))} h'
    else:
        label = f'{what} sous {round(hours / 24)} j'
    return {'due': due.isoformat(), 'label': label, 'late': hours < 0, 'urgent': 0 <= hours < 24}
