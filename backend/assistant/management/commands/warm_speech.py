"""
Prepares the assistant's Tunisian voice ahead of time: every fixed sentence of its replies and of the
robot's narration (from the frontend dictionary, frontend/src/lib/i18n/tn.js) is read once by Gemini
and cached, so the panel plays it at once instead of waiting a few seconds.

    manage.py warm_speech            # what is missing, at a pace the free quota accepts
    manage.py warm_speech --dry-run  # only count
"""

import re
import time
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from common.ai import AIUnavailable

from ...speech import key_for, path_for, plausible, sentences, synthesize

ENTRY = re.compile(r"^\s+'([^']*)':\s*'([^']*)',?\s*$")
ROBOT = re.compile(r'^(J’|Je |À vous|Voici|Bienvenue|Votre |Mon profil|Liez|Décrivez|Et vos|Ajoutez|Tout est|Merci)')


def assistant_lines(source: Path) -> list[str]:
    """Tunisian replies and narration: the dictionary from its assistant section, sentences only."""
    text = source.read_text(encoding='utf-8')
    start = text.index('// ---------- Assistant and robot')
    end = text.index('\n}\n', start)
    out = []
    for line in text[start:end].splitlines():
        m = ENTRY.match(line)
        if not m:
            continue
        fr, tn = m.group(1), m.group(2)
        if re.search(r'[.!?…]$', fr) or ROBOT.match(fr):
            out.extend(sentences(tn))
    return list(dict.fromkeys(out))


class Command(BaseCommand):
    help = 'Reads the assistant’s fixed Tunisian sentences with Gemini once, so they play without waiting.'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true')
        parser.add_argument('--pause', type=float, default=6.5, help='seconds between calls (free quota: ~10 a minute)')

    def handle(self, *args, dry_run=False, pause=6.5, **options):
        source = Path(settings.BASE_DIR).parent / 'frontend' / 'src' / 'lib' / 'i18n' / 'tn.js'
        lines = assistant_lines(source)

        def ready(t):  # read before, and not padded with words of the model's own
            path = path_for(key_for(t))
            return path.exists() and plausible(path.read_bytes(), t)

        missing = [t for t in lines if not ready(t)]
        self.stdout.write(f'{len(lines)} sentences, {len(missing)} to read')
        if dry_run:
            return
        done = 0
        for i, text in enumerate(missing, 1):
            try:
                audio = synthesize(text)
            except AIUnavailable as exc:
                if '429' in str(exc) or 'RESOURCE_EXHAUSTED' in str(exc) or 'not set' in str(exc):
                    self.stdout.write(self.style.WARNING(f'Stopped after {done}: {str(exc)[:120]}'))
                    return
                self.stdout.write(self.style.WARNING(f'{i}/{len(missing)} skipped: {text[:50]} ({str(exc)[:80]})'))
                continue
            path = path_for(key_for(text))
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(audio)
            done += 1
            self.stdout.write(f'{i}/{len(missing)} {text[:50]}')
            time.sleep(pause)
        self.stdout.write(self.style.SUCCESS(f'{done} sentences ready'))
