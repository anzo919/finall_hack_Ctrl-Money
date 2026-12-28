"""
The assistant understands French, English and Tunisian dialect (Arabic script or Latin « 3arbizi »).

`normalize` turns a message into plain French words that the keyword reader (brain.py) and the value
checks (tools.py) already know: « n7eb kridi b 4000 dinar 3la 18 chhar » → « je veux credit b 4000
dinars sur 18 mois ». It is only used to *read* the message: a free-text answer (a project, a credit
purpose) is kept exactly as the person said it.
"""

from __future__ import annotations

import re

DIGITS = str.maketrans('٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')

# Tunisian numbers as words, as speech recognition may write them. Longer words first.
AR_NUMBERS = [
    ('اربعة و عشرين', '24'), ('أربعة و عشرين', '24'), ('اربعة وعشرين', '24'), ('أربعة وعشرين', '24'),
    ('ستة و ثلاثين', '36'), ('ستة وثلاثين', '36'), ('ثمنية و اربعين', '48'), ('ثمانية وأربعين', '48'),
    ('ثمنطاش', '18'), ('ثمانطاش', '18'), ('ثمانية عشر', '18'), ('اثناش', '12'), ('اثنا عشر', '12'), ('إثناش', '12'),
    ('خمسطاش', '15'), ('خمسة عشر', '15'), ('عشرين', '20'), ('ثلاثين', '30'), ('تلاثين', '30'), ('ستين', '60'),
    ('واحد', '1'), ('زوز', '2'), ('اثنين', '2'), ('ثلاثة', '3'), ('تلاثة', '3'), ('أربعة', '4'), ('اربعة', '4'),
    ('خمسة', '5'), ('ستة', '6'), ('سبعة', '7'), ('ثمنية', '8'), ('ثمانية', '8'), ('تسعة', '9'), ('عشرة', '10'),
]

# Arabic script → French words. Applied on the raw text (the keyword reader drops non-Latin letters).
AR = [
    (r'شهرين', ' 2 mois '), (r'عامين|سنتين', ' 2 ans '), (r'ألفين|الفين', ' 2 mille '),
    # before « ضامن », which « التضامن » contains
    (r'صندوق التضامن|التضامن|تضامني|تضامن', ' fonds solidaire '),
    (r'وين وصل\S*|شنوة صار|شنو صار|آش صار|اش صار', ' ou en est '),
    (r'مطلبي|طلبي|الطلب متاعي|المطلب متاعي', ' ma demande '),
    (r'نحب\S*|حاب\S*|نحبّ|بغيت|نبغي|أريد|اريد', ' je veux '),
    (r'تنجم\S*|نجم\S*|ممكن', ' peux tu '),
    (r'كريدي|كرادي|قرض|سلفة|تسبقة|تمويل', ' credit '),
    (r'مطلب|طلب', ' demande '),
    (r'أشهر|اشهر|شهور|شهر', ' mois '), (r'سنوات|سنين|أعوام|اعوام|سنة|عام', ' ans '),
    (r'آلاف|الاف|ألاف|ألف|الف', ' mille '), (r'دنانير|دينار|مليم', ' dinars '),
    (r'الضامن|ضامن|ضمان|كفيل|قارون', ' garant '),
    (r'حساب بنكي|البنكة|بنكة|البنك|بنك|بانكة', ' banque '),
    (r'قداش|قدّاش|قدش|كم', ' combien '),
    (r'رصيد|فلوسي|الصولد|صولد', ' solde '), (r'كاشي|كاشى|كاشيه', ' kashy '),
    (r'السكور|سكور|النقاط|نقاط|نقطة', ' score '), (r'نزيد|نحسن|نحسّن|نطلّع|نطلع|نرفع', ' ameliorer '),
    (r'مشروعي|المشروع|مشروع', ' projet '),
    (r'بطّل|بطل|ألغي|الغي|إلغاء|الغاء|لا شكرا|لا يعيشك', ' annule '),
    (r'نتبرع|تبرع', ' don '), (r'مجموعة|جماعة|المجموعة', ' groupe '),
    (r'وثائق|فواتير|فاتورة|الأوراق|الاوراق|ورق', ' document '),
    (r'بطاقة التعريف|بطاقة تعريف|الكارط|كارط', ' cin '),
    (r'كيفاش|كيفّاش|كيف', ' comment '), (r'شنوة|شنوا|شنو|اشنوة|شنية', ' quel '), (r'وقتاش', ' quand '),
    (r'علاش', ' pourquoi '), (r'وين', ' ou '),
    (r'على|عل', ' sur '),
    (r'إندا|اندا|أندا', ' enda '), (r'تيسير', ' taysir '), (r'أدفانس|ادفانس|أدفنس|ادفنس', ' advans '),
    (r'التجاري|تجاري', ' attijari '), (r'بيات', ' biat '), (r'الأمان|امان|أمان', ' amen '),
    (r'البريد|بوسطة|البوسطة', ' la poste '),
    (r'نعم|إيه|ايه|اي|أي', ' oui '),
    (r'؟', '?'), (r'،', ','),
]

