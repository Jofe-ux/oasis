"""Freno a quien prueba contraseñas. Usa la caché de Django: en memoria, por proceso.
Por eso el servidor se ejecuta con un solo proceso (ver MIGRACION.md, etapa 7)."""
import hashlib

from django.core.cache import cache

from .errores import ErrorApi

VENTANA = 60   # segundos


def _clave(texto):
    return 'freno:' + hashlib.sha256(texto.encode()).hexdigest()


def frenar(texto, maximo):
    if cache.get(_clave(texto), 0) >= maximo:
        raise ErrorApi('Demasiados intentos. Espera un minuto.', 429)


def fallo(texto):
    clave = _clave(texto)
    if not cache.add(clave, 1, VENTANA):
        try:
            cache.incr(clave)
        except ValueError:   # venció justo ahora
            cache.add(clave, 1, VENTANA)


def olvidar(texto):
    cache.delete(_clave(texto))
