from django.contrib import admin

from .models import Donation, Pool, PoolAllocation


class DonationInline(admin.TabularInline):
    model = Donation
    extra = 0


@admin.register(Pool)
class PoolAdmin(admin.ModelAdmin):
    list_display = ('region', 'month', 'goal', 'allocated_at')
    inlines = [DonationInline]


admin.site.register(PoolAllocation)