# English and Tunisian in Latin letters → French words. Applied on lower-case text, whole words only.
LATIN = [
    # English
    (r"i want|i would like|i'd like|i wanna|i need", 'je veux'),
    (r'can you|could you|help me|please help', 'peux tu'),
    (r'where is my|where are my|status of my|track my', 'ou en est ma'),
    (r'my request|my application|my loan', 'ma demande'),
    (r'how much', 'combien'), (r'how', 'comment'), (r'what', 'quel'), (r'when', 'quand'), (r'why', 'pourquoi'),
    (r'loans?|borrow|financing', 'credit'), (r'months?', 'mois'), (r'years?', 'ans'), (r'thousand', 'mille'),
    (r'guarantors?|cosigners?|co-signers?', 'garant'), (r'bank account|bank', 'banque'),
    (r'balance|wallet', 'solde'), (r'improve|raise|increase', 'ameliorer'), (r'lenders?|offers?', 'offre'),
    (r'project|business plan', 'projet'), (r'cancel|never mind|forget it', 'annule'),
    (r'donate|donation', 'don'), (r'group', 'groupe'), (r'documents?|invoices?|receipts?', 'document'),
    (r'id card|identity card|identity', 'identite'), (r'solidarity fund|solidarity', 'fonds solidaire'),
    (r'request|apply', 'demande'), (r'for', 'pour'), (r'over', 'sur'), (r'yes', 'oui'),
    # Tunisian (3arbizi)
    (r'win wsel\w*|win wsol\w*|chnowa sar|chnoua sar|ach sar', 'ou en est'),
    (r'talbi|talabi|demandti|demande mte3i', 'ma demande'),
    (r'n7eb\w*|nheb\w*|n7ib\w*|nhib\w*|nebghi|7ab|hab', 'je veux'),
    (r'tnajem\w*|tnajjem\w*|tnejem\w*|najem\w*|nejem\w*|mmkn|momken', 'peux tu'),
    (r'kridi|kredi|credi|9ardh|qardh|9ard|sel3a|tasbi9a', 'credit'),
    (r'chhar|chhor|chhour|ach-hor|ashhor|shhar|shhor|chhoura', 'mois'), (r'chahrin|chhrin', '2 mois'),
    (r'3amin|sntin', '2 ans'), (r'3am|3wem|sna|snin|snine', 'ans'), (r'alfin|elfin', '2 mille'),
    (r'alf|elf|alef|alaf|alef', 'mille'), (r'dinarat|dinar|flous', 'dinars'),
    (r'dhamen|dhamin|dhamenn|kafil|kfil|9aroun', 'garant'), (r'banka|el bank|lbank', 'banque'),
    (r'9adeh|qadeh|9addech|9adech|9adach|9addeh|kadeh', 'combien'), (r'flousi|solde mte3i|soldi', 'solde'),
    (r'skor|noqat|nou9at|n9at', 'score'), (r'nzid|nzid\w*|t7assen|n7assen|nkabbar|ntalla3', 'ameliorer'),
    (r'machrou3\w*|mashrou3\w*|machrou\w*', 'projet'),
    (r'batel|battel|batal|5alli|khalli|le merci|la merci|la chokran|le chokran|la ya3tik', 'annule'),
    (r'tabarro3|tbarra3|nitbarra3', 'don'), (r'jma3a|mjmou3a|majmou3a', 'groupe'),
    (r'wra9|wraq|fatoura\w*|factoura\w*|fatour\w*', 'document'), (r'carta|karta|bita9a|bta9a', 'cin'),
    (r'kifech|kifach|kifeh|kifah|kif', 'comment'), (r'chnowa|chnoua|chnou|chnia|chniya|chneya|ech', 'quel'),
    (r'wa9tech|waqtech|wa9teh', 'quand'), (r'3lech|alech|3leh', 'pourquoi'),
    (r'3la|ala', 'sur'), (r'tadhamon|tadamon|tadhamoni', 'fonds solidaire'),
    (r'ey|eyh|ih|iyeh|iyya|na3m', 'oui'),
]
LATIN_RE = [(re.compile(rf'(?<![\w-])(?:{p})(?![\w-])', re.IGNORECASE), f' {r} ') for p, r in LATIN]
SHORT_AR = {r'قداش|قدّاش|قدش|كم', r'على|عل', r'نعم|إيه|ايه|اي|أي', r'وين', r'كيفاش|كيفّاش|كيف', r'وثائق|فواتير|فاتورة|الأوراق|الاوراق|ورق',
            r'سنوات|سنين|أعوام|اعوام|سنة|عام', r'تنجم\S*|نجم\S*|ممكن', r'مطلب|طلب'}
