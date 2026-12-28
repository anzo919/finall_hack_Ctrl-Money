"""
Spoken messages when the browser can't transcribe them itself (no Web Speech API, or its service
refuses: Firefox, Brave, some networks). The recording is transcribed by Gemini's light models
(settings.TRANSCRIBE_MODELS, their own quotas) inside the
ASSISTANT_TURN job, then read like a typed message. Without Gemini there is no transcript.
"""

from django.conf import settings

from common.ai import AIUnavailable, generate_json

MAX_BYTES = 2 * 1024 * 1024
PLACEHOLDER = '🎤 Message vocal'

PROMPT = """Transcris fidèlement ce message vocal adressé à l'assistant d'une application de microfinance
tunisienne. La personne parle français, anglais ou dialecte tunisien (derja), parfois en mélangeant.
Écris exactement ce qui est dit, dans la langue parlée : le français et l'anglais en lettres latines,
le tunisien en écriture arabe. Écris les nombres en chiffres (« 3000 », « 18 mois »). N'ajoute rien,
ne réponds pas à la personne.
Réponds uniquement en JSON : {"text": "la transcription"} ; une chaîne vide si rien n'est audible."""


def transcribe(data: bytes, mime: str) -> str | None:
    """The words of a recording; '' when nothing was understood; None when Gemini is unavailable (no key, quota)."""
    try:
        out = generate_json(PROMPT, [(data, (mime or 'audio/webm').split(';')[0])], models=settings.TRANSCRIBE_MODELS, timeout=20)
    except AIUnavailable:
        return None
    text = out.get('text') if isinstance(out, dict) else ''
    return str(text or '').strip()[:1000]
