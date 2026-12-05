"""Activity graph: microfinance reasoning (pure) and the live sync with confirmed / rejected facts."""

import shutil
import tempfile
from datetime import date

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import SimpleTestCase, TestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import User

from .extraction import normalize, offline_extract, upgrade
from .insights import analyse, same_address

TMP_MEDIA = tempfile.mkdtemp()


def doc(i, **e):
    return {'id': i, 'name': f'doc{i}', 'extracted': normalize({'documents': [e | {'index': 0}]}, 1)['documents'][0]}


def nodes(graph):
    return {n['id']: n for n in graph['nodes']}


class ReasoningTests(SimpleTestCase):
    today = date(2026, 12, 5)

    def test_utility_bill_is_a_fixed_cost_normalised_to_a_month(self):
        g = analyse([doc(1, kind='facture', issuer='STEG', counterparty='STEG', amount=96, arrears=0,
                         period_start='2026-09-01', period_end='2026-10-31', address='12 Rue Ibn Khaldoun, Kairouan')], {}, {'today': self.today})
        n = nodes(g)
        self.assertFalse([k for k in n if k.startswith('sup:')], 'a STEG bill is never a stock supplier')
        self.assertEqual(n['fixed:steg']['metric'][1], 48.0)
        self.assertIn('Aucun impayé', n['fixed:discipline']['value'])

    def test_one_handwritten_day_gives_observed_figure_and_labelled_estimate(self):
        g = analyse([doc(1, kind='ventes', sales=[{'date': '2026-11-30', 'label': 'Pain', 'qty': 100, 'unit_price': 0.25, 'amount': 25},
                                                  {'date': '2026-11-30', 'label': 'Lait', 'qty': 10, 'unit_price': 1.6, 'amount': 16}])],
                    {}, {'today': self.today})
        n = nodes(g)
        self.assertEqual(n['sales:observed']['evidence'], 'proven')
        self.assertIn('41 DT', n['sales:observed']['value'])
        self.assertEqual(n['sales:monthly']['evidence'], 'estimated')
        self.assertEqual(n['sales:monthly']['metric'][1], 41 * 26)
        self.assertIn('× 26 jours', n['sales:monthly']['calc'])
        self.assertEqual(n['cus:walkin']['value'], 'Clients de passage (vente au détail)')

    def test_cross_document_margin_and_address(self):
        g = analyse([
            doc(1, kind='facture', counterparty='Grossiste Ben Arous', role='supplier', amount=64.8, date='2026-11-02',
                address='5, Rue de la Mosquée, Kairouan',
                items=[{'name': 'Lait demi-écrémé 1 L', 'qty': 48, 'unit_price': 1.35, 'total': 64.8}]),
            doc(2, kind='ventes', sales=[{'date': '2026-11-30', 'label': 'lait demi écrémé', 'qty': 10, 'unit_price': 1.6, 'amount': 16}]),
            doc(3, kind='cin', address='5 RUE DE LA MOSQUEE KAIROUAN'),
            doc(4, kind='utilite', issuer='SONEDE', amount=45, address='5 Rue de la Mosquée - Kairouan'),
        ], {}, {'today': self.today})
        n = nodes(g)
        self.assertIn('16 %', n['sales:margin']['value'])
        self.assertEqual(n['kyc:address']['value'], 'Même adresse sur 3 documents')
        kinds = {lk['kind'] for lk in g['links']}
        self.assertEqual(kinds, {'margin', 'address'})
        self.assertEqual(n['fixed:sonede']['metric'][1], 15.0)  # quarterly by default

    def test_documents_stored_before_the_graph_still_work(self):
        old = [
            {'index': 0, 'kind': 'facture', 'amount': 139.84, 'counterparty': "Société Tunisienne de l'Electricité et du Gaz", 'role': 'supplier', 'items': ['Électricité']},
            {'index': 1, 'kind': 'facture', 'amount': 291.0, 'counterparty': 'Comptoir', 'role': 'supplier', 'items': ['Lait', 'Sucre'], 'date': '2024-12-18'},
            {'index': 2, 'kind': 'autre', 'amount': 78.8, 'role': 'customer', 'items': ['Cake'], 'date': '2026-02-13'},
            {'index': 3, 'kind': 'autre', 'date': '2022-02-20', 'items': ['Commerce de détail']},
        ]
        names = ['steg_facture.jpg', 'facture.pdf', 'recette.jpg', 'patente.jpg']
        g = analyse([{'id': i, 'name': n, 'extracted': upgrade(e, n)} for i, (e, n) in enumerate(zip(old, names))], {}, {'today': self.today})
        n = nodes(g)
        self.assertEqual(n['fixed:steg']['metric'][1], 69.92)
        self.assertIn('sup:comptoir', n)
        self.assertIn('sales:observed', n)
        self.assertIn('kyc:patente', n)

    def test_close_invoices_are_observed_not_a_month(self):
        g = analyse([
            doc(1, kind='facture', counterparty='A', role='supplier', amount=291, date='2024-12-15',
                items=[{'name': 'Lait Délice pack de 6 x 1 L', 'product': 'lait', 'qty': 8, 'unit_price': 7.8, 'piece_price': 1.3}]),
            doc(2, kind='facture', counterparty='B', role='supplier', amount=296, date='2024-12-18'),
            doc(3, kind='ventes', sales=[{'date': '2026-02-13', 'label': 'Lait', 'product': 'lait', 'qty': 2, 'amount': 2.9}]),
        ], {}, {'today': self.today})
        n = nodes(g)
        self.assertNotIn('sup:monthly', n)
        self.assertEqual(n['sup:observed']['metric'][0], 'stock_observed')
        self.assertTrue(n['sales:margin']['value'].startswith('≈ 10 %'))  # 1.30 bought per brick, 1.45 sold; the pack price is not compared

    def test_gemini_reads_each_piece_and_reports_progress(self):
        from unittest import mock

        from common.ai import AIUnavailable

        from . import extraction

        def fake(prompt, parts):
            data = parts[0][0] if parts else b''
            if data == b'broken':
                raise AIUnavailable('timeout')
            if data == b'patente':
                return {'documents': [{'index': 0, 'kind': 'patente', 'patente': {'activity': 'COMMERCE'}}],
                        'voice': {'activity_label': 'Épicerie alimentation générale'}}
            if data == b'audio':
                return {'documents': [], 'transcript': 'Bonjour', 'voice': {'credit_use': 'Acheter un frigo'}}
            return {'documents': [{'index': 0, 'kind': 'facture', 'amount': 10}], 'voice': {'activity_label': 'Commerce'}}

        calls = []
        files = [{'name': n, 'data': n.encode(), 'mime_type': 'image/png'} for n in ('patente', 'facture', 'broken')]
        with mock.patch.object(extraction, 'generate_json', fake):
            r = extraction.gemini_extract(files, {'data': b'audio', 'mime_type': 'audio/webm'}, '', '', lambda *a: calls.append(a))
        self.assertEqual([d['kind'] for d in r['documents']], ['patente', 'facture', 'autre'])
        self.assertEqual(r['voice']['activity_label'], 'Épicerie alimentation générale')
        self.assertEqual(r['voice']['credit_use'], 'Acheter un frigo')
        self.assertEqual(sorted(c[0] for c in calls if c[2]), [1, 2, 3, 4])

    def test_address_matching(self):
        self.assertTrue(same_address('12 Av. Habib Bourguiba, Sfax', '12 AVENUE HABIB BOURGUIBA SFAX'))
        self.assertFalse(same_address('12 Av. Habib Bourguiba, Sfax', '3 Rue de Marseille, Tunis'))

    def test_offline_demo_set_fills_every_pillar(self):
        files = [{'name': n, 'size': 1000} for n in ('cin.png', 'patente.jpg', 'steg.pdf', 'facture-grossiste.jpg', 'cahier-ventes.jpg')]
        r = offline_extract(files, {'data': b''}, 'Tissage de tapis', '', {'name': 'Sarah Ben Salah', 'region': 'Kairouan'})
        docs = [{'id': i, 'name': f['name'], 'extracted': d} for i, (f, d) in enumerate(zip(files, r['documents']))]
        g = analyse(docs, r['voice'], {})
        pillars = {n['pillar'] for n in g['nodes']}
        self.assertEqual(pillars, {'identity', 'suppliers', 'sales', 'fixed', 'credit'})
        self.assertIn('sales:margin', nodes(g))


