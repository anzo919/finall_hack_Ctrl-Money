from django.contrib import admin

from .models import AnalysisBatch, Document

admin.site.register(AnalysisBatch)


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = ('original_name', 'owner', 'kind', 'size', 'created_at')
    list_filter = ('kind',)
