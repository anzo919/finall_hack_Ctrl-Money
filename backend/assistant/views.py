"""
The assistant's API. Borrowers only, and every query is scoped to the person's own thread.

Sending a message starts an ASSISTANT_TURN job and returns 202; the panel polls the light status
endpoint, then reloads the thread. Filling a card and confirming are the person's own moves: no AI.
"""

import base64
import re
import uuid

from django.db import IntegrityError, transaction
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.jobs import create_job, enqueue
from common.models import Job
from common.permissions import IsBorrower
from common.throttling import HeavyActionThrottle, ReadUserThrottle
from common.views import job_status_response

from django.http import FileResponse, Http404

from . import services, speech, voice
from .models import AgentMessage

MAX_TEXT = 1000


class ThreadView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request):
        return Response(services.bundle(request.user))


class MessagesView(APIView):
    permission_classes = [IsBorrower]
    throttle_classes = [HeavyActionThrottle]

    def post(self, request):
        text = str(request.data.get('text') or '').strip()
        if not text:
            return Response({'detail': 'Écrivez votre message.'}, status=400)
        if len(text) > MAX_TEXT:
            return Response({'detail': f'{MAX_TEXT} caractères au plus.'}, status=400)
        thread = services.current_thread(request.user)
        try:
            client_id = uuid.UUID(str(request.data['client_msg_id'])) if request.data.get('client_msg_id') else None
        except ValueError:
            return Response({'detail': 'Identifiant de message invalide.'}, status=400)
        if client_id:  # a retried send returns the first one
            same = thread.messages.filter(client_msg_id=client_id).first()
            if same:
                return Response({'message': services.message_public(same)}, status=202)
        try:
            with transaction.atomic():
                chip = request.data.get('lang') if request.data.get('lang') in ('fr', 'tn', 'en') else 'fr'
                lang = services.message_lang(thread, text, chip)  # answered in the language it is written in
                message = AgentMessage.objects.create(thread=thread, role='user', text=text, status='pending',
                                                      client_msg_id=client_id, payload={'lang': lang, 'chip': chip})
                enqueue(create_job(request.user, 'ASSISTANT_TURN', message))
        except IntegrityError:
            return Response({'detail': 'Message invalide.'}, status=400)
        return Response({'message': services.message_public(message)}, status=status.HTTP_202_ACCEPTED)


class VoiceMessageView(APIView):
    """A recording to transcribe on the server, for browsers that can't do it themselves."""

    permission_classes = [IsBorrower]
    throttle_classes = [HeavyActionThrottle]

    def post(self, request):
        audio = request.FILES.get('audio')
        if not audio or not (audio.content_type or '').startswith('audio/'):
            return Response({'detail': 'Enregistrement audio manquant.'}, status=400)
        if audio.size > voice.MAX_BYTES:
            return Response({'detail': 'Message vocal trop long.'}, status=400)
        lang = request.data.get('lang') if request.data.get('lang') in ('fr', 'tn', 'en') else 'fr'
        thread = services.current_thread(request.user)
        with transaction.atomic():
            message = AgentMessage.objects.create(thread=thread, role='user', text=voice.PLACEHOLDER, status='pending',
                                                  payload={'lang': lang, 'chip': lang, 'voice': True})
            data = base64.b64encode(audio.read()).decode()
            enqueue(create_job(request.user, 'ASSISTANT_TURN', message, {'audio': data, 'mime': audio.content_type}))
        return Response({'message': services.message_public(message)}, status=status.HTTP_202_ACCEPTED)


class SpeechView(APIView):
    """Tunisian text to read aloud: 200 when its audio exists, else 202 and an ASSISTANT_SPEECH job."""

    permission_classes = [IsBorrower]
    throttle_classes = [ReadUserThrottle]

    def post(self, request):
        # « 50 000 » comes with a narrow no-break space (kept in order on screen): the same audio as with a space
        text = re.sub(r'[  ]', ' ', str(request.data.get('text') or '')).strip()
        if not text or len(text) > speech.MAX_CHARS:
            return Response({'detail': 'Texte à lire invalide.'}, status=400)
        key = speech.key_for(text)
        if speech.path_for(key).exists():
            return Response({'key': key, 'state': 'SUCCEEDED'})
        running = Job.objects.filter(kind='ASSISTANT_SPEECH', subject_type='Speech', subject_id=key,
                                     state__in=('QUEUED', 'RUNNING')).exists()
        if not running:
            with transaction.atomic():
                enqueue(create_job(request.user, 'ASSISTANT_SPEECH', speech.Speech(key), {'text': text}))
        return Response({'key': key, 'state': 'QUEUED'}, status=status.HTTP_202_ACCEPTED)


class SpeechStatusView(APIView):
    permission_classes = [IsBorrower]
    throttle_classes = [ReadUserThrottle]

    def get(self, request, key):
        if not speech.valid_key(key):
            raise Http404
        if speech.path_for(key).exists():
            return Response({'state': 'SUCCEEDED', 'progress': 100, 'error': '', 'can_retry': False})
        job = Job.objects.filter(kind='ASSISTANT_SPEECH', subject_type='Speech', subject_id=key).order_by('-created_at').first()
        return job_status_response(job)


class SpeechAudioView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request, key):
        if not speech.valid_key(key) or not speech.path_for(key).exists():
            raise Http404
        path = speech.path_for(key)
        return FileResponse(open(path, 'rb'), content_type='audio/wav')


class MessageStatusView(APIView):
    permission_classes = [IsBorrower]
    throttle_classes = [ReadUserThrottle]

    def get(self, request, message_id):
        job = Job.objects.filter(owner=request.user, kind='ASSISTANT_TURN', subject_type='AgentMessage',
                                 subject_id=str(message_id)).order_by('-created_at').first()
        return job_status_response(job)


class _ActionView(APIView):
    permission_classes = [IsBorrower]

    def post(self, request, action_id):
        self.act(request, action_id)
        return Response(services.bundle(request.user))


class ActionAnswerView(_ActionView):
    def act(self, request, action_id):
        chip = request.data.get('lang') if request.data.get('lang') in ('fr', 'tn', 'en') else ''
        services.fill(request.user, action_id, request.data.get('values') or {}, chip)


class ActionConfirmView(_ActionView):
    def act(self, request, action_id):
        services.confirm(request.user, action_id)


class ActionCancelView(_ActionView):
    def act(self, request, action_id):
        services.cancel(request.user, action_id)


class ResetView(_ActionView):
    def post(self, request):
        services.reset(request.user)
        return Response(services.bundle(request.user))
