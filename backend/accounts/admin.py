from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class TamweelUserAdmin(UserAdmin):
    list_display = ('phone', 'first_name', 'last_name', 'role', 'region', 'institution')
    list_filter = ('role', 'region')
    fieldsets = UserAdmin.fieldsets + (('Tamweel+', {'fields': ('role', 'phone', 'cin', 'region', 'activity', 'institution')}),)