# Short words get word edges, so « كم » does not fire inside another word
AR_RE = [(re.compile(rf'(?<!\w)(?:{p})(?!\w)' if p in SHORT_AR else p), r) for p, r in AR]
NUMBER_UNIT = re.compile(r'^\d+(?:[.,]\d+)?(?:k|dt|tnd|dinars?|mille|mois|ans?|m)?$')
LEET = str.maketrans({'2': 'a', '3': 'a', '5': 'kh', '7': 'h', '8': 'gh', '9': 'q'})


def normalize(text: str) -> str:
    """A message in French, English or Tunisian, as French keywords and Western digits."""
    t = str(text or '').translate(DIGITS)
    for word, number in AR_NUMBERS:
        t = t.replace(word, f' {number} ')
    for pattern, repl in AR_RE:
        t = pattern.sub(repl, t)
    t = t.replace('’', "'")
    for pattern, repl in LATIN_RE:
        t = pattern.sub(repl, t)
    # « n7eb » left over: digits inside a word are letters in 3arbizi, not numbers (« 4000dt » stays a number)
    words = [w if NUMBER_UNIT.match(w) or not (re.search(r'\d', w) and re.search(r'[a-z]', w, re.I)) else w.translate(LEET)
             for w in t.split()]
    return ' '.join(words)


# ---------- Which language a message is written in ----------

ARABIC_SCRIPT = re.compile(r'[؀-ۿ]')
EN_WORDS = {
    'hello', 'hi', 'hey', 'good', 'morning', 'evening', 'i', "i'm", 'im', 'want', 'would', 'like', 'need', 'loan', 'loans',
    'borrow', 'my', 'the', 'please', 'how', 'what', 'where', 'when', 'why', 'is', 'are', 'can', 'could', 'you', 'help',
    'bank', 'guarantor', 'request', 'application', 'apply', 'thanks', 'thank', 'yes', 'no', 'month', 'months', 'year',
    'years', 'to', 'an', 'me', 'improve', 'check', 'balance', 'wallet', 'cancel', 'with', 'about', 'and', 'of', 'it',
    'do', 'does', 'project', 'business', 'status', 'okay', 'ok', 'sure', 'thousand', 'dollars', 'fund', 'solidarity',
}
FR_WORDS = {
    'bonjour', 'bonsoir', 'salut', 'merci', 'je', 'veux', 'voudrais', 'un', 'une', 'de', 'du', 'des', 'mon', 'ma', 'mes',
    'le', 'la', 'les', 'est', 'sur', 'pour', 'avec', 'chez', 'mois', 'ans', 'oui', 'non', 'comment', 'quel', 'quelle',
    'où', 'ou', 'en', 'et', 'mais', 'demande', 'garant', 'banque', 'projet', 'améliorer', 'ameliorer', 'annuler',
    'solde', 'fonds', 'vous', 'pouvez', 'peux', 'mille', 'dinars', "j'ai", 'j’ai', 'c’est', "c'est", 'avoir', 'faire',
}
TN_LATIN = {
    'aslema', 'asslema', 'ahla', 'n7eb', 'nheb', 'nhib', 'n7ib', 'kridi', 'kredi', 'chhar', 'chhor', '3la', 'win', 'wsel',
    'talbi', 'chnowa', 'chnoua', 'barcha', 'ya3tik', 'ya3tek', 'sa7a', 'saha', '5alli', 'khalli', 'bech', 'besh', 'najem',
    'nejem', 'mta3i', 'mte3i', 'famma', 'fama', 'chkoun', 'kifech', 'kifach', 'labes', 'lbes', 'behi', 'mrigl', 'dinar',
    'flous', 'dhamen', '9adeh', 'qadeh', 'machrou3', 'el', 'ena', 'inti', 'enti', 'chniya', 'ey', 'eyh', 'la', 'yezzi',
}
_WORD = re.compile(r"[a-zà-ÿ0-9’']+")


def detect_language(text: str, fallback: str = 'fr') -> str:
    """'tn', 'en' or 'fr' for a message; `fallback` when it gives no sign (a number, a name)."""
    if ARABIC_SCRIPT.search(text or ''):
        return 'tn'
    words = _WORD.findall((text or '').lower())
    tn = sum(w in TN_LATIN or bool(re.search(r'[a-z][2357985][a-z]|^[357985][a-z]{2}', w)) for w in words)
    en = sum(w in EN_WORDS for w in words)
    fr = sum(w in FR_WORDS for w in words)
    best = max(tn, en, fr)
    if best == 0:
        return fallback
    if tn == best and tn > 0 and tn >= en:
        # « la » and « el » are French and Tunisian: Tunisian wins only with a clearly Tunisian word
        strong = sum(w in TN_LATIN - {'la', 'el', 'ey', 'win', 'dinar'} or bool(re.search(r'[a-z][2357985][a-z]', w)) for w in words)
        if strong or tn > fr:
            return 'tn'
    if en == best and en > fr:
        return 'en'
    if fr == best and fr > en:
        return 'fr'
    return fallback
