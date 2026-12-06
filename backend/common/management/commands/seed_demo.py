"""
python manage.py seed_demo [--reset]

Creates the accounts and data for the hackathon demo story. Every password is `demo1234`.
Safe to run twice: rows are matched by phone / name.
"""

from datetime import timedelta
from decimal import Decimal

from django.core.files.base import ContentFile
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from credit.models import CreditRequest, Institution, Offer
from credit.services import build_file, event as credit_event
from guarantees.models import GarantDocument, GarantProfile, GroupMembership, GuaranteeGroup
from integrations import kashy_client
from profiles.models import get_profile
from scoring.services import recompute
from solidarity.models import Donation
from solidarity.views import pool_for

PASSWORD = 'demo1234'

PEOPLE = [
    # phone, first, last, role, region, activity
    ('22111222', 'Sarah', 'Ben Salah', 'borrower', 'Kairouan', 'Artisane tisserande'),
    ('98765432', 'Ahmed', 'Ben Ali', 'borrower', 'Tunis', 'Salarié'),  # a person with the garant label
    ('22333444', 'Amel', 'Trabelsi', 'borrower', 'Kairouan', 'Tisserande'),
    ('22333555', 'Nour', 'Gharbi', 'borrower', 'Kairouan', 'Tisserande'),
    ('22333666', 'Hela', 'Mansouri', 'borrower', 'Kairouan', 'Couturière'),
    ('22444111', 'Mohamed', 'Karoui', 'borrower', 'Kairouan', 'Potier'),
    ('22444222', 'Fatma', 'Bouzid', 'borrower', 'Kairouan', 'Apicultrice'),
    ('22444333', 'Youssef', 'Hamdi', 'borrower', 'Kairouan', 'Réparateur de vélos'),
    ('71000001', 'Association', 'Solidarité Kairouan', 'org', 'Kairouan', ''),
    ('70000001', 'Leila', 'Agent Enda', 'lender_agent', 'Kairouan', ''),
    ('70000002', 'Karim', 'Agent Taysir', 'lender_agent', 'Kairouan', ''),
    ('70000003', 'Sami', 'Back-office Enda', 'lender_agent', 'Kairouan', ''),  # validates payments (second level)
]

INSTITUTIONS = [
    ('Enda Tamweel', 'ET', 'imf', 'Microfinance pour micro-entrepreneurs, forte présence rurale.', {},
     [('Microcrédit professionnel', 500, 50000, 6, 48, 45)]),
    ('Taysir Microfinance', 'TM', 'imf', 'Financement de projets, clients majoritairement ruraux.', {'social': 25, 'kashy': 20},
     [('Financement projet', 500, 30000, 6, 36, 40)]),
    ('Advans Tunisie', 'AT', 'imf', 'Crédits de développement pour petites entreprises.', {'bank': 25, 'documents': 15},
     [('Crédit développement', 3000, 70000, 12, 60, 65)]),
]


