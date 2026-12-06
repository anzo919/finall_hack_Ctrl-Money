import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


def backfill(apps, schema_editor):
    """Guarantee decisions made before notifications existed: tell the borrower now."""
    GuaranteeRequest = apps.get_model('guarantees', 'GuaranteeRequest')
    Notification = apps.get_model('common', 'Notification')
    for r in GuaranteeRequest.objects.filter(status__in=('accepted', 'declined')).select_related('garant'):
        name = f'{r.garant.first_name} {r.garant.last_name}'.strip() or r.garant.phone
        accepted = r.status == 'accepted'
        n = Notification.objects.create(
            user_id=r.borrower_id,
            kind=f'guarantee.{r.status}',
            title=f'{name} a accepté de se porter garant' if accepted else f'{name} a décliné votre demande de garantie',
            body=f'Garantie de {r.amount:.0f} TND' + (' · votre score a été mis à jour.' if accepted else '.'),
            link='/app/garants',
        )
        if r.decided_at:
            Notification.objects.filter(pk=n.pk).update(created_at=r.decided_at)


class Migration(migrations.Migration):

    dependencies = [
        ('common', '0002_job_stage'),
        ('guarantees', '0001_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='Notification',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('kind', models.CharField(max_length=40)),
                ('title', models.CharField(max_length=160)),
                ('body', models.CharField(blank=True, default='', max_length=300)),
                ('link', models.CharField(blank=True, default='', max_length=120)),
                ('read_at', models.DateTimeField(blank=True, db_index=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='notifications', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'ordering': ['-created_at'],
                'indexes': [models.Index(fields=['user', '-created_at'], name='common_notif_user_created_idx')],
            },
        ),
        migrations.RunPython(backfill, migrations.RunPython.noop),
    ]
