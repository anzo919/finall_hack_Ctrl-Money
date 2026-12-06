"""Account types, the Kashy wallet tied to every account, and the garant label granted after review."""

from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import User
from accounts.views import RegisterView
from common.models import AuditEvent
from guarantees.models import GarantProfile
from guarantees.services import GARANT_MIN_SCORE
from profiles.models import get_profile
from scoring.services import recompute

NO_THROTTLE = {**__import__('django.conf').conf.settings.REST_FRAMEWORK, 'DEFAULT_THROTTLE_CLASSES': []}
SIGNUP = {'first_name': 'Ines', 'last_name': 'Jaziri', 'cin': '12345678', 'password': 'motdepasse1', 'region': 'Sfax'}


@override_settings(JOBS_ASYNC=False, GEMINI_API_KEY='', REST_FRAMEWORK=NO_THROTTLE)
class AccountAndWalletTests(TestCase):
    def setUp(self):
        patcher = patch.object(RegisterView, 'throttle_classes', [])  # sign-up is throttled per IP
        patcher.start()
        self.addCleanup(patcher.stop)

    def register(self, phone, **extra):
        return APIClient().post('/api/auth/register/', SIGNUP | {'phone': phone} | extra, format='json')

    def test_only_people_and_charities_sign_up(self):
        self.assertEqual(self.register('55100100', role='garant').status_code, 400, 'garant is a label, not an account type')
        self.assertEqual(self.register('55100101', role='lender_agent').status_code, 400)
        self.assertEqual(self.register('55100102', role='org').status_code, 201)
        res = self.register('55100103')
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data['user']['role'], 'borrower')
        self.assertEqual(res.data['user']['wallet']['status'], 'none', 'the wallet is linked right after sign-up')
        self.assertEqual(res.data['user']['garant'], 'none')

    def test_kashy_wallet_is_created_then_shown_with_its_movements(self):
        for phone, role in (('55200200', 'borrower'), ('55200201', 'org')):
            c = APIClient()
            c.credentials(HTTP_AUTHORIZATION=f"Bearer {self.register(phone, role=role).data['access']}")
            self.assertEqual(c.get('/api/wallet/').data, {'status': 'none'})
            self.assertEqual(c.post('/api/profile/kashy/connect/', {'create': True}, format='json').status_code, 200)
            self.assertEqual(c.get('/api/me/').data['wallet']['status'], 'linked')
            w = c.get('/api/wallet/').data
            self.assertEqual(w['status'], 'linked')
            self.assertGreaterEqual(w['balance'], 0)
            self.assertTrue(w['movements'])
            self.assertEqual(w, {**c.get('/api/wallet/').data, 'as_of': w['as_of']}, 'the mock wallet is stable')
            self.assertTrue(AuditEvent.objects.filter(action='kashy.created', actor__phone=phone).exists())

    def test_lender_agent_has_no_wallet_gate(self):
        agent = User.objects.create_user(username='70100100', phone='70100100', password='x', role='lender_agent')
        c = APIClient()
        c.force_authenticate(agent)
        self.assertIsNone(c.get('/api/me/').data['wallet'])
        self.assertEqual(c.get('/api/wallet/').status_code, 403)


@override_settings(JOBS_ASYNC=False, GEMINI_API_KEY='', REST_FRAMEWORK=NO_THROTTLE)
class GarantLabelTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='55300300', phone='55300300', password='x', role='borrower',
                                             first_name='Karim', last_name='Test', region='Tunis', activity='Salarié')
        self.c = APIClient()
        self.c.force_authenticate(self.user)

    def meet_criteria(self):
        p = get_profile(self.user)
        p.identity_status = 'verified'
        p.kashy_status = 'linked'
        p.kashy_summary = {'monthly_volume': 3600, 'regularity': 0.9, 'incoming_share': 0.6, 'bills_paid_90d': 4}
        p.bank_status = 'verified'
        p.bank_report = {'regular_income': True, 'account_age_months': 36, 'incidents_12m': 0}
        p.save()
        recompute(self.user)
        # Reaching 73 for real takes documents, a group and repayments: the score itself is tested in scoring.
        patcher = patch('guarantees.services.latest_score', return_value=GARANT_MIN_SCORE)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_label_needs_every_criterion(self):
        g = self.c.get('/api/garant/profile/').data
        self.assertEqual(g['status'], 'none')
        self.assertEqual({c['id'] for c in g['criteria']}, {'identity', 'kashy', 'score', 'income'})
        self.assertEqual(GARANT_MIN_SCORE, 73)
        self.assertIn('73', next(c['label'] for c in g['criteria'] if c['id'] == 'score'))
        res = self.c.post('/api/garant/submit/')
        self.assertEqual(res.status_code, 400)
        self.assertIn('identité vérifiée', res.data['detail'])

    def test_request_is_reviewed_then_granted(self):
        self.meet_criteria()
        self.assertTrue(self.c.get('/api/garant/profile/').data['ready'])
        with self.captureOnCommitCallbacks(execute=False) as review:
            res = self.c.post('/api/garant/submit/')
        self.assertEqual(res.status_code, 202, res.content)
        self.assertEqual(res.data['status'], 'pending')
        self.assertEqual(self.c.get('/api/me/').data['garant'], 'pending')
        self.assertEqual(self.c.post('/api/garant/submit/').status_code, 400, 'one request at a time')
        for fn in review:
            fn()
        g = GarantProfile.objects.get(user=self.user)
        self.assertEqual((g.status, g.validation_route), ('active', 'wallet'))
        self.assertEqual(self.c.get('/api/garant/submit/').data['state'], 'SUCCEEDED')
        self.c.force_authenticate(User.objects.get(pk=self.user.pk))  # a real request loads the user afresh
        self.assertEqual(self.c.get('/api/me/').data['garant'], 'active')
        self.assertTrue(AuditEvent.objects.filter(action='garant.validated', subject_id=str(g.pk)).exists())

    def test_review_rechecks_and_can_refuse(self):
        self.meet_criteria()
        with self.captureOnCommitCallbacks(execute=False) as review:
            self.c.post('/api/garant/submit/')
        p = get_profile(self.user)
        p.identity_status = 'none'  # something changed before the review ran
        p.save()
        for fn in review:
            fn()
        g = self.c.get('/api/garant/profile/').data
        self.assertEqual(g['status'], 'rejected')
        self.assertIn('identité vérifiée', g['review_note'])
        # Editing the refused request reopens it as a draft.
        self.assertEqual(self.c.patch('/api/garant/profile/', {'function': 'Enseignant'}, format='json').data['status'], 'draft')
