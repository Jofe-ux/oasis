import base64
import io
import json
import re
from datetime import timedelta
from pathlib import Path

import pytest
from django.core.management import call_command
from django.urls import get_resolver
from django.utils import timezone
from PIL import Image

from oasis.models import Cobro, Config, Cuenta, Movimiento, Producto, Reserva, Usuario

pytestmark = pytest.mark.django_db
RAIZ = Path(__file__).resolve().parents[3]
CLAVE = 'clave-de-prueba'
HOY = lambda: timezone.localdate().isoformat()


def rutas_del_codigo():
    encontradas = set()
    for p in get_resolver('oasis.urls' if False else None).url_patterns:
        pass
    from oasis import urls
    for p in urls.urlpatterns:
        metodos = [m.upper() for m in ('get', 'post') if hasattr(p.callback.cls, m)]
        encontradas |= {(m, '/api/' + str(p.pattern)) for m in metodos}
    return encontradas


def test_las_rutas_son_exactamente_las_del_contrato():
    texto = (RAIZ / 'docs' / 'api.md').read_text(encoding='utf-8')
    documentadas = {(m, r) for m, r in re.findall(r'\*\*(GET|POST) `(/api/[\w/-]+)', texto)}
    assert rutas_del_codigo() == documentadas
    assert len(documentadas) == 29


def pedir(cliente, metodo, ruta, cuerpo=None):
    return cliente.get(ruta) if metodo == 'GET' else cliente.post(ruta, cuerpo or {})


PUBLICAS = {('GET', '/api/publico'), ('GET', '/api/yo'), ('POST', '/api/primer-usuario'), ('POST', '/api/entrar'), ('POST', '/api/salir')}
SOLO_ADMIN = {('POST', '/api/productos'), ('POST', '/api/productos/stock'), ('GET', '/api/movimientos'), ('POST', '/api/reservas/anular'),
              ('POST', '/api/config'), ('POST', '/api/foto'), ('GET', '/api/respaldo'), ('GET', '/api/usuarios'), ('POST', '/api/usuarios'),
              ('POST', '/api/usuarios/clave'), ('POST', '/api/usuarios/borrar')}


@pytest.mark.parametrize('metodo, ruta', sorted(rutas_del_codigo() - PUBLICAS))
def test_sin_sesion_toda_ruta_privada_responde_401(cliente, metodo, ruta):
    r = pedir(cliente, metodo, ruta)
    assert r.status_code == 401 and r.json() == {'error': 'Inicia sesión.'}


@pytest.mark.parametrize('metodo, ruta', sorted(SOLO_ADMIN))
def test_el_cajero_no_puede_entrar_a_rutas_del_administrador(cajero, metodo, ruta):
    r = pedir(cajero, metodo, ruta)
    assert r.status_code == 403 and r.json() == {'error': 'Solo el administrador puede hacer esto.'}


@pytest.mark.parametrize('metodo, ruta', sorted(rutas_del_codigo() - PUBLICAS - SOLO_ADMIN))
def test_el_cajero_si_puede_usar_las_rutas_de_caja(cajero, metodo, ruta):
    assert pedir(cajero, metodo, ruta).status_code not in (401, 403)


@pytest.fixture
def local(admin):
    config = Config.obtener()
    config['billar']['mesas'] = [{'id': 1, 'nombre': 'Mesa 1', 'precio': 20}, {'id': 2, 'nombre': 'Mesa 2', 'precio': 25}]
    config['piscina']['precio'] = 10
    config['paquetes'] = [{'nombre': 'Salón + piscina', 'precio': 800, 'bloqueaPiscina': True}, {'nombre': 'Solo salón', 'precio': 500, 'bloqueaPiscina': False}]
    Config.guardar(config)
    return Producto.objects.create(nombre='Gaseosa', categoria='Bebidas', precio='8.00', costo='5.00', stock=3, minimo=1)