@override_settings(JOBS_ASYNC=False, MEDIA_ROOT=TMP_MEDIA, GEMINI_API_KEY='',
                   REST_FRAMEWORK={**__import__('django.conf').conf.settings.REST_FRAMEWORK, 'DEFAULT_THROTTLE_CLASSES': []})
class LiveGraphTests(TestCase):
    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        shutil.rmtree(TMP_MEDIA, ignore_errors=True)

    def setUp(self):
        self.user = User.objects.create_user(username='55000111', phone='55000111', password='x', role='borrower',
                                             first_name='Amel', last_name='Test', activity='Épicerie', region='Gabès')
        self.c = APIClient()
        self.c.force_authenticate(self.user)

    def upload(self, *names):
        files = [SimpleUploadedFile(n, b'%PDF-1.4 ' + n.encode() * 30, content_type='application/pdf') for n in names]
        with self.captureOnCommitCallbacks(execute=True):
            res = self.c.post('/api/documents/batches/', {'files': files}, format='multipart')
        self.assertEqual(res.status_code, 202, res.content)

    def graph(self):
        return self.c.get('/api/profile/').data['activity_map']

    def find(self, node_id):
        return next((n for p in self.graph()['pillars'] for n in p['nodes'] if n['id'] == node_id), None)

    def test_reject_hides_node_and_confirm_turns_it_solid(self):
        self.upload('steg.pdf', 'facture.pdf', 'cahier.pdf')
        g = self.graph()
        self.assertTrue(g['pending'])
        self.assertIsNone(next(p for p in g['pillars'] if p['id'] == 'credit')['summary'], 'empty pillar shows its prompt')
        steg = self.find('fixed:steg')
        self.assertEqual(steg['status'], 'proposed')
        self.assertTrue(g['documents'][str(steg['sources'][0])]['url'])

        self.c.post(f"/api/profile/facts/{steg['fact_id']}/reject/")
        self.assertIsNone(self.find('fixed:steg'))
        sales = self.find('sales:monthly')
        self.c.post(f"/api/profile/facts/{sales['fact_id']}/confirm/")
        self.assertEqual(self.find('sales:monthly')['status'], 'confirmed')

        # A second upload re-reads everything: the decisions survive, the rejected node stays hidden.
        self.upload('patente.pdf')
        self.assertIsNone(self.find('fixed:steg'))
        self.assertEqual(self.find('sales:monthly')['status'], 'confirmed')
        self.assertIsNotNone(self.find('kyc:patente'))

    def test_lender_view_keeps_confirmed_only(self):
        from documents.graph import live_graph

        self.upload('facture.pdf', 'cahier.pdf')
        self.assertFalse(any(p['nodes'] for p in live_graph(self.user, confirmed_only=True)['pillars']))
        self.c.post('/api/profile/facts/all/confirm/')
        g = live_graph(self.user, confirmed_only=True)
        self.assertTrue(all(n['status'] in ('confirmed', 'verified', 'info') for p in g['pillars'] for n in p['nodes']))
        net = g['metrics']['net_month']
        sales, pct = round(g['metrics']['sales_month']['value']), round(g['metrics']['margin_rate']['value'] * 100)
        fixed = round(g['metrics'].get('fixed_month', {}).get('value', 0))
        self.assertEqual(net['value'], round(sales * pct / 100 - fixed), 'the surplus is what the shown formula gives')
        self.assertIn(f'× {pct} %', net['calc'])
        self.assertEqual(g['quality']['coverage']['label'], 'Partielle')
