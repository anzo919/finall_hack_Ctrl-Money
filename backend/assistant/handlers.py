"""The assistant's background job: one turn of the conversation (Gemini, or keywords offline)."""

import base64

from common.jobs import job_handler

from .models import AgentMessage
from .services import message_lang, run_turn, say
from .speech import path_for, synthesize
from .voice import transcribe

NOT_HEARD = 'Je n’ai pas compris le message vocal. Réessayez en parlant près du micro, ou écrivez votre message.'
NO_TRANSCRIPTION = 'Je ne peux pas écouter les messages vocaux pour le moment. Écrivez votre message, s’il vous plaît.'


def _transcribe(job, message) -> bool:
    """A spoken message: replace the placeholder with what was said. False when nothing was understood."""
    audio = job.payload.pop('audio', None)
    job.save(update_fields=['payload'])  # the recording is not kept
    text = transcribe(base64.b64decode(audio), job.payload.get('mime', '')) if audio else ''
    if not text:
        message.status = 'failed'
        message.save(update_fields=['status'])
        say(message.thread, NO_TRANSCRIPTION if text is None else NOT_HEARD)
        return False
    message.text = text
    message.payload['lang'] = message_lang(message.thread, text, message.payload.get('chip', 'fr'))
    message.save(update_fields=['text', 'payload'])
    return True


@job_handler('ASSISTANT_TURN')
def assistant_turn(job):
    message = AgentMessage.objects.select_related('thread__owner').get(id=job.subject_id)
    if message.status != 'pending':
        return
    if 'audio' in job.payload and not _transcribe(job, message):
        return
    try:
        run_turn(message)
    except Exception:
        message.status = 'failed'
        message.save(update_fields=['status'])
        say(message.thread, 'Je n’ai pas pu traiter ce message. Réessayez dans un instant.')
        raise


@job_handler('ASSISTANT_SPEECH')
def assistant_speech(job):
    """Reads a Tunisian text aloud with Gemini and keeps the WAV, named by the text's hash."""
    path = path_for(job.subject_id)
    if path.exists():
        return
    audio = synthesize(job.payload['text'])
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix('.part')
    tmp.write_bytes(audio)
    tmp.replace(path)