def test_flujo_completo_de_caja(admin, cajero, local):
    assert cajero.post('/api/billar/abrir', {'mesa': 1}).status_code == 200
    assert cajero.post('/api/billar/abrir', {'mesa': 1}).status_code == 409
    estado = cajero.get('/api/estado').json()
    cuenta = estado['cuentas'][0]
    assert set(cuenta) == {'id', 'tipo', 'mesa', 'nombre', 'personas', 'precio', 'multiplicador', 'regla', 'inicio', 'desde', 'acumulado', 'consumos'}
    assert (cuenta['mesa'], cuenta['precio'], cuenta['regla']) == (1, 20, {'bloque': 15, 'minimo': 15, 'tolerancia': 0})
    assert isinstance(cuenta['inicio'], int) and cuenta['desde'] == cuenta['inicio']   # milisegundos, no texto
    assert estado['productos'][0]['precio'] == 8 and estado['productos'][0]['activo'] is True

    producto = estado['productos'][0]['id']
    assert cajero.post('/api/cuenta/consumo', {'id': cuenta['id'], 'producto': producto, 'cantidad': 2}).status_code == 200
    assert cajero.post('/api/ventas', {'items': [{'producto': producto, 'cantidad': 1}, {'producto': producto, 'cantidad': 1}], 'metodo': 'Efectivo'}).json() \
        == {'error': 'Solo quedan 0 de Gaseosa.'}   # el 1.º ítem se lleva la última unidad; se deshace todo
    assert cajero.get('/api/estado').json()['productos'][0]['stock'] == 1
    assert cajero.post('/api/cuenta/cobrar', {'id': cuenta['id'], 'metodo': 'QR', 'hasta': int(timezone.now().timestamp() * 1000)}).status_code == 200

    cobros = cajero.get('/api/reporte').json()
    assert [(c['servicio'], c['total'], c['metodo']) for c in cobros] == [('Billar', 21, 'QR')]
    assert 'costo' not in cobros[0] and 'items' not in cobros[0]
    assert admin.get('/api/reporte').json()[0]['costo'] == 10

    assert admin.post('/api/reservas', {'fecha': HOY(), 'paquete': 'Salón + piscina', 'cliente': 'Cliente', 'total': 500, 'adelanto': 100, 'metodo': 'Efectivo'}).status_code == 200
    assert cajero.post('/api/piscina/abrir', {'nombre': 'A', 'personas': 2}).status_code == 409
    assert admin.post('/api/reservas', {'fecha': HOY(), 'paquete': 'Solo salón', 'cliente': 'B', 'total': 1}).status_code == 409
    assert sorted(c['total'] for c in admin.get('/api/reporte').json()) == [21, 100]
    assert cajero.get('/api/estado').json()['alquilada'] == 'Cliente'

    publico = cajero.get('/api/publico').json()
    assert publico['ocupadas'] == [HOY()] and 'metodosPago' not in publico and publico['billar']['mesas'][0] == {'nombre': 'Mesa 1', 'precio': 20}


def test_reporte_del_cajero_ignora_las_fechas_y_el_admin_filtra(admin, cajero, local):
    ayer = timezone.now() - timedelta(days=1)
    Cobro.objects.create(cuando=ayer, dia=timezone.localdate() - timedelta(days=1), servicio='Venta', detalle='x', total=5, costo=2, metodo='Efectivo', usuario='U')
    Cobro.objects.create(servicio='Venta', detalle='y', total=7, costo=3, metodo='Efectivo', usuario='U', dia=timezone.localdate())
    assert [c['total'] for c in cajero.get('/api/reporte?desde=2000-01-01&hasta=2099-01-01').json()] == [7]
    assert len(admin.get('/api/reporte?desde=2000-01-01&hasta=2099-01-01').json()) == 2
    assert len(admin.get('/api/reporte?desde=basura').json()) == 1   # fecha inválida = hoy


def test_estado_incluye_reservas_futuras_y_las_pendientes_de_pago(admin, local):
    Reserva.objects.create(fecha='2020-01-01', paquete='x', bloquea_piscina=False, cliente='Vieja pagada', total=100, pagado=100)
    Reserva.objects.create(fecha='2020-01-02', paquete='x', bloquea_piscina=False, cliente='Vieja con saldo', total=100, pagado=40)
    Reserva.objects.create(fecha='2099-01-01', paquete='x', bloquea_piscina=False, cliente='Futura', total=100)
    assert [r['cliente'] for r in admin.get('/api/estado').json()['reservas']] == ['Vieja con saldo', 'Futura']


