"""
Gemini access, adapted from Optiflows claims/services.py and claims/liability/llm.py.

generate_json() asks for one JSON answer. The primary model and the fallback each get
their own time budget, and the call raises AIUnavailable when no model answers, so the
caller can switch to the offline extractor.

Rule kept from Optiflows: the model extracts facts. Code decides (here: the trust score).
"""

from __future__ import annotations

import json
import logging
import re
import threading

from django.conf import settings

logger = logging.getLogger(__name__)


class AIUnavailable(RuntimeError):
    pass


def ai_available() -> bool:
    return bool(getattr(settings, 'GEMINI_API_KEY', ''))


def _client():
    try:
        from google import genai
    except ImportError as exc:  # pragma: no cover
        raise AIUnavailable('google-genai is not installed') from exc
    return genai.Client(api_key=settings.GEMINI_API_KEY)


def _part(data: bytes, mime_type: str):
    from google.genai import types

    return types.Part.from_bytes(data=data, mime_type=mime_type)


def _response_text(response) -> str:
    if getattr(response, 'text', None):
        return response.text.strip()
    texts = []
    for candidate in getattr(response, 'candidates', None) or []:
        for part in getattr(getattr(candidate, 'content', None), 'parts', None) or []:
            if getattr(part, 'text', None):
                texts.append(part.text)
    return '\n'.join(texts).strip()


def parse_json(text: str):
    text = text.strip()
    fenced = re.search(r'```(?:json)?\s*(.*?)```', text, re.S)
    if fenced:
        text = fenced.group(1).strip()
    start = min([i for i in (text.find('{'), text.find('[')) if i >= 0], default=-1)
    if start > 0:
        text = text[start:]
    return json.loads(text)


def _call(client, model, contents, timeout):
    box = {}

    def run():
        try:
            box['text'] = _response_text(client.models.generate_content(model=model, contents=contents))
        except Exception as exc:  # noqa: BLE001 — the fallback may still answer
            box['error'] = exc

    worker = threading.Thread(target=run, daemon=True)
    worker.start()
    worker.join(timeout)
    if worker.is_alive():
        raise TimeoutError(f'{model} did not answer in {timeout}s')
    if 'error' in box:
        raise box['error']
    return box.get('text', '')


def generate_json(prompt: str, files=(), models=None, timeout=None):
    """
    files: iterable of (bytes, mime_type). Returns the parsed JSON object.
    models: the models to try in order (default: GEMINI_MODEL, then FALLBACK_MODEL).
    Raises AIUnavailable when no key is configured or every model fails.
    """
    if not ai_available():
        raise AIUnavailable('GEMINI_API_KEY is not set')

    client = _client()
    contents = [prompt] + [_part(data, mime) for data, mime in files]
    models = models or [settings.GEMINI_MODEL] + ([settings.FALLBACK_MODEL] if settings.FALLBACK_MODEL else [])
    last = None
    for model in dict.fromkeys(m for m in models if m):
        try:
            return parse_json(_call(client, model, contents, timeout or settings.AI_TIMEOUT_SECONDS))
        except Exception as exc:  # noqa: BLE001
            logger.warning('AI model %s failed: %s', model, exc)
            last = exc
    raise AIUnavailable(f'All models failed: {last}')
