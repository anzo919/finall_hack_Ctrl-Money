"""
End-to-end API test of the hackathon demo story, plus the permission boundaries.
Jobs run inline (JOBS_ASYNC=False) and media goes to a temp folder.
"""

import shutil
import tempfile
from io import BytesIO

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from accounts.models import User
from common.models import AuditEvent
from credit.models import CreditRequest, Offer

TMP_MEDIA = tempfile.mkdtemp()


def png(name='cin.png'):
    buf = BytesIO()
    Image.new('RGB', (40, 30), 'white').save(buf, 'PNG')
    return SimpleUploadedFile(name, buf.getvalue(), content_type='image/png')


@override_settings(JOBS_ASYNC=False, MEDIA_ROOT=TMP_MEDIA, GEMINI_API_KEY='',
                   REST_FRAMEWORK={**__import__('django.conf').conf.settings.REST_FRAMEWORK, 'DEFAULT_THROTTLE_CLASSES': []})
class DemoStoryTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_demo', stdout=open('nul' if __import__('os').name == 'nt' else '/dev/null', 'w'))

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP_MEDIA, ignore_errors=True)

    def setUp(self):
        cache.clear()  # the login throttle (20/min) is shared by every test in the run

    def client_for(self, phone):
        c = APIClient()
        res = c.post('/api/auth/token/', {'username': phone, 'password': 'demo1234'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        return c

    def score(self, c):
        return c.get('/api/score/').data['score']

    def test_register_and_login_with_phone(self):
        c = APIClient()
        res = c.post('/api/auth/register/', {
            'first_name': 'Ines', 'last_name': 'Jaziri', 'cin': '12345678', 'phone': '+216 55 123 456',
            'password': 'motdepasse1', 'region': 'Sfax', 'activity': 'Pâtissière'}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.data['user']['phone'], '55123456')
        res = c.post('/api/auth/token/', {'username': '55 123 456', 'password': 'motdepasse1'}, format='json')
        self.assertEqual(res.status_code, 200)

    def test_identity_needs_both_sides(self):
        sarah = self.client_for('22111222')
        res = sarah.post('/api/profile/identity/', {'id_photo': png()}, format='multipart')
        self.assertEqual(res.status_code, 400)
        res = sarah.post('/api/profile/identity/', {'id_photo': png(), 'id_photo_2': png('b.png')}, format='multipart')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['identity_status'], 'verified')

    def test_full_demo_story(self):
        sarah = self.client_for('22111222')
        start = self.score(sarah)

        # 1. Identity + Kashy
        self.assertEqual(sarah.post('/api/profile/identity/', {'id_photo': png(), 'id_photo_2': png()}, format='multipart').status_code, 200)
        self.assertEqual(sarah.post('/api/profile/kashy/connect/', {}, format='json').status_code, 200)
        after_kashy = self.score(sarah)
        self.assertGreater(after_kashy, start)

        # 2. Three invoices + a voice note → analysis job → proposed facts + mind map
        files = [SimpleUploadedFile(f'facture_{i}.pdf', b'%PDF-1.4 ' + bytes([i]) * 200, content_type='application/pdf') for i in range(3)]
        voice = SimpleUploadedFile('note.webm', b'\x1a\x45\xdf\xa3' * 50, content_type='audio/webm')
        with self.captureOnCommitCallbacks(execute=True):
            res = sarah.post('/api/documents/batches/', {'files': files, 'voice': voice}, format='multipart')
        self.assertEqual(res.status_code, 202, res.content)
        status = sarah.get(f"/api/documents/batches/{res.data['id']}/status/").data
        self.assertEqual(status['state'], 'SUCCEEDED', status)
        graph = sarah.get('/api/profile/').data['activity_map']
        self.assertTrue(any(p['nodes'] for p in graph['pillars']))
        proposed = sarah.get('/api/profile/facts/?status=proposed').data
        self.assertTrue(proposed)
        after_upload = self.score(sarah)
        self.assertGreaterEqual(after_upload, after_kashy)
        # Proposed facts do not count; confirming them does (the AI proposes, the person commits).
        sarah.post('/api/profile/facts/all/confirm/')
        after_docs = self.score(sarah)
        self.assertGreater(after_docs, after_upload)

        # 3. Garant: Sarah asks Ahmed, Ahmed accepts
        res = sarah.post('/api/guarantees/requests/', {'garant_phone': '98765432', 'amount': 8000, 'message': 'Merci'}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        ahmed = self.client_for('98765432')
        incoming = ahmed.get('/api/garant/requests/').data
        self.assertEqual(incoming[0]['from'], 'Sarah Ben Salah')
        self.assertEqual(ahmed.post(f"/api/garant/requests/{incoming[0]['id']}/accept/").status_code, 200)
        after_garant = self.score(sarah)
        self.assertGreater(after_garant, after_docs)

        # Group: Sarah accepts the cooperative's invitation
        invite = sarah.get('/api/groups/mine/').data['invitations'][0]
        self.assertEqual(sarah.post(f"/api/groups/{invite['group_id']}/join/").status_code, 200)
        self.assertGreater(self.score(sarah), after_garant)

        # 4. Credit request to Enda, then the IMF process to disbursement
        req_id = self.apply_to_enda(sarah)
        mine = sarah.get(f'/api/credit/requests/{req_id}/').data
        self.assertEqual([s['status'] for s in mine['timeline'][:3]], ['done', 'done', 'current'])  # sent, eligible, study

        taysir = self.client_for('70000002')
        self.assertEqual(taysir.get(f'/api/lender/requests/{req_id}/').status_code, 404, 'other lenders must not see the file')

        leila = self.client_for('70000001')
        detail = leila.get(f'/api/lender/requests/{req_id}/').data
        self.assertEqual(detail['status'], 'INSTRUCTION')
        self.assertTrue(detail['file']['guarantees'])
        self.assertTrue(detail['file']['activity_map'])
        self.instruct_and_accord(leila, req_id)

        # The client sees the decision and the offer, never the internal notes, opinion or minutes.
        mine = sarah.get(f'/api/credit/requests/{req_id}/').data
        self.assertEqual(mine['status'], 'OFFER')
        self.assertEqual(mine['terms']['approved_amount'], 7000)
        flat = str(mine)
        for secret in ('Voisins et fournisseurs', 'Marge confortable', 'PV : accord', 'Avis favorable', 'Leila'):
            self.assertNotIn(secret, flat)
        self.assertNotIn('internal', mine)

        # Offer accepted: the client and the garant both sign.
        res = sarah.post(f'/api/credit/requests/{req_id}/accept-offer/')
        self.assertEqual(res.data['status'], 'CONTRACT', res.content)
        self.assertEqual({s['role'] for s in res.data['signers']}, {'client', 'garant'})
        self.assertEqual(sarah.post(f'/api/credit/requests/{req_id}/sign/', {}, format='json').status_code, 400, 'must confirm reading')
        res = sarah.post(f'/api/credit/requests/{req_id}/sign/', {'read_contract': True}, format='json')
        self.assertEqual(res.data['status'], 'CONTRACT')
        contracts = ahmed.get('/api/credit/contracts/').data
        self.assertEqual([c['id'] for c in contracts], [req_id])
        self.assertEqual(ahmed.post(f'/api/credit/contracts/{req_id}/sign/', {'read_contract': True}, format='json').data['status'], 'PAYMENT')

        # Four-eyes: the agent who recorded the decision cannot validate the payment.
        res = leila.post(f'/api/lender/requests/{req_id}/validate-payment/')
        self.assertEqual(res.status_code, 400)
        sami = self.client_for('70000003')
        res = sami.post(f'/api/lender/requests/{req_id}/validate-payment/')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data['status'], 'DISBURSED')
        mine = sarah.get(f'/api/credit/requests/{req_id}/').data
        self.assertEqual({s['status'] for s in mine['timeline']}, {'done'})
        self.assertEqual(len(mine['installments']), 20)

        # Repaying an installment feeds the score
        before = self.score(sarah)
        res = sarah.post(f'/api/credit/requests/{req_id}/repay/')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertGreater(self.score(sarah), before)

    def apply_to_enda(self, c, amount=8000):
        offers = c.get('/api/offers/recommended/').data['offers']
        enda = next(o for o in offers if o['institution'] == 'Enda Tamweel')
        self.assertTrue(enda['eligible'])
        res = c.post('/api/credit/requests/', {
            'offer': enda['id'], 'amount': amount, 'duration_months': 24,
            'purpose': 'Acheter un deuxième métier à tisser', 'consent': True}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return res.data['id']

    def instruct(self, agent, req_id):
        url = f'/api/lender/requests/{req_id}'
        agent.get(f'{url}/')
        res = agent.post(f'{url}/opinion/', {'amount': 7000, 'duration_months': 20, 'note': 'x'}, format='json')
        self.assertEqual(res.status_code, 400, 'visit, moral check and analysis come first')
        res = agent.post(f'{url}/instruction/', {
            'visit_date': '2026-12-08', 'visit_done': True, 'visit_notes': 'Atelier vu, deux métiers.',
            'morality_notes': 'Voisins et fournisseurs la recommandent.', 'analysis_notes': 'Marge confortable.'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        res = agent.post(f'{url}/opinion/', {'amount': 7000, 'duration_months': 20, 'conditions': 'Facture du métier',
                                             'note': 'Avis favorable, montant réduit.'}, format='json')
        self.assertEqual(res.data['status'], 'PRE_COMMITTEE', res.content)

    def instruct_and_accord(self, agent, req_id):
        self.instruct(agent, req_id)
        res = agent.post(f'/api/lender/requests/{req_id}/committee/', {
            'decision': 'accord', 'minutes': 'PV : accord à l’unanimité.', 'client_message': 'Bonne nouvelle !'}, format='json')
        self.assertEqual(res.data['status'], 'OFFER', res.content)
        self.assertEqual(res.data['terms']['approved_amount'], 7000)

    def test_postponed_request_goes_back_to_instruction(self):
        Offer.objects.filter(institution__name='Enda Tamweel').update(min_score=0)
        sarah = self.client_for('22111222')
        req_id = self.apply_to_enda(sarah, amount=3000)
        leila = self.client_for('70000001')
        self.instruct(leila, req_id)
        res = leila.post(f'/api/lender/requests/{req_id}/committee/', {
            'decision': 'ajournement', 'minutes': 'PV : ajourné, factures récentes manquantes.',
            'requested_items': ['Factures des 3 derniers mois']}, format='json')
        self.assertEqual(res.data['status'], 'POSTPONED', res.content)
        mine = sarah.get(f'/api/credit/requests/{req_id}/').data
        self.assertEqual(mine['requested_items'], ['Factures des 3 derniers mois'])
        self.assertEqual(mine['timeline'][3]['status'], 'attention')
        self.assertNotIn('factures récentes manquantes', str(mine))
        res = sarah.post(f'/api/credit/requests/{req_id}/reply/', {'reply': 'Factures ajoutées dans Mes documents.'}, format='json')
        self.assertEqual(res.data['status'], 'INSTRUCTION', res.content)
        res = sarah.post('/api/credit/requests/', {'offer': 1, 'amount': 1000, 'duration_months': 12,
                                                   'purpose': 'Une autre demande', 'consent': True}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('déjà une demande en cours', str(res.data), 'one active request at a time')

    def test_client_can_withdraw_before_the_contract_and_apply_again(self):
        Offer.objects.filter(institution__name='Enda Tamweel').update(min_score=0)
        sarah = self.client_for('22111222')
        req_id = self.apply_to_enda(sarah, amount=3000)
        res = sarah.post(f'/api/credit/requests/{req_id}/withdraw/', {'reason': 'Je refais ma demande'}, format='json')
        self.assertEqual(res.data['status'], 'WITHDRAWN', res.content)
        self.assertTrue(AuditEvent.objects.filter(action='credit.withdrawn').exists())
        self.assertEqual(sarah.post(f'/api/credit/requests/{req_id}/withdraw/').status_code, 400)  # already withdrawn
        self.assertNotEqual(self.apply_to_enda(sarah, amount=2000), req_id)  # a new request is allowed
        leila = self.client_for('70000001')
        self.assertEqual(leila.post(f'/api/credit/requests/{req_id}/withdraw/').status_code, 403)

    def test_pool_allocation_ranks_and_funds(self):
        org = self.client_for('71000001')
        pool = org.get('/api/solidarity/pools/current/').data
        self.assertEqual([c['name'] for c in pool['candidates']][0], 'Mohamed K.')
        res = org.post(f"/api/solidarity/pools/{pool['id']}/allocate/")
        self.assertEqual(res.status_code, 200)
        # Ranking: Mohamed (urgency 3, impact 3) > Youssef (3, 2) > Fatma (2, 3).
        # 7 950 TND collected funds Mohamed (4 500) and Youssef (2 200); Fatma (3 000) no longer fits.
        self.assertEqual(res.data['funded_now'], 2)
        self.assertEqual([c['name'] for c in res.data['candidates']], ['Fatma B.'])
        self.assertTrue(CreditRequest.objects.filter(funding_source='pool', status='DISBURSED').exists())

    def test_roles_and_ownership(self):
        sarah = self.client_for('22111222')
        self.assertEqual(sarah.get('/api/lender/requests/').status_code, 403)
        self.assertEqual(sarah.post('/api/solidarity/pools/1/allocate/').status_code, 403)
        leila = self.client_for('70000001')
        self.assertEqual(leila.get('/api/score/').status_code, 403)
        mohamed_req = CreditRequest.objects.get(borrower__phone='22444111')
        self.assertEqual(sarah.get(f'/api/credit/requests/{mohamed_req.id}/').status_code, 404)
        self.assertEqual(APIClient().get('/api/me/').status_code, 401)
        self.assertEqual(User.objects.get(phone='22111222').role, 'borrower')
