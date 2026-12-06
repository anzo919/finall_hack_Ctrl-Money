from django.apps import AppConfig


class GuaranteesConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'guarantees'

    def ready(self):
        from . import handlers  # noqa: F401 — registers GARANT_REVIEW