def test_reservas_validaciones_pago_y_anulacion(admin, cajero, local):
    base = {'fecha': '2099-02-01', 'paquete': 'Solo salón', 'cliente': 'Ana', 'total': 500, 'telefono': '70000000'}
    for cambio, mensaje in [({'fecha': '2000-01-01'}, 'Elige una fecha desde hoy.'), ({'fecha': 'x'}, 'Elige una fecha desde hoy.'),
                            ({'paquete': 'Otro'}, 'Elige un paquete.'), ({'cliente': ' '}, 'Escribe el nombre del cliente.'),
                            ({'adelanto': 600}, 'Adelanto: escribe un número entre 0 y 500.0.'), ({'adelanto': 50, 'metodo': 'Oro'}, 'Elige un método de pago.')]:
        r = cajero.post('/api/reservas', {**base, **cambio})
        assert r.status_code == 400 and r.json()['error'] == mensaje, (cambio, r.json())
    assert not Reserva.objects.exists() and not Cobro.objects.exists()

    assert cajero.post('/api/reservas', {**base, 'adelanto': 100, 'metodo': 'QR'}).status_code == 200
    r = Reserva.objects.get()
    assert cajero.post('/api/reservas', base).status_code == 409
    assert cajero.post('/api/reservas/pagar', {'id': r.pk, 'monto': 401, 'metodo': 'QR'}).status_code == 400
    assert cajero.post('/api/reservas/pagar', {'id': r.pk, 'monto': 400, 'metodo': 'Efectivo'}).status_code == 200
    assert cajero.post('/api/reservas/pagar', {'id': r.pk, 'monto': 1, 'metodo': 'Efectivo'}).status_code == 409
    assert sorted(Cobro.objects.values_list('total', flat=True)) == [100, 400]
    assert admin.post('/api/reservas/anular', {'id': r.pk}).status_code == 200
    assert not Reserva.objects.exists() and Cobro.objects.count() == 2   # lo cobrado sigue en caja


def test_productos_inventario_y_movimientos(admin, local):
    assert admin.post('/api/productos', {'nombre': 'Papas', 'categoria': 'Comidas', 'precio': 12, 'costo': 7, 'minimo': 2, 'stock': 5}).status_code == 200
    papas = Producto.objects.get(nombre='Papas')
    assert papas.stock == 5 and Movimiento.objects.get(producto=papas).motivo == 'Stock inicial'
    assert admin.post('/api/productos', {'id': papas.pk, 'nombre': 'Papas fritas', 'precio': 13, 'costo': 7, 'minimo': 2, 'activo': False}).status_code == 200
    papas.refresh_from_db()
    assert (papas.nombre, papas.precio, papas.activo, papas.stock) == ('Papas fritas', 13, False, 5)
    assert admin.post('/api/productos', {'nombre': ' ', 'precio': 1, 'costo': 1, 'minimo': 0}).json() == {'error': 'Escribe el nombre del producto.'}
    assert 'Precio' in admin.post('/api/productos', {'nombre': 'X', 'precio': -1, 'costo': 1, 'minimo': 0}).json()['error']
    assert admin.post('/api/productos/stock', {'id': papas.pk, 'cantidad': -9}).status_code == 400
    assert admin.post('/api/productos/stock', {'id': papas.pk, 'cantidad': -2, 'motivo': 'Se perdió'}).status_code == 200
    movimientos = admin.get('/api/movimientos').json()
    assert movimientos[0]['motivo'] == 'Se perdió' and movimientos[0]['producto'] == 'Papas fritas' and isinstance(movimientos[0]['cuando'], int)


def test_configuracion_se_limpia_y_se_protege(admin, local):
    guardar = lambda seccion, valor: admin.post('/api/config', {'seccion': seccion, 'valor': valor})
    assert guardar('inventada', 1).json() == {'error': 'Sección desconocida.'}
    assert guardar('apariencia', {'principal': 'rojo', 'acento': '#FFAA00', 'logo': 'http://malo/x.png', 'portada': '/fotos/a.jpg'}).status_code == 200
    assert Config.obtener()['apariencia'] == {'principal': '#0e7c86', 'acento': '#FFAA00', 'oscuro': '#0b2530', 'logo': '', 'portada': '/fotos/a.jpg', 'fotoNosotros': ''}
    guardar('negocio', {'nombre': ' ', 'whatsapp': '+591 7281-2705', 'mapa': 'javascript:alert(1)', 'facebook': 'https://fb.com/oasis', 'coordenadas': 'mal'})
    negocio = Config.obtener()['negocio']
    assert (negocio['nombre'], negocio['whatsapp'], negocio['mapa'], negocio['facebook'], negocio['coordenadas']) == ('Oasis', '59172812705', '', 'https://fb.com/oasis', '')
    assert guardar('metodosPago', []).json() == {'error': 'Deja al menos un método de pago.'}
    assert guardar('piscina', {'modo': 'x', 'precio': 5000000, 'bloque': 60, 'minimo': 0, 'tolerancia': 0}).status_code == 400
    assert guardar('galeria', ['/fotos/a.jpg', 'https://x/y.jpg', '/etc/passwd']).status_code == 200 and Config.obtener()['galeria'] == ['/fotos/a.jpg']

    mesas = lambda *m: {'bloque': 15, 'minimo': 15, 'tolerancia': 0, 'especiales': [], 'mesas': [{'id': i, 'nombre': f'M{i}', 'precio': 20} for i in m]}
    assert guardar('billar', mesas(1, 1)).json() == {'error': 'Hay mesas repetidas.'}
    admin.post('/api/billar/abrir', {'mesa': 2})
    r = guardar('billar', mesas(1))
    assert r.status_code == 409 and r.json() == {'error': 'No puedes quitar una mesa que está ocupada.'}
    assert guardar('billar', mesas(1, 2, 3)).status_code == 200 and len(Config.obtener()['billar']['mesas']) == 3


