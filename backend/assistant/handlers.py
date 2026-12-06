"""The assistant's background job: one turn of the conversation (Gemini, or keywords offline)."""

from common.jobs import job_handler

from .models import AgentMessage
from .services import run_turn, say


@job_handler('ASSISTANT_TURN')
def assistant_turn(job):
    message = AgentMessage.objects.select_related('thread__owner').get(id=job.subject_id)
    if message.status != 'pending':
        return
    try:
        run_turn(message)
    except Exception:
        message.status = 'failed'
        message.save(update_fields=['status'])
        say(message.thread, 'Je n’ai pas pu traiter ce message. Réessayez dans un instant.')
        raise
