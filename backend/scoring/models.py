from django.conf import settings
from django.db import models

DEFAULT_WEIGHTS = {
    'kashy': 25,
    'bank': 15,
    'documents': 20,
    'profile': 10,
    'social': 20,
    'repayment': 10,
}


class ScoreSnapshot(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='score_snapshots')
    score = models.PositiveSmallIntegerField()
    breakdown = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
