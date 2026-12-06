from django.db import connection
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .ai import ai_available
from .models import Notification


@api_view(['GET'])
@permission_classes([AllowAny])
@throttle_classes([])
def health(request):
    with connection.cursor() as cur:
        cur.execute('SELECT 1')
    return Response({'ok': True, 'engine': connection.vendor, 'queue': 'thread', 'ai': 'gemini' if ai_available() else 'offline'})


def job_status_response(job):
    return Response(job.public() if job else {'state': 'NONE', 'progress': 0, 'error': '', 'can_retry': False})


class NotificationsView(APIView):
    """The bell: the latest notifications of the signed-in person. Light enough to poll."""

    def get(self, request):
        qs = Notification.objects.filter(user=request.user)
        return Response({
            'unread': qs.filter(read_at__isnull=True).count(),
            'items': [n.public() for n in qs[:20]],
        })


class NotificationsReadView(APIView):
    """Mark one notification (`id`) or all of them as read."""

    def post(self, request):
        qs = Notification.objects.filter(user=request.user, read_at__isnull=True)
        if request.data.get('id'):
            qs = qs.filter(pk=request.data['id'])
        updated = qs.update(read_at=timezone.now())
        return Response({'read': updated})
