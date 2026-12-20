import pytest
from django.db import IntegrityError, transaction
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory, force_authenticate
from rest_framework.views import APIView

from oasis.models import Usuario
from oasis.permisos import EsAdmin, EsCajero

from .conftest import CLAVE

pytestmark = pytest.mark.django_db
NUEVO = {'usuario': 'duenio', 'nombre': 'Prueba', 'clave': CLAVE}


def test_primera_cuenta_desde_el_local_y_entrar_salir(cliente):
    assert cliente.get('/api/yo').json() == {'usuario': None, 'sinUsuarios': True, 'pideCodigo': False}
    r = cliente.post('/api/primer-usuario', NUEVO, format='json')
    assert r.status_code == 200 and r.json()['usuario']['rol'] == 'admin'
    assert 'oasis' in r.cookies and r.cookies['oasis']['httponly'] and r.cookies['oasis']['samesite'] == 'Strict'
    assert cliente.get('/api/yo').json()['usuario']['usuario'] == 'duenio'

    assert cliente.post('/api/salir', {}, format='json').status_code == 200
    assert cliente.get('/api/yo').json()['usuario'] is None
    assert cliente.post('/api/entrar', {'usuario': 'DUENIO', 'clave': CLAVE}, format='json').status_code == 200


def test_solo_hay_una_primera_cuenta(cliente):
    assert cliente.post('/api/primer-usuario', NUEVO, format='json').status_code == 200
    otra = cliente.post('/api/primer-usuario', {**NUEVO, 'usuario': 'otro'}, format='json')
    assert otra.status_code == 403 and Usuario.objects.count() == 1


@pytest.mark.parametrize('cambio', [{'usuario': 'a b'}, {'usuario': 'ab'}, {'nombre': ' '}, {'clave': 'corta'}])
def test_datos_invalidos_al_crear_la_cuenta(cliente, cambio):
    r = cliente.post('/api/primer-usuario', {**NUEVO, **cambio}, format='json')
    assert r.status_code == 400 and r.json()['error'] and not Usuario.objects.exists()


def test_en_internet_la_primera_cuenta_exige_el_codigo(cliente, settings):
    settings.CONFIAR_PROXY = True
    huella = {'HTTP_X_FORWARDED_FOR': '203.0.113.5'}
    assert cliente.get('/api/yo', **huella).json()['pideCodigo'] is True

    r = cliente.post('/api/primer-usuario', {**NUEVO, 'codigo': 'x'}, format='json', **huella)
    assert r.status_code == 403 and 'CODIGO_INSTALACION' in r.json()['error']   # sin código en el servidor

    settings.CODIGO_INSTALACION = 'codigo-de-prueba-123'
    assert cliente.post('/api/primer-usuario', {**NUEVO, 'codigo': 'otro'}, format='json', **huella).status_code == 403
    assert not Usuario.objects.exists()
    assert cliente.post('/api/primer-usuario', {**NUEVO, 'codigo': 'codigo-de-prueba-123'}, format='json', **huella).status_code == 200


def test_el_codigo_tambien_tiene_freno(cliente, settings):
    settings.CONFIAR_PROXY = True
    settings.CODIGO_INSTALACION = 'codigo-de-prueba-123'
    for _ in range(10):
        cliente.post('/api/primer-usuario', {**NUEVO, 'codigo': 'mal'}, format='json', HTTP_X_FORWARDED_FOR='1.1.1.1')
    r = cliente.post('/api/primer-usuario', {**NUEVO, 'codigo': 'codigo-de-prueba-123'}, format='json', HTTP_X_FORWARDED_FOR='1.1.1.1')
    assert r.status_code == 429 and not Usuario.objects.exists()


def test_error_de_clave_es_generico_y_se_bloquea_al_quinto(cliente, admin):
    for _ in range(5):
        r = cliente.post('/api/entrar', {'usuario': 'duenio', 'clave': 'mal'}, format='json')
        assert r.status_code == 401 and r.json() == {'error': 'Usuario o contraseña incorrectos.'}
    # ni la clave correcta pasa durante el bloqueo
    assert cliente.post('/api/entrar', {'usuario': 'duenio', 'clave': CLAVE}, format='json').status_code == 429


def test_atacante_con_direcciones_distintas_se_frena_por_usuario(cliente, admin, settings):
    settings.CONFIAR_PROXY = True
    for n in range(20):
        cliente.post('/api/entrar', {'usuario': 'duenio', 'clave': 'mal'}, format='json', HTTP_X_FORWARDED_FOR=f'9.9.9.{n}')
    r = cliente.post('/api/entrar', {'usuario': 'duenio', 'clave': CLAVE}, format='json', HTTP_X_FORWARDED_FOR='8.8.8.8')
    assert r.status_code == 429


def test_usuario_inexistente_no_revela_nada(cliente, db):
    r = cliente.post('/api/entrar', {'usuario': 'nadie', 'clave': 'x' * 8}, format='json')
    assert r.status_code == 401 and r.json()['error'] == 'Usuario o contraseña incorrectos.'


def test_solo_se_acepta_json(cliente):
    r = cliente.post('/api/entrar', 'usuario=a&clave=b', content_type='application/x-www-form-urlencoded')
    assert r.status_code == 415 and r.json() == {'error': 'Formato no admitido.'}


def test_ruta_inexistente_responde_json(cliente):
    r = cliente.get('/api/no-existe')
    assert r.status_code == 404


class Vista(APIView):
    permission_classes = [EsAdmin]

    def get(self, request):
        return Response({'ok': True})


class VistaCajero(Vista):
    permission_classes = [EsCajero]


@pytest.mark.parametrize('vista, quien, estado', [
    (Vista, None, 401), (Vista, 'cajero', 403), (Vista, 'admin', 200),
    (VistaCajero, None, 401), (VistaCajero, 'cajero', 200), (VistaCajero, 'admin', 200),
])
def test_permisos_por_rol(admin, cajero, vista, quien, estado):
    peticion = APIRequestFactory().get('/x')
    if quien:
        force_authenticate(peticion, user=Usuario.objects.get(rol=quien))
    r = vista.as_view()(peticion)
    assert r.status_code == estado
    if estado != 200:
        assert list(r.data) == ['error']
    if estado == 403:
        assert r.data['error'] == 'Solo el administrador puede hacer esto.'


def test_usuario_inactivo_no_entra(cliente, admin):
    Usuario.objects.update(is_active=False)
    assert cliente.post('/api/entrar', {'usuario': 'duenio', 'clave': CLAVE}, format='json').status_code == 401


def test_usuario_repetido_sin_importar_mayusculas(db):
    Usuario.objects.create_user(username='Caja', password=CLAVE, nombre='A')
    with pytest.raises(IntegrityError), transaction.atomic():
        Usuario.objects.create_user(username='caja', password=CLAVE, nombre='B')