class Command(BaseCommand):
    help = 'Seed the Tamweel+ demo data (password: demo1234).'

    def add_arguments(self, parser):
        parser.add_argument('--reset', action='store_true', help='Flush the database first.')

    @transaction.atomic
    def handle(self, *args, reset=False, **opts):
        if reset:
            call_command('flush', interactive=False)

        institutions = {}
        for name, initials, kind, desc, weights, offers in INSTITUTIONS:
            inst, _ = Institution.objects.update_or_create(
                name=name, defaults={'initials': initials, 'kind': kind, 'description': desc, 'weights': weights})
            institutions[initials] = inst
            for product, mn, mx, mnm, mxm, score in offers:
                Offer.objects.update_or_create(institution=inst, product=product, defaults={
                    'min_amount': mn, 'max_amount': mx, 'min_months': mnm, 'max_months': mxm, 'min_score': score})

        users = {}
        for phone, first, last, role, region, activity in PEOPLE:
            u, created = User.objects.get_or_create(phone=phone, defaults={
                'username': phone, 'first_name': first, 'last_name': last, 'role': role, 'region': region,
                'activity': activity, 'cin': phone[-8:], 'email': f'{first.lower()}@demo.tn'})
            if created:
                u.set_password(PASSWORD)
                u.save()
            users[first] = u
        users['Leila'].institution = institutions['ET']
        users['Leila'].save(update_fields=['institution'])
        users['Sami'].institution = institutions['ET']
        users['Sami'].save(update_fields=['institution'])
        users['Karim'].institution = institutions['TM']
        users['Karim'].save(update_fields=['institution'])

        if not User.objects.filter(username='admin').exists():
            User.objects.create_superuser('admin', 'admin@demo.tn', PASSWORD, phone='70000000', role='org', region='Kairouan')

        # Ahmed — a person whose garant label was granted after review, with verified proofs
        ahmed = users['Ahmed']
        g, _ = GarantProfile.objects.update_or_create(user=ahmed, defaults={
            'function': 'Salarié Titulaire', 'company': 'Société Tunisienne des Télécommunications',
            'address': 'Tunis, Tunisie', 'monthly_income': Decimal('3500'), 'commitments': 'Aucun',
            'status': 'active', 'validation_route': 'documents',
            'submitted_at': timezone.now() - timedelta(days=7), 'validated_at': timezone.now() - timedelta(days=3)})
        if not g.documents.exists():
            for title in ('3 Fiches de Paie', 'Extraits Bancaires (6 mois)', "Attestation d'Emploi"):
                GarantDocument.objects.create(garant=g, title=title, file=ContentFile(b'%PDF-1.4 demo', name=f'{title[:12]}.pdf'))
        self._link_kashy(ahmed, identity=True)

        # Guarantee group — Amel coordinates, Nour and Hela are members, Sarah is invited
        group, _ = GuaranteeGroup.objects.get_or_create(name='Coopérative des Tisserandes de Kairouan',
                                                        defaults={'region': 'Kairouan', 'created_by': users['Amel']})
        for first, role in (('Amel', 'coordinator'), ('Nour', 'member'), ('Hela', 'member')):
            self._link_kashy(users[first], identity=True)
            GroupMembership.objects.get_or_create(group=group, user=users[first],
                                                  defaults={'role': role, 'status': 'active', 'joined_at': timezone.now()})
        GroupMembership.objects.get_or_create(group=group, user=users['Sarah'], defaults={'invited_by': users['Amel']})

        # Solidarity pool for Kairouan this month, with donations and social requests waiting
        pool = pool_for('Kairouan')
        pool.goal = Decimal('15000')
        pool.managed_by = users['Association']
        pool.save()
        if not pool.donations.exists():
            for name, amount in (('Association Solidarité Kairouan', 5000), ('Fondation Zitouna (démo)', 2500),
                                 ('Donateur anonyme', 300), ('Rania M.', 150)):
                Donation.objects.create(pool=pool, donor_name=name, amount=Decimal(amount), anonymous=name == 'Donateur anonyme')

        for first, purpose, amount, urgency, impact in (
            ('Mohamed', 'Atelier de poterie : un four pour cuire sur place', 4500, 3, 3),
            ('Fatma', "Élevage d'abeilles : 10 ruches supplémentaires", 3000, 2, 3),
            ('Youssef', 'Réparation de vélos : outillage et pièces', 2200, 3, 2),
        ):
            u = users[first]
            self._link_kashy(u, identity=True)
            if not u.credit_requests.exists():
                req = CreditRequest.objects.create(
                    borrower=u, amount=Decimal(amount), duration_months=12, purpose=purpose, social=True,
                    funding_source='pool', urgency=urgency, local_impact=impact, consent_at=timezone.now(),
                    file_snapshot=build_file(u))
                credit_event(req, 'SUBMITTED', 'Demande envoyée', u)

        for u in users.values():
            if u.role == 'borrower':
                recompute(u)

        self.stdout.write(self.style.SUCCESS('Demo data ready. Password for every account: demo1234'))
        for phone, first, last, role, *_ in PEOPLE:
            self.stdout.write(f'  {phone}  {first} {last}  ({role})')
        self.stdout.write('  admin     Django admin superuser')

    def _link_kashy(self, user, identity=False):
        p = get_profile(user)
        p.kashy_status = 'linked'
        p.kashy_wallet_id = kashy_client.link_wallet(user.phone)['wallet_id']
        p.kashy_summary = kashy_client.activity_summary(user.phone)
        if identity:
            p.identity_status = 'verified'
        p.save()
