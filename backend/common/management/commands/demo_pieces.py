"""
Draw the demo pieces for one borrower: CIN, patente, STEG bill, supplier invoice, a handwritten
sales page and a CCP statement. Every figure comes from the offline extractor, so the pictures
and the activity graph agree when the demo runs without Gemini. Each piece is stamped SPÉCIMEN.

    python manage.py demo_pieces --phone 22111222 --out ../demo/pieces
"""

from __future__ import annotations

from pathlib import Path

from django.core.management.base import BaseCommand
from PIL import Image, ImageDraw, ImageFont

from accounts.models import User
from documents.extraction import offline_extract
from documents.insights import fdate

FILES = ['cin.png', 'patente.png', 'steg.png', 'facture-grossiste.png', 'cahier-ventes.png', 'releve-ccp.png']
FONT_DIRS = [Path('C:/Windows/Fonts'), Path('/usr/share/fonts/truetype/dejavu'), Path('/Library/Fonts')]


def font(names, size):
    for d in FONT_DIRS:
        for n in names:
            if (d / n).exists():
                return ImageFont.truetype(str(d / n), size)
    return ImageFont.load_default(size=size)


SANS = lambda s: font(['arial.ttf', 'DejaVuSans.ttf', 'Arial.ttf'], s)  # noqa: E731
BOLD = lambda s: font(['arialbd.ttf', 'DejaVuSans-Bold.ttf', 'Arial Bold.ttf'], s)  # noqa: E731
HAND = lambda s: font(['segoepr.ttf', 'DejaVuSans-Oblique.ttf'], s)  # noqa: E731


def paper(w=900, h=1200, color='white'):
    img = Image.new('RGB', (w, h), color)
    return img, ImageDraw.Draw(img)


def stamp(img):
    layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    d.text((img.width / 2, img.height / 2), 'SPÉCIMEN — DÉMO', font=BOLD(int(img.width / 12)), fill=(200, 40, 40, 60), anchor='mm')
    layer = layer.rotate(28, center=(img.width / 2, img.height / 2))
    return Image.alpha_composite(img.convert('RGBA'), layer).convert('RGB')


def header(d, title, sub, color=(36, 90, 50)):
    d.rectangle((0, 0, 900, 120), fill=color)
    d.text((40, 30), title, font=BOLD(40), fill='white')
    d.text((40, 80), sub, font=SANS(22), fill=(230, 240, 230))


def rows(d, y, pairs, x=40):
    for k, v in pairs:
        d.text((x, y), k, font=SANS(24), fill=(100, 110, 100))
        d.text((x + 300, y), str(v), font=BOLD(24), fill=(20, 30, 20))
        y += 46
    return y


def table(d, y, cols, lines, total=None):
    xs = [40, 430, 560, 700]
    d.rectangle((30, y - 8, 870, y + 34), fill=(238, 242, 236))
    for x, c in zip(xs, cols):
        d.text((x, y), c, font=BOLD(22), fill=(30, 40, 30))
    y += 52
    for line in lines:
        for x, c in zip(xs, line):
            d.text((x, y), str(c), font=SANS(22), fill=(30, 40, 30))
        y += 40
    if total:
        d.line((30, y, 870, y), fill=(120, 130, 120), width=2)
        d.text((560, y + 14), total[0], font=BOLD(24), fill=(30, 40, 30))
        d.text((700, y + 14), total[1], font=BOLD(24), fill=(30, 40, 30))
        y += 60
    return y