def png(ancho=20, alto=20, formato='PNG', **kw):
    b = io.BytesIO()
    Image.new('RGB', (ancho, alto), 'teal').save(b, formato, **kw)
    return f'data:image/{formato.lower().replace("jpeg", "jpeg")};base64,' + base64.b64encode(b.getvalue()).decode()


def test_subida_de_fotos(admin, settings, tmp_path):
    settings.FOTOS_DIR = tmp_path
    r = admin.post('/api/foto', {'datos': png()})
    assert r.status_code == 200 and re.fullmatch(r'/fotos/[0-9a-f]{16}\.png', r.json()['url'])
    assert admin.get(r.json()['url']).status_code == 200

    exif = Image.Exif()
    exif[0x010F] = 'Camara secreta'
    b = io.BytesIO()
    Image.new('RGB', (10, 10)).save(b, 'JPEG', exif=exif)
    assert b'Camara secreta' in b.getvalue()
    url = admin.post('/api/foto', {'datos': 'data:image/jpeg;base64,' + base64.b64encode(b.getvalue()).decode()}).json()['url']
    guardada = (tmp_path / url.split('/')[-1]).read_bytes()
    assert b'Camara secreta' not in guardada          # se quitaron los datos ocultos


@pytest.mark.parametrize('datos', [
    'data:text/html;base64,PGgxPjwvaDE+', 'data:image/png;base64,!!!', 'sin-formato', 12,
    'data:image/png;base64,' + base64.b64encode(b'<script>alert(1)</script>').decode(),      # dice ser imagen y no lo es
    'data:image/png;base64,' + base64.b64encode(b'\x89PNG\r\n\x1a\n' + b'basura').decode(),   # cabecera falsa
])
def test_fotos_falsas_se_rechazan(admin, settings, tmp_path, datos):
    settings.FOTOS_DIR = tmp_path
    r = admin.post('/api/foto', {'datos': datos})
    assert r.status_code == 400 and not list(tmp_path.iterdir())


def test_foto_demasiado_pesada_o_grande(admin, settings, tmp_path):
    settings.FOTOS_DIR = tmp_path
    pesada = 'data:image/png;base64,' + base64.b64encode(b'\x89PNG' + b'0' * 4_100_000).decode()
    assert admin.post('/api/foto', {'datos': pesada}).status_code == 400
    enorme = png(7000, 7000)   # 49 millones de píxeles
    assert admin.post('/api/foto', {'datos': enorme}).status_code == 400
    r = admin.post('/api/foto', {'datos': 'data:image/png;base64,' + 'A' * 8_000_000})   # más que el límite de la petición
    assert r.status_code == 413 and r.json() == {'error': 'Lo que enviaste pesa demasiado.'}


@pytest.mark.parametrize('nombre', ['../oasis.db', '..%2Foasis.db', 'a.txt', '.env', 'x.jpg/../../y.jpg'])
def test_no_se_pueden_pedir_archivos_fuera_de_fotos(cliente, nombre):
    assert cliente.get('/fotos/' + nombre).status_code == 404


