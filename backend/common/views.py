from django.db import connection
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .ai import ai_available


@api_view(['GET'])
@permission_classes([AllowAny])
@throttle_classes([])
def health(request):
    with connection.cursor() as cur:
        cur.execute('SELECT 1')
    return Response({'ok': True, 'engine': connection.vendor, 'queue': 'thread', 'ai': 'gemini' if ai_available() else 'offline'})


def job_status_response(job):
    return Response(job.public() if job else {'state': 'NONE', 'progress': 0, 'error': '', 'can_retry': False})
