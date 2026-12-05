from django.utils import timezone

from common.jobs import job_handler, set_progress
from integrations import bank_client

from .models import BorrowerProfile, ProfileFact


@job_handler('BANK_VERIFY')
def bank_verify(job):
    profile = BorrowerProfile.objects.select_related('user').get(pk=job.subject_id)
    set_progress(job, 30)
    report = bank_client.request_report(profile.bank_name, profile.user_id, delay=job.payload.get('delay', 0))
    set_progress(job, 80)
    ok = report['incidents_12m'] < 3
    profile.bank_report = report | {'verified_at': timezone.now().isoformat()}
    profile.bank_status = 'verified' if ok else 'failed'
    profile.save(update_fields=['bank_report', 'bank_status', 'updated_at'])

    if ok and report['regular_income']:
        ProfileFact.objects.update_or_create(
            user=profile.user, key='bank_regular_income', source='bank',
            defaults={
                'label': 'Revenu régulier constaté par la banque', 'value': f"Solde moyen {report['average_balance']} TND",
                'amount': report['average_balance'], 'category': 'income', 'confidence': 'haute',
                'status': 'confirmed', 'decided_at': timezone.now(),
            },
        )
    from scoring.services import recompute

    recompute(profile.user)