def test_usuarios_crear_cambiar_clave_y_borrar(admin, cajero, cliente):
    nuevo = {'usuario': 'maria', 'nombre': 'María', 'clave': 'otra-clave-1', 'rol': 'cajero'}
    assert admin.post('/api/usuarios', nuevo).status_code == 200
    assert admin.post('/api/usuarios', {**nuevo, 'usuario': 'MARIA'}).json() == {'error': 'Ese usuario ya existe.'}
    assert admin.post('/api/usuarios', {**nuevo, 'usuario': 'otra', 'clave': 'corta'}).status_code == 400
    lista = admin.get('/api/usuarios').json()
    assert {u['usuario'] for u in lista} == {'duenio', 'caja1', 'maria'} and all(set(u) == {'id', 'usuario', 'nombre', 'rol'} for u in lista)

    # al cambiar la contraseña se cierran las sesiones abiertas de ese usuario
    assert cajero.get('/api/estado').status_code == 200
    caja = Usuario.objects.get(username='caja1')
    assert admin.post('/api/usuarios/clave', {'id': caja.pk, 'clave': 'nueva-clave-9'}).status_code == 200
    assert cajero.get('/api/estado').status_code == 401
    assert cliente.post('/api/entrar', {'usuario': 'caja1', 'clave': 'nueva-clave-9'}).status_code == 200

    propio = Usuario.objects.get(username='duenio')
    assert admin.post('/api/usuarios/borrar', {'id': propio.pk}).json() == {'error': 'No puedes borrar tu propia cuenta.'}
    assert admin.post('/api/usuarios/borrar', {'id': caja.pk}).status_code == 200
    assert not Usuario.objects.filter(pk=caja.pk).exists()


def test_cuerpo_incompleto_o_mal_tipado_da_un_error_claro(cajero):
    r = cajero.post('/api/cuenta/cobrar', {'id': 'abc', 'metodo': 'QR'})
    assert r.status_code == 400 and set(r.json()) == {'error'}
    r = cajero.post('/api/billar/abrir', {})
    assert r.status_code == 400 and r.json()['error'].startswith('mesa:')


def foto_de_datos():
    # El respaldo guarda los instantes al milisegundo; se compara con esa precisión.
    def fila(d):
        return {k: (v.replace(microsecond=v.microsecond // 1000 * 1000) if hasattr(v, 'microsecond') else v) for k, v in d.items()}
    return {m.__name__: [fila(d) for d in m.objects.values()] for m in (Usuario, Producto, Movimiento, Cuenta, Cobro)}


def test_respaldo_y_restauracion_completa(admin, local, settings, tmp_path):
    settings.FOTOS_DIR = tmp_path / 'fotos'
    settings.FOTOS_DIR.mkdir()
    url = admin.post('/api/foto', {'datos': png()}).json()['url']
    admin.post('/api/billar/abrir', {'mesa': 1})
    admin.post('/api/ventas', {'items': [{'producto': local.pk, 'cantidad': 1}], 'metodo': 'QR'})
    antes = foto_de_datos()
    config_antes = Config.obtener()

    r = admin.get('/api/respaldo')
    assert r.status_code == 200 and re.fullmatch(r'attachment; filename="oasis-\d{4}-\d{2}-\d{2}\.respaldo\.json"', r['Content-Disposition'])
    copia = json.loads(r.content)
    assert copia['oasis'] == 2 and list(copia['fotos']) == [url.split('/')[-1]]
    assert 'sessions' not in json.dumps(copia['datos'])

    from oasis.respaldo import MODELOS
    from oasis.errores import ErrorApi
    from oasis.respaldo import restaurar_respaldo
    with pytest.raises(ErrorApi, match='Ya hay datos'):
        restaurar_respaldo(copia)
    for m in reversed(MODELOS):
        m.objects.all().delete()
    for f in settings.FOTOS_DIR.iterdir():
        f.unlink()
    archivo = tmp_path / 'copia.json'
    archivo.write_text(json.dumps(copia), encoding='utf-8')
    call_command('restaurar', str(archivo), stdout=io.StringIO())
    assert foto_de_datos() == antes
    assert Config.obtener() == config_antes and (settings.FOTOS_DIR / url.split('/')[-1]).is_file()
    assert Usuario.objects.get(username='duenio').check_password(CLAVE)


def test_restaurar_rechaza_archivos_ajenos(db, tmp_path):
    from oasis.respaldo import restaurar_respaldo
    from oasis.errores import ErrorApi
    for malo in ({}, {'oasis': 1}, [], None, 'x'):
        with pytest.raises(ErrorApi):
            restaurar_respaldo(malo)
    # una foto con nombre de ruta no se escribe fuera de la carpeta
    copia = {'oasis': 2, 'datos': [], 'fotos': {'../../afuera.png': base64.b64encode(b'x').decode()}}
    assert restaurar_respaldo(copia)['fotos'] == 0
    assert not (tmp_path.parent / 'afuera.png').exists()


def test_el_esquema_openapi_se_genera_sin_avisos(tmp_path):
    salida = tmp_path / 'esquema.yml'
    call_command('spectacular', '--validate', '--fail-on-warn', '--file', str(salida))
    texto = salida.read_text(encoding='utf-8')
    assert texto.count('operationId') == 29
