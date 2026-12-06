"""Notifications: the borrower hears when the garant decides, and each person sees only their own."""

import os

from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from common.models import Notification

NO_THROTTLE = {**__import__('django.conf').conf.settings.REST_FRAMEWORK, 'DEFAULT_THROTTLE_CLASSES': []}


@override_settings(JOBS_ASYNC=False, GEMINI_API_KEY='', REST_FRAMEWORK=NO_THROTTLE)
class NotificationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_demo', stdout=open('nul' if os.name == 'nt' else '/dev/null', 'w'))

    def client_for(self, phone):
        c = APIClient()
        res = c.post('/api/auth/token/', {'username': phone, 'password': 'demo1234'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        c.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        return c

    def test_garant_acceptance_notifies_borrower(self):
        sarah, ahmed = self.client_for('22111222'), self.client_for('98765432')
        Notification.objects.all().delete()

        res = sarah.post('/api/guarantees/requests/', {'garant_phone': '98765432', 'amount': 3000}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        rid = res.data['id']

        inbox = ahmed.get('/api/notifications/').data
        self.assertEqual(inbox['unread'], 1)
        self.assertEqual(inbox['items'][0]['kind'], 'guarantee.requested')

        res = ahmed.post(f'/api/garant/requests/{rid}/accept/')
        self.assertEqual(res.status_code, 200, res.content)

        inbox = sarah.get('/api/notifications/').data
        self.assertEqual(inbox['unread'], 1)
        n = inbox['items'][0]
        self.assertEqual(n['kind'], 'guarantee.accepted')
        self.assertIn('Ahmed', n['title'])
        self.assertEqual(n['link'], '/app/garants')
        self.assertFalse(n['read'])

        # Sarah never sees Ahmed's notifications, and reading marks only hers.
        self.assertNotIn('guarantee.requested', [i['kind'] for i in inbox['items']])
        self.assertEqual(sarah.post('/api/notifications/read/', {}, format='json').data['read'], 1)
        self.assertEqual(sarah.get('/api/notifications/').data['unread'], 0)
        self.assertEqual(ahmed.get('/api/notifications/').data['unread'], 1)

    def test_decline_notifies_borrower(self):
        sarah, ahmed = self.client_for('22111222'), self.client_for('98765432')
        rid = sarah.post('/api/guarantees/requests/', {'garant_phone': '98765432', 'amount': 2000}, format='json').data['id']
        ahmed.post(f'/api/garant/requests/{rid}/decline/')
        self.assertEqual(sarah.get('/api/notifications/').data['items'][0]['kind'], 'guarantee.declined')

    def test_read_one_by_id_is_scoped_to_owner(self):
        sarah, ahmed = self.client_for('22111222'), self.client_for('98765432')
        rid = sarah.post('/api/guarantees/requests/', {'garant_phone': '98765432', 'amount': 1000}, format='json').data['id']
        ahmed_note = ahmed.get('/api/notifications/').data['items'][0]['id']
        self.assertEqual(sarah.post('/api/notifications/read/', {'id': ahmed_note}, format='json').data['read'], 0)
        self.assertTrue(rid)

    def test_requires_login(self):
        self.assertEqual(APIClient().get('/api/notifications/').status_code, 401)
