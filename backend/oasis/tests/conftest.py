import pytest
from django.core.cache import cache
from rest_framework.test import APIClient

from oasis.models import Usuario

CLAVE = 'clave-de-prueba'


@pytest.fixture(autouse=True)
def limpiar_caches(settings):
    settings.PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher', 'oasis.hashers.ScryptNodeHasher']   # pruebas más rápidas
    cache.clear()
    settings.CODIGO_INSTALACION = ''
    settings.CONFIAR_PROXY = False


@pytest.fixture
def cliente():
    return APIClient()


def entrar_como(rol, usuario):
    u = Usuario.objects.create_user(username=usuario, password=CLAVE, nombre=usuario.title(), rol=rol)
    c = APIClient()
    c.force_login(u)
    return c


@pytest.fixture
def admin(db):
    return entrar_como('admin', 'duenio')


@pytest.fixture
def cajero(db):
    return entrar_como('cajero', 'caja1')
