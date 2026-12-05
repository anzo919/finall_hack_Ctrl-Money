from django.conf import settings
from django.db import models
from django.db.models import Sum


class Pool(models.Model):
    """Monthly regional donation pool (bonnes œuvres)."""

    region = models.CharField(max_length=40)
    month = models.DateField(help_text='First day of the month')
    goal = models.DecimalField(max_digits=12, decimal_places=2, default=30000)
    managed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='+')
    allocated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = [('region', 'month')]
        ordering = ['-month']

    @property
    def collected(self):
        return self.donations.aggregate(s=Sum('amount'))['s'] or 0

    @property
    def allocated(self):
        return self.allocations.aggregate(s=Sum('amount'))['s'] or 0


class Donation(models.Model):
    pool = models.ForeignKey(Pool, on_delete=models.CASCADE, related_name='donations')
    donor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='donations')
    donor_name = models.CharField(max_length=120)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    anonymous = models.BooleanField(default=False)
    kashy_tx = models.CharField(max_length=40, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class PoolAllocation(models.Model):
    pool = models.ForeignKey(Pool, on_delete=models.CASCADE, related_name='allocations')
    credit_request = models.OneToOneField('credit.CreditRequest', on_delete=models.CASCADE, related_name='allocation')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    rank = models.PositiveSmallIntegerField()
    priority = models.FloatField()
    created_at = models.DateTimeField(auto_now_add=True)
