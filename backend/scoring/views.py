from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsBorrower

from .services import score_for


class ScoreView(APIView):
    permission_classes = [IsBorrower]

    def get(self, request):
        result = score_for(request.user)
        history = list(request.user.score_snapshots.values('score', 'created_at')[:12])
        previous = history[1]['score'] if len(history) > 1 else None
        return Response(result | {'history': history, 'previous': previous})
