"""
The assistant's voice in Tunisian. Browsers rarely have an Arabic voice (Windows offers none for
Tunisia), so the Tunisian text is read by a Gemini speech model in an ASSISTANT_SPEECH job, written
as a WAV file and played by the panel. Audio is cached by text: the robot's fixed sentences cost one
call ever, and replaying the demo is instant.
"""

from __future__ import annotations

import hashlib
import io
import logging
import re
import time
import wave
from pathlib import Path

from django.conf import settings

from common.ai import AIUnavailable, ai_available

logger = logging.getLogger(__name__)

MAX_CHARS = 600
VOICE = 'Kore'
PROMPT = 'Lis ce texte à voix haute en dialecte tunisien, sur un ton chaleureux et naturel, sans rien ajouter :\n'


class Speech:
    """The subject of a speech job: one text, named by its hash."""

    def __init__(self, key: str):
        self.pk = key


SENTENCE_END = re.compile(r'(?<=[.!?؟…:])\s+')


def sentences(text: str) -> list[str]:
    """The pieces the panel reads one after the other (same split as useVoice.js)."""
    return [p for p in (x.strip() for x in SENTENCE_END.split(text or '')) if p]


def key_for(text: str) -> str:
    return hashlib.sha256(f'{VOICE}|{text}'.encode()).hexdigest()[:32]


def valid_key(key: str) -> bool:
    return bool(re.fullmatch(r'[0-9a-f]{32}', key or ''))


def path_for(key: str) -> Path:
    if not valid_key(key):
        raise ValueError('invalid speech key')
    return Path(settings.MEDIA_ROOT) / 'assistant_speech' / f'{key}.wav'


def _rate(mime: str) -> int:
    return int(mime.split('rate=')[1].split(';')[0]) if 'rate=' in mime else 24000


def duration(audio: bytes) -> float:
    with wave.open(io.BytesIO(audio)) as w:
        return w.getnframes() / w.getframerate()


def plausible(audio: bytes, text: str) -> bool:
    """Tunisian is read at about 0.08 s a character. Some models (the lite one) add words of their
    own, which makes a short sentence last 7 seconds: such audio is refused."""
    spoken = len(text) + 5 * sum(c.isdigit() for c in text)  # a digit is read as a whole word
    return duration(audio) <= 1.5 + 0.15 * spoken


def _wav(pcm: bytes, rate: int) -> bytes:
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return out.getvalue()


# A model out of quota is skipped until Gemini says it can be retried: asking it again only adds
# a failed call before the one that answers.
_resting: dict[str, float] = {}


def _rest(model: str, exc: Exception) -> None:
    text = str(exc)
    if '429' not in text and 'RESOURCE_EXHAUSTED' not in text:
        return
    seconds = 60.0
    found = re.search(r"retry in ([0-9hms.]+)", text, re.I)
    if found:
        spec = found.group(1)
        h = re.search(r"(\d+)h", spec)
        m = re.search(r"(\d+)m(?!s)", spec)
        sec = re.search(r"([\d.]+)s", spec)
        seconds = (int(h.group(1)) * 3600 if h else 0) + (int(m.group(1)) * 60 if m else 0) + (float(sec.group(1)) if sec else 0) or 60.0
    _resting[model] = time.monotonic() + seconds


def synthesize(text: str) -> bytes:
    """WAV audio of `text` read in Tunisian. Raises AIUnavailable when no speech model answers."""
    if not ai_available():
        raise AIUnavailable('GEMINI_API_KEY is not set')
    from google import genai
    from google.genai import types

    client = genai.Client(api_key=settings.GEMINI_API_KEY, http_options=types.HttpOptions(api_version='v1beta'))
    config = types.GenerateContentConfig(
        response_modalities=['AUDIO'],
        speech_config=types.SpeechConfig(voice_config=types.VoiceConfig(
            prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=VOICE))),
    )
    last = None
    models = [m for m in settings.SPEECH_MODELS if _resting.get(m, 0) <= time.monotonic()]
    for model in models or settings.SPEECH_MODELS:
        try:
            response = client.models.generate_content(model=model, contents=PROMPT + text, config=config)
            for part in response.candidates[0].content.parts:
                data = getattr(part, 'inline_data', None)
                if data and data.data:
                    mime = data.mime_type or ''
                    audio = data.data if 'wav' in mime else _wav(data.data, _rate(mime))
                    if not plausible(audio, text):
                        raise ValueError('the audio is much longer than the text: the model said more')
                    return audio
            raise ValueError('no audio in the answer')
        except Exception as exc:  # noqa: BLE001 — the next model may answer
            logger.warning('Speech model %s failed: %s', model, exc)
            _rest(model, exc)
            last = exc
    raise AIUnavailable(f'No speech model answered: {last}')
