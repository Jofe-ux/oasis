"""Dirección de quien consulta y si lo hace desde la propia computadora del local."""
from django.conf import settings

LOCALES = {'127.0.0.1', '::1', '::ffff:127.0.0.1'}


def direccion(request):
    reenviada = request.META.get('HTTP_X_FORWARDED_FOR', '').split(',')[0].strip()
    if settings.CONFIAR_PROXY and reenviada:
        return reenviada
    return request.META.get('REMOTE_ADDR', '')


def es_local(request):
    if settings.CONFIAR_PROXY or request.META.get('HTTP_X_FORWARDED_FOR'):
        return False
    return request.META.get('REMOTE_ADDR') in LOCALES
