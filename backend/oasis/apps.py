from django.apps import AppConfig


class OasisConfig(AppConfig):
    name = 'oasis'

    def ready(self):
        from . import esquema  # noqa: F401  (registra el esquema de la sesión)
