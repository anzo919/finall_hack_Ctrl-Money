from django.contrib import admin

from .models import BorrowerProfile, ProfileFact

admin.site.register(BorrowerProfile)


@admin.register(ProfileFact)
class ProfileFactAdmin(admin.ModelAdmin):
    list_display = ('user', 'label', 'value', 'source', 'status')
    list_filter = ('status', 'source', 'category')
