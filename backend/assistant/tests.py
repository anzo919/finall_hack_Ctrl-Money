"""
The assistant, on its offline path (no Gemini key): keywords pick the tool, cards fill what is
missing, and nothing changes in the person's file before « Confirmer ». Jobs run inline.
"""

import uuid
from unittest import mock

from django.conf import settings
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import User
from common.models import AuditEvent, Job
from credit.models import CreditRequest, Institution, Offer
from profiles.models import get_profile

from . import brain
from .handlers import NO_TRANSCRIPTION, NOT_HEARD
from .views import MessagesView, VoiceMessageView
from .models import AgentAction

NO_THROTTLE = {**settings.REST_FRAMEWORK, 'DEFAULT_THROTTLE_CLASSES': []}


@override_settings(JOBS_ASYNC=False, GEMINI_API_KEY='', REST_FRAMEWORK=NO_THROTTLE)
@mock.patch.object(MessagesView, 'throttle_classes', [])  # the heavy budget is per user id, shared with later tests
class AssistantTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user('a', password='motdepasse1', phone='55111000', role='borrower',
                                             first_name='Ines', region='Kairouan', activity='Pâtissière')
        self.c = self.as_user(self.user)

    def as_user(self, user):
        c = APIClient()
        c.force_authenticate(user)
        return c

    def send(self, text, client=None):
        c = client or self.c
        with self.captureOnCommitCallbacks(execute=True):
            res = c.post('/api/assistant/messages/', {'text': text, 'client_msg_id': str(uuid.uuid4())}, format='json')
        self.assertEqual(res.status_code, 202, res.content)
        return c.get('/api/assistant/thread/').data

    def test_credit_request_asks_in_the_conversation_then_runs_on_confirm(self):
        t = self.send('Je veux un crédit de 3000 dinars sur 12 mois auprès du fonds solidaire')
        action = t['action']
        self.assertEqual((action['tool'], action['status'], action['asking']), ('credit_request', 'collecting', 'purpose'))
        values = {f['name']: f['value'] for f in action['fields']}
        self.assertEqual((values['source'], values['amount'], values['duration_months']), ('pool', 3000, 12))
        self.assertIn('À quoi servira ce crédit', t['messages'][-1]['text'])
        self.assertFalse(CreditRequest.objects.exists())  # nothing sent yet

        # The answer talks about a project: it still fills the question asked, the credit is not dropped
        t = self.send('C’est pour mon projet de pâtisserie, acheter un four')
        self.assertEqual(t['action']['id'], action['id'])
        self.assertEqual(t['action']['status'], 'ready')
        self.assertEqual(get_profile(self.user).project_description, '')

        # Asking about « my credit » while it is being prepared does not start another one
        t = self.send('Où en est ma demande de crédit ?')
        self.assertEqual(t['action']['id'], action['id'])
        self.assertIn('en cours de préparation', t['messages'][-1]['text'])
        self.assertEqual(AgentAction.objects.count(), 1)

        res = self.c.post(f'/api/assistant/actions/{action["id"]}/confirm/')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertIsNone(res.data['action'])
        r = CreditRequest.objects.get(borrower=self.user)
        self.assertTrue(r.social)
        self.assertEqual((r.amount, r.purpose), (3000, 'C’est pour mon projet de pâtisserie, acheter un four'))
        self.assertTrue(AuditEvent.objects.filter(action='assistant.action').exists())
        self.assertEqual(res.data['messages'][-1]['link']['to'], '/app/requests')

        # A second request is refused while the first one is active
        t = self.send('Je veux faire une autre demande de crédit')
        self.assertIsNone(t['action'])
        self.assertIn('déjà une demande', t['messages'][-1]['text'])

    def test_one_question_at_a_time_with_buttons_and_plain_answers(self):
        t = self.send('Je veux faire une demande de crédit')
        self.assertEqual(t['action']['asking'], 'source')
        self.assertEqual([c['value'] for c in t['messages'][-1]['choices']], ['pool'])

        res = self.c.post(f'/api/assistant/actions/{t["action"]["id"]}/answer/', {'values': {'source': 'pool'}}, format='json')
        self.assertEqual(res.data['messages'][-2]['text'], 'Fonds solidaire · Kairouan')  # the button's answer, as said
        self.assertEqual(res.data['action']['asking'], 'amount')

        t = self.send('20000')
        self.assertIn('ne convient pas', t['messages'][-1]['text'])  # above the fund's 10 000
        t = self.send('5000')
        self.assertEqual(t['action']['asking'], 'duration_months')
        t = self.send('2 ans')
        self.assertEqual(t['action']['asking'], 'purpose')

        t = self.send('Comment améliorer mon score ?')  # a question mid-way: answered, then back to the request
        self.assertIn('/100', t['messages'][-1]['text'])
        self.assertIn('Reprenons', t['messages'][-1]['text'])
        self.assertEqual(t['action']['asking'], 'purpose')

        t = self.send('Je veux vérifier ma banque')  # another action does not replace this one
        self.assertEqual(t['action']['tool'], 'credit_request')
        self.assertIn('Terminons d’abord', t['messages'][-1]['text'])

        t = self.send('Acheter du fil et un métier à tisser')
        values = {f['name']: f['value'] for f in t['action']['fields']}
        self.assertEqual((t['action']['status'], values['amount'], values['duration_months']), ('ready', 5000, 24))

    def test_ready_action_gives_the_robot_its_steps_and_closes_when_done_in_the_page(self):
        t = self.send('Je veux décrire mon projet')
        t = self.send('Un atelier de pâtisserie avec livraison dans le quartier')
        steps = t['action']['steps']
        self.assertEqual([s['action'] for s in steps], ['navigate', 'scroll', 'type', 'click'])
        self.assertEqual(steps[-1]['target'], 'project-save')  # the page's own button: the person clicks it
        profile = get_profile(self.user)
        profile.project_description = 'Un atelier de pâtisserie avec livraison dans le quartier'
        profile.save()  # what the page's « Enregistrer » does
        t = self.c.get('/api/assistant/thread/').data
        self.assertIsNone(t['action'])
        self.assertIn('depuis la page', t['messages'][-1]['text'])

    def test_offline_reading_of_amounts_durations_and_phones(self):
        r = brain.read_offline(self.user, None, 'Demander un garant au 22 111 222 pour 5k sur 2 ans')
        self.assertEqual(r['tool'], 'guarantee_request')
        self.assertEqual(r['params'], {'garant_phone': '22 111 222', 'amount': 5000.0, 'duration_months': 24})
        self.assertEqual(brain.read_offline(self.user, None, 'Je veux devenir garant')['params'], {'page': 'garant_label'})

    def test_information_comes_from_code(self):
        t = self.send('Comment améliorer mon score ?')
        self.assertIsNone(t['action'])
        self.assertIn('/100', t['messages'][-1]['text'])
        self.assertEqual(t['messages'][-1]['link']['to'], '/app/profile')

    def test_cancel_by_words_and_by_button(self):
        t = self.send('Je veux vérifier mon compte bancaire')
        self.assertEqual(t['action']['tool'], 'bank_verify')
        t = self.send('Non merci, annuler')
        self.assertIsNone(t['action'])
        t = self.send('Je veux décrire mon projet')
        res = self.c.post(f'/api/assistant/actions/{t["action"]["id"]}/cancel/')
        self.assertIsNone(res.data['action'])
        self.assertEqual(AgentAction.objects.filter(status='cancelled').count(), 2)

    def test_retried_send_is_one_message(self):
        msg_id = str(uuid.uuid4())
        with self.captureOnCommitCallbacks(execute=True):
            self.c.post('/api/assistant/messages/', {'text': 'Mon solde Kashy', 'client_msg_id': msg_id}, format='json')
        self.c.post('/api/assistant/messages/', {'text': 'Mon solde Kashy', 'client_msg_id': msg_id}, format='json')
        self.assertEqual(sum(m['role'] == 'user' for m in self.c.get('/api/assistant/thread/').data['messages']), 1)

    def test_a_lender_out_of_reach_is_named_and_et_is_not_an_institution(self):
        enda = Institution.objects.create(name='Enda Tamweel', initials='ET')
        Offer.objects.create(institution=enda, product='Microcrédit', max_amount=50000, min_score=99)
        t = self.send('Un crédit de 4000 dinars chez Enda et sur 18 mois')
        self.assertIn('Enda Tamweel demande un score', t['messages'][-1]['text'])
        self.assertIn('Auprès de qui', t['messages'][-1]['text'])
        values = {f['name']: f['value'] for f in t['action']['fields']}
        self.assertIsNone(values['source'])
        self.assertEqual([o['value'] for o in t['action']['fields'][0]['options']], ['pool'])

    def test_ownership_and_roles(self):
        t = self.send('Je veux décrire mon projet')
        other = User.objects.create_user('b', password='motdepasse1', phone='55111001', role='borrower')
        res = self.as_user(other).post(f'/api/assistant/actions/{t["action"]["id"]}/answer/',
                                       {'values': {'project_description': 'Un projet qui n’est pas le mien'}}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(self.as_user(other).get('/api/assistant/thread/').data['messages'], [])
        agent = User.objects.create_user('c', password='motdepasse1', phone='70111001', role='lender_agent')
        self.assertEqual(self.as_user(agent).get('/api/assistant/thread/').status_code, 403)

    def test_reset_starts_a_new_conversation(self):
        self.send('Je veux décrire mon projet')
        res = self.c.post('/api/assistant/reset/')
        self.assertEqual(res.data['messages'], [])
        self.assertIsNone(res.data['action'])


@override_settings(JOBS_ASYNC=False, GEMINI_API_KEY='', REST_FRAMEWORK=NO_THROTTLE)
@mock.patch.object(MessagesView, 'throttle_classes', [])
class LanguagesTests(TestCase):
    """The same requests, spoken in English or in Tunisian dialect (Arabic script and 3arbizi)."""

    def setUp(self):
        self.user = User.objects.create_user('b', password='motdepasse1', phone='55111001', role='borrower',
                                             first_name='Hedi', region='Kairouan', activity='Tisserand')
        self.c = APIClient()
        self.c.force_authenticate(self.user)

    def send(self, text, lang='fr'):
        with self.captureOnCommitCallbacks(execute=True):
            res = self.c.post('/api/assistant/messages/', {'text': text, 'client_msg_id': str(uuid.uuid4()), 'lang': lang}, format='json')
        self.assertEqual(res.status_code, 202, res.content)
        return self.c.get('/api/assistant/thread/').data

    def values(self, t):
        return {f['name']: f['value'] for f in t['action']['fields']}

    def test_replies_follow_the_language_of_each_message(self):
        t = self.send('Hello', lang='fr')  # written in English with the panel on FR
        self.assertEqual([m['lang'] for m in t['messages'][-2:]], ['en', 'en'])
        t = self.send('I want a loan of 3000 dinars over 12 months from the solidarity fund', lang='fr')
        self.assertEqual(t['messages'][-1]['lang'], 'en')
        t = self.send('3000', lang='fr')  # no sign of a language: the conversation's
        self.assertEqual(t['messages'][-1]['lang'], 'en')
        t = self.send('aslema', lang='fr')
        self.assertEqual(t['messages'][-1]['lang'], 'tn')
        t = self.send('je veux annuler', lang='tn')
        self.assertEqual(t['messages'][-1]['lang'], 'fr')

    def test_a_tapped_answer_keeps_the_conversation_language(self):
        t = self.send('نحب نعمل طلب كريدي ب 3000 دينار', lang='tn')
        self.assertEqual(t['messages'][-1]['lang'], 'tn')
        # « Fonds solidaire · Kairouan » reads as French, but the person only tapped it
        res = self.c.post(f'/api/assistant/actions/{t["action"]["id"]}/answer/', {'values': {'source': 'pool'}, 'lang': 'tn'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual([m['lang'] for m in res.data['messages'][-2:]], ['tn', 'tn'])

    def test_tunisian_in_arabic_script(self):
        t = self.send('نحب كريدي ب 3000 دينار على 12 شهر من صندوق التضامن', lang='tn')
        self.assertEqual(t['action']['tool'], 'credit_request')
        self.assertEqual((self.values(t)['source'], self.values(t)['amount'], self.values(t)['duration_months']), ('pool', 3000, 12))
        # The purpose is kept exactly as said
        t = self.send('باش نشري ماكينة خياطة جديدة', lang='tn')
        self.assertEqual(self.values(t)['purpose'], 'باش نشري ماكينة خياطة جديدة')
        self.assertEqual(t['action']['status'], 'ready')

    def test_tunisian_in_latin_letters(self):
        t = self.send('n7eb kridi b 2500 dinar 3la 2 snin m3a fonds solidaire')
        self.assertEqual((self.values(t)['amount'], self.values(t)['duration_months'], self.values(t)['source']), (2500, 24, 'pool'))
        t = self.send('5alli')
        self.assertIsNone(t['action'])

    def test_english(self):
        t = self.send('I want a loan of 4000 dinars over 18 months from the solidarity fund', lang='en')
        self.assertEqual((self.values(t)['amount'], self.values(t)['duration_months'], self.values(t)['source']), (4000, 18, 'pool'))
        t = self.send('cancel')
        self.assertIsNone(t['action'])
        t = self.send('How can I improve my score?')
        self.assertIn('score', t['messages'][-1]['text'].lower())

    def test_numbers_and_questions(self):
        self.assertEqual(brain.normalize('خمسة آلاف'), '5 mille')
        self.assertEqual(brain.normalize('٤٠٠٠ دينار'), '4000 dinars')
        t = self.send('win wsel talbi?')
        self.assertIn('pas encore fait de demande', t['messages'][-1]['text'])
        self.assertEqual(AgentAction.objects.count(), 0)


@override_settings(JOBS_ASYNC=False, GEMINI_API_KEY='', REST_FRAMEWORK=NO_THROTTLE)
@mock.patch.object(VoiceMessageView, 'throttle_classes', [])
class VoiceMessageTests(TestCase):
    """A recording sent by a browser that can't transcribe: Gemini writes it down, then it is read as text."""

    def setUp(self):
        self.user = User.objects.create_user('v', password='motdepasse1', phone='55111002', role='borrower',
                                             first_name='Sana', region='Kairouan', activity='Couturière')
        self.c = APIClient()
        self.c.force_authenticate(self.user)

    def post(self, data=b'\x1aE\xdf\xa3' + b'0' * 4000, content_type='audio/webm;codecs=opus'):
        audio = SimpleUploadedFile('voice.webm', data, content_type=content_type)
        with self.captureOnCommitCallbacks(execute=True):
            res = self.c.post('/api/assistant/voice/', {'audio': audio, 'lang': 'tn'}, format='multipart')
        return res, self.c.get('/api/assistant/thread/').data

    def test_transcribed_recording_runs_like_a_typed_message(self):
        with mock.patch('assistant.handlers.transcribe', return_value='نحب كريدي ب 3000 دينار على 12 شهر من صندوق التضامن') as t:
            res, thread = self.post()
        self.assertEqual(res.status_code, 202, res.content)
        self.assertEqual(t.call_args.args[1], 'audio/webm')
        user_msg = [m for m in thread['messages'] if m['role'] == 'user'][-1]
        self.assertEqual(user_msg['text'], 'نحب كريدي ب 3000 دينار على 12 شهر من صندوق التضامن')
        self.assertEqual(thread['action']['tool'], 'credit_request')
        self.assertEqual(Job.objects.get(kind='ASSISTANT_TURN').payload.get('audio'), None)  # the recording is not kept

    def test_without_gemini_the_assistant_asks_to_write(self):
        res, thread = self.post()  # no Gemini key in tests
        self.assertEqual(res.status_code, 202)
        self.assertEqual(thread['messages'][-1]['text'], NO_TRANSCRIPTION)
        self.assertIsNone(thread['action'])

    def test_silence_gets_a_not_heard_answer(self):
        with mock.patch('assistant.handlers.transcribe', return_value=''):
            _, thread = self.post()
        self.assertEqual(thread['messages'][-1]['text'], NOT_HEARD)

    def test_rejects_what_is_not_audio(self):
        res, _ = self.post(content_type='image/png')
        self.assertEqual(res.status_code, 400)


@override_settings(JOBS_ASYNC=False, GEMINI_API_KEY='', REST_FRAMEWORK=NO_THROTTLE)
class SpeechTests(TestCase):
    """Tunisian replies read by a Gemini speech model, cached by text."""

    def setUp(self):
        import tempfile
        self.media = tempfile.mkdtemp()
        self.user = User.objects.create_user('s', password='motdepasse1', phone='55111003', role='borrower', first_name='Rim')
        self.c = APIClient()
        self.c.force_authenticate(self.user)

    def test_text_is_read_once_then_served_from_cache(self):
        with self.settings(MEDIA_ROOT=self.media), mock.patch('assistant.handlers.synthesize', return_value=b'RIFFfake') as synth:
            with self.captureOnCommitCallbacks(execute=True):
                res = self.c.post('/api/assistant/speech/', {'text': 'عسلامة!'}, format='json')
            self.assertEqual(res.status_code, 202)
            key = res.data['key']
            self.assertEqual(self.c.get(f'/api/assistant/speech/{key}/status/').data['state'], 'SUCCEEDED')
            audio = self.c.get(f'/api/assistant/speech/{key}/audio/')
            self.assertEqual((audio.status_code, audio['Content-Type']), (200, 'audio/wav'))
            self.assertEqual(b''.join(audio.streaming_content), b'RIFFfake')
            again = self.c.post('/api/assistant/speech/', {'text': 'عسلامة!'}, format='json')
            self.assertEqual((again.status_code, again.data['key']), (200, key))
            self.assertEqual(synth.call_count, 1)

    def test_a_narrow_space_in_an_amount_reads_the_same_audio(self):
        with self.settings(MEDIA_ROOT=self.media), mock.patch('assistant.handlers.synthesize', return_value=b'RIFFfake'):
            with self.captureOnCommitCallbacks(execute=True):
                key = self.c.post('/api/assistant/speech/', {'text': 'حتى لـ 10 000 د.ت'}, format='json').data['key']
            again = self.c.post('/api/assistant/speech/', {'text': 'حتى لـ 10 000 د.ت'}, format='json')
            self.assertEqual((again.status_code, again.data['key']), (200, key))

    def test_bad_keys_and_texts_are_refused(self):
        self.assertEqual(self.c.get('/api/assistant/speech/..%2F..%2Fdb/audio/').status_code, 404)
        self.assertEqual(self.c.post('/api/assistant/speech/', {'text': ''}, format='json').status_code, 400)
        self.assertEqual(self.c.post('/api/assistant/speech/', {'text': 'x' * 700}, format='json').status_code, 400)

    def test_audio_much_longer_than_its_text_is_refused(self):
        from assistant.speech import _wav, plausible
        second = 24000 * 2  # bytes of 16-bit audio at 24 kHz
        self.assertTrue(plausible(_wav(b'\0' * second, 24000), 'نسمع فيك…'))
        self.assertFalse(plausible(_wav(b'\0' * 7 * second, 24000), 'نسمع فيك…'))
