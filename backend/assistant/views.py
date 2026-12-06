"""
The assistant's API. Borrowers only, and every query is scoped to the person's own thread.

Sending a message starts an ASSISTANT_TURN job and returns 202; the panel polls the light status
endpoint, then reloads the thread. Filling a card and confirming are the person's own moves: no AI.
"""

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

from . import services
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
                lang = request.data.get('lang') if request.data.get('lang') in ('fr', 'tn', 'en') else 'fr'
                message = AgentMessage.objects.create(thread=thread, role='user', text=text, status='pending',
                                                      client_msg_id=client_id, payload={'lang': lang})
                enqueue(create_job(request.user, 'ASSISTANT_TURN', message))
        except IntegrityError:
            return Response({'detail': 'Message invalide.'}, status=400)
        return Response({'message': services.message_public(message)}, status=status.HTTP_202_ACCEPTED)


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
        services.fill(request.user, action_id, request.data.get('values') or {})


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
