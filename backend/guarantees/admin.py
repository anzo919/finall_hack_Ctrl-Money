from django.contrib import admin

from .models import GarantDocument, GarantProfile, GroupMembership, GuaranteeGroup, GuaranteeRequest


class GarantDocumentInline(admin.TabularInline):
    model = GarantDocument
    extra = 0


@admin.register(GarantProfile)
class GarantProfileAdmin(admin.ModelAdmin):
    list_display = ('user', 'function', 'status', 'monthly_income')
    list_filter = ('status',)
    inlines = [GarantDocumentInline]


@admin.register(GuaranteeRequest)
class GuaranteeRequestAdmin(admin.ModelAdmin):
    list_display = ('borrower', 'garant', 'amount', 'status', 'created_at')
    list_filter = ('status',)


class MembershipInline(admin.TabularInline):
    model = GroupMembership
    extra = 0


@admin.register(GuaranteeGroup)
class GuaranteeGroupAdmin(admin.ModelAdmin):
    list_display = ('name', 'region', 'created_at')
    inlines = [MembershipInline]
