from django.contrib import admin

from .models import AuditEvent, Job


@admin.register(Job)
class JobAdmin(admin.ModelAdmin):
    list_display = ('kind', 'state', 'owner', 'subject_type', 'subject_id', 'attempts', 'created_at')
    list_filter = ('kind', 'state')


@admin.register(AuditEvent)
class AuditEventAdmin(admin.ModelAdmin):
    list_display = ('action', 'actor', 'subject_type', 'subject_id', 'created_at')
    list_filter = ('action',)
