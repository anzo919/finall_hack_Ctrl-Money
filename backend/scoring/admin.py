from django.contrib import admin

from .models import ScoreSnapshot


@admin.register(ScoreSnapshot)
class ScoreSnapshotAdmin(admin.ModelAdmin):
    list_display = ('user', 'score', 'created_at')
