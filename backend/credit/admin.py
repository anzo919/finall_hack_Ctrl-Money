from django.contrib import admin

from .models import CreditRequest, Installment, Institution, Offer


@admin.register(Institution)
class InstitutionAdmin(admin.ModelAdmin):
    list_display = ('name', 'kind', 'initials')


@admin.register(Offer)
class OfferAdmin(admin.ModelAdmin):
    list_display = ('institution', 'product', 'max_amount', 'min_score', 'active')


class InstallmentInline(admin.TabularInline):
    model = Installment
    extra = 0


@admin.register(CreditRequest)
class CreditRequestAdmin(admin.ModelAdmin):
    list_display = ('borrower', 'institution', 'amount', 'status', 'funding_source', 'created_at')
    list_filter = ('status', 'funding_source')
    inlines = [InstallmentInline]