class Command(BaseCommand):
    help = 'Draw demo pieces (SPÉCIMEN) whose figures match the offline extractor for one borrower.'

    def add_arguments(self, parser):
        parser.add_argument('--phone', default='22111222')
        parser.add_argument('--out', default='../demo/pieces')

    def handle(self, phone, out, **_):
        user = User.objects.get(phone=phone)
        out = Path(out)
        out.mkdir(parents=True, exist_ok=True)
        r = offline_extract([{'name': n, 'size': 0} for n in FILES], None, user.activity, '',
                            {'name': user.display_name, 'region': user.region})
        draw = {'cin': self.cin, 'patente': self.patente, 'utilite': self.utility, 'facture': self.invoice,
                'ventes': self.sales, 'ccp': self.ccp}
        for name, e in zip(FILES, r['documents']):
            img = stamp(draw[e['kind']](e))
            img.save(out / name, optimize=True)
            self.stdout.write(f'{out / name}')

    def cin(self, e):
        img, d = paper(1000, 640, (226, 236, 228))
        d.rounded_rectangle((20, 20, 980, 620), 30, outline=(60, 110, 80), width=4)
        d.text((500, 70), 'RÉPUBLIQUE — CARTE D’IDENTITÉ (SPÉCIMEN)', font=BOLD(30), fill=(40, 80, 55), anchor='mm')
        d.rectangle((60, 130, 320, 460), fill=(190, 205, 195))
        d.text((190, 295), 'PHOTO', font=BOLD(30), fill=(120, 140, 125), anchor='mm')
        y = 150
        for k, v in [('Nom et prénom', e['holder']), ('Adresse', e['address']), ('Délivrée le', fdate(e['date'])), ('N°', '•••• ••••')]:
            d.text((370, y), k, font=SANS(24), fill=(80, 100, 85))
            d.text((370, y + 30), v, font=BOLD(26), fill=(20, 30, 20))
            y += 95
        return img

    def patente(self, e):
        img, d = paper()
        header(d, 'Patente', 'Recette des finances — certificat (spécimen)')
        p = e['patente']
        rows(d, 180, [('Titulaire', e['holder']), ('Activité', p['activity']), ('Adresse', e['address']), ('Patente N°', p['number']),
                      ('En activité depuis', fdate(p['since']))])
        return img

    def utility(self, e):
        img, d = paper()
        header(d, 'STEG — Facture d’électricité et de gaz', 'Facture bimestrielle (spécimen)', (20, 70, 140))
        y = rows(d, 170, [('Abonné', e['holder']), ('Adresse', e['address']),
                          ('Période', f"{fdate(e['period_start'])} → {fdate(e['period_end'])}"), ('Consommation', e['consumption'])])
        y = table(d, y + 30, ['Détail', '', '', 'Montant'],
                  [['Énergie consommée', '', '', f"{e['amount'] * 0.82:.3f}"], ['Redevances et taxes', '', '', f"{e['amount'] * 0.18:.3f}"]],
                  ('Total TND', f"{e['amount']:.3f}"))
        d.text((40, y + 20), 'Arriérés / impayés : 0,000 TND', font=BOLD(26), fill=(20, 110, 50))
        d.text((40, y + 70), f"Date limite de paiement : {fdate(e['date'])}", font=SANS(22), fill=(80, 90, 80))
        return img

    def invoice(self, e):
        img, d = paper()
        header(d, e['counterparty'], 'Facture (spécimen)', (150, 100, 20))
        y = rows(d, 170, [('Client', e['holder']), ('Date', fdate(e['date']))])
        table(d, y + 30, ['Article', 'Qté', 'P.U.', 'Total'],
              [[i['name'], f"{i['qty']:.0f} {i['unit']}", f"{i['unit_price']:.2f}", f"{i['total']:.2f}"] for i in e['items']],
              ('Total TND', f"{e['amount']:.2f}"))
        return img

    def sales(self, e):
        img, d = paper(900, 1200, (252, 248, 232))
        for y in range(160, 1200, 56):
            d.line((0, y, 900, y), fill=(170, 200, 230), width=2)
        d.line((110, 0, 110, 1200), fill=(230, 140, 140), width=3)
        hand, y = HAND(34), 110
        d.text((130, y), f"Ventes du {fdate(e['date'])}", font=HAND(40), fill=(30, 50, 120))
        y = 165
        for s in e['sales']:
            d.text((130, y), f"{s['label']}  {s['qty']:.0f} × {s['unit_price']:g}", font=hand, fill=(30, 50, 120))
            d.text((720, y), f"{s['amount']:g}", font=hand, fill=(30, 50, 120))
            y += 56
        d.text((130, y + 56), 'Total', font=HAND(38), fill=(30, 50, 120))
        d.text((720, y + 56), f"{e['amount']:g} DT", font=HAND(38), fill=(30, 50, 120))
        return img

    def ccp(self, e):
        img, d = paper()
        header(d, 'La Poste — Relevé de compte CCP', 'Relevé (spécimen)', (230, 170, 20))
        a = e['account']
        rows(d, 170, [('Titulaire', e['holder']), ('Adresse', e['address']), ('Compte', f"•••• {a['number']}"),
                      ('Ouvert le', fdate(a['since'])), ('Versements reçus', f"{a['credits']:.0f}"), ('Solde', f"{a['balance']:.3f} TND")])
        return img
