"""La importación se prueba con una base de la versión anterior construida aquí mismo."""
import hashlib
import io
import json
import sqlite3
from decimal import Decimal

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from oasis.errores import ErrorApi
from oasis.importar_legacy import importar
from oasis.models import Cobro, Config, Cuenta, Movimiento, Producto, Reserva, Usuario

pytestmark = pytest.mark.django_db

ESQUEMA = """
CREATE TABLE config (id INTEGER PRIMARY KEY CHECK (id = 1), datos TEXT NOT NULL);
CREATE TABLE usuarios (id INTEGER PRIMARY KEY, usuario TEXT NOT NULL UNIQUE COLLATE NOCASE, nombre TEXT NOT NULL, rol TEXT NOT NULL, clave TEXT NOT NULL);
CREATE TABLE productos (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, categoria TEXT NOT NULL, precio REAL NOT NULL, costo REAL NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0, minimo INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1);
CREATE TABLE movimientos (id INTEGER PRIMARY KEY, producto_id INTEGER NOT NULL, cantidad INTEGER NOT NULL, motivo TEXT NOT NULL, usuario TEXT NOT NULL, cuando INTEGER NOT NULL);
CREATE TABLE cuentas (id INTEGER PRIMARY KEY, tipo TEXT NOT NULL, mesa INTEGER UNIQUE, nombre TEXT NOT NULL, personas INTEGER NOT NULL DEFAULT 1,
  precio REAL NOT NULL, multiplicador INTEGER NOT NULL DEFAULT 1, regla TEXT NOT NULL, inicio INTEGER NOT NULL, desde INTEGER, acumulado INTEGER NOT NULL DEFAULT 0,
  consumos TEXT NOT NULL DEFAULT '[]');
CREATE TABLE cobros (id INTEGER PRIMARY KEY, cuando INTEGER NOT NULL, dia TEXT NOT NULL, servicio TEXT NOT NULL, detalle TEXT NOT NULL, tiempo REAL NOT NULL DEFAULT 0,
  productos REAL NOT NULL DEFAULT 0, total REAL NOT NULL, costo REAL NOT NULL DEFAULT 0, metodo TEXT NOT NULL, usuario TEXT NOT NULL, items TEXT NOT NULL DEFAULT '[]');
CREATE TABLE reservas (id INTEGER PRIMARY KEY, fecha TEXT NOT NULL, paquete TEXT NOT NULL, bloquea_piscina INTEGER NOT NULL, cliente TEXT NOT NULL,
  telefono TEXT NOT NULL, total REAL NOT NULL, pagado REAL NOT NULL DEFAULT 0, nota TEXT NOT NULL DEFAULT '');
"""
REGLA = json.dumps({'bloque': 15, 'minimo': 15, 'tolerancia': 0})
LINEA = [{'producto': 1, 'nombre': 'Gaseosa', 'precio': 8, 'costo': 5.5, 'cantidad': 2}]


def cifrar_como_node(clave, sal='ab' * 16):
    """Misma fórmula que lib/api.js: sal + ':' + scrypt(clave, sal, 32) en hexadecimal."""
    return sal + ':' + hashlib.scrypt(clave.encode(), salt=sal.encode(), n=16384, r=8, p=1, dklen=32).hex()


@pytest.fixture
def origen(tmp_path):
    carpeta = tmp_path / 'datos'
    (carpeta / 'fotos').mkdir(parents=True)
    (carpeta / 'fotos' / 'abc123.jpg').write_bytes(b'foto')
    (carpeta / 'fotos' / 'malo.exe').write_bytes(b'no')
    db = sqlite3.connect(carpeta / 'oasis.db')
    db.executescript(ESQUEMA)
    db.execute('INSERT INTO config VALUES (1, ?)', (json.dumps({'negocio': {'nombre': 'Mi Oasis', 'whatsapp': '+591 700'}, 'metodosPago': ['Efectivo', 'QR'], 'campoViejo': 1}),))
    db.execute("INSERT INTO usuarios VALUES (1, 'Dueña', 'Telma', 'admin', ?)", (cifrar_como_node('mi-clave-vieja'),))
    db.execute("INSERT INTO usuarios VALUES (2, 'caja', 'Cajero', 'cajero', ?)", (cifrar_como_node('otra-clave', 'cd' * 16),))
    db.execute("INSERT INTO productos VALUES (1, 'Gaseosa', 'Bebidas', 8, 5.5, 20, 5, 1)")
    db.execute("INSERT INTO movimientos VALUES (1, 1, 20, 'Stock inicial', 'Telma', 1766000000000)")
    db.execute("INSERT INTO cuentas VALUES (1, 'billar', 2, 'Mesa 2', 1, 25, 1, ?, 1766000000000, 1766000600000, 120000, ?)", (REGLA, json.dumps(LINEA)))
    db.execute("INSERT INTO cobros VALUES (1, 1766000000000, '2026-12-17', 'Billar', 'Mesa 1', 34.965, 8, 42.97, 5.5, 'Efectivo', 'Telma', ?)", (json.dumps(LINEA),))
    db.execute("INSERT INTO cobros VALUES (2, 1766100000000, '2026-12-19', 'Venta', 'Gaseosa', 0, 16, 16, 11, 'QR', 'Telma', ?)", (json.dumps(LINEA),))
    db.execute("INSERT INTO reservas VALUES (1, '2099-01-10', 'Salón', 1, 'Ana', '700', 800.5, 300.25, 'x')")
    db.commit()
    db.close()
    return carpeta


def test_importa_todo_y_comprueba_los_totales(origen, settings, tmp_path):
    settings.FOTOS_DIR = tmp_path / 'fotos-nuevas'
    settings.FOTOS_DIR.mkdir()
    r = importar(origen)
    assert r['usuarios'] == 2 and r['cobros'] == 2 and r['fotos'] == 1 and r['totalCobrado'] == Decimal('58.97')

    assert Config.obtener()['negocio']['nombre'] == 'Mi Oasis' and Config.obtener()['negocio']['whatsapp'] == '591700'   # pasa por las reglas nuevas
    assert 'campoViejo' not in Config.obtener()
    cuenta = Cuenta.objects.get()
    assert (cuenta.mesa, cuenta.precio, cuenta.acumulado_ms, cuenta.regla['bloque']) == (2, Decimal('25.00'), 120000, 15)
    assert cuenta.consumos == [{'producto': 1, 'nombre': 'Gaseosa', 'precio': '8.00', 'costo': '5.50', 'cantidad': 2}]   # el formato que usa el servicio
    assert cuenta.desde.timestamp() == 1766000600 and cuenta.inicio.timestamp() == 1766000000
    cobro = Cobro.objects.get(pk=1)
    assert (cobro.total, cobro.tiempo, str(cobro.dia)) == (Decimal('42.97'), Decimal('34.97'), '2026-12-17')   # 34.965 sube al centavo
    assert Reserva.objects.get().total - Reserva.objects.get().pagado == Decimal('500.25')
    assert Movimiento.objects.get().cuando.timestamp() == 1766000000
    assert (settings.FOTOS_DIR / 'abc123.jpg').is_file() and not (settings.FOTOS_DIR / 'malo.exe').exists()


def test_las_contrasenas_de_antes_siguen_funcionando_y_se_actualizan(origen, settings, tmp_path):
    settings.FOTOS_DIR = tmp_path
    importar(origen)
    duena = Usuario.objects.get(username='dueña')           # los usuarios se guardan en minúsculas (antes no distinguían mayúsculas)
    assert duena.password.startswith('oasis_scrypt$')
    assert not duena.check_password('incorrecta') and duena.password.startswith('oasis_scrypt$')
    assert duena.check_password('mi-clave-vieja')
    duena.refresh_from_db()
    assert not duena.password.startswith('oasis_scrypt$') and duena.check_password('mi-clave-vieja')   # ya con el cifrado normal


def test_se_puede_entrar_por_la_api_con_la_clave_de_antes(origen, cliente, settings, tmp_path):
    settings.FOTOS_DIR = tmp_path
    importar(origen)
    r = cliente.post('/api/entrar', {'usuario': 'caja', 'clave': 'otra-clave'})
    assert r.status_code == 200 and r.json()['usuario']['rol'] == 'cajero'
    assert cliente.post('/api/entrar', {'usuario': 'caja', 'clave': 'otra-clave-mal'}).status_code == 401


def test_no_toca_el_archivo_original(origen, settings, tmp_path):
    settings.FOTOS_DIR = tmp_path
    antes = (origen / 'oasis.db').read_bytes()
    importar(origen)
    assert (origen / 'oasis.db').read_bytes() == antes


def test_rechaza_una_instalacion_con_datos(origen, settings, tmp_path):
    settings.FOTOS_DIR = tmp_path
    Producto.objects.create(nombre='X', precio=1)
    with pytest.raises(ErrorApi, match='ya tiene datos'):
        importar(origen)


def test_si_algo_falla_no_queda_nada_a_medias(origen, settings, tmp_path):
    settings.FOTOS_DIR = tmp_path
    db = sqlite3.connect(origen / 'oasis.db')
    db.execute("UPDATE usuarios SET clave = 'formato-raro' WHERE id = 2")
    db.commit(); db.close()
    with pytest.raises(ErrorApi, match='formato desconocido'):
        importar(origen)
    assert not Usuario.objects.exists() and not Producto.objects.exists()


def test_carpeta_equivocada(tmp_path):
    with pytest.raises(ErrorApi, match='No encuentro'):
        importar(tmp_path)
    with pytest.raises(CommandError, match='No encuentro'):
        call_command('importar_legacy', str(tmp_path), stdout=io.StringIO())


def test_el_comando_muestra_el_resumen(origen, settings, tmp_path):
    settings.FOTOS_DIR = tmp_path
    salida = io.StringIO()
    call_command('importar_legacy', str(origen), stdout=salida)
    assert 'comprobada' in salida.getvalue() and 'totalCobrado: 58.97' in salida.getvalue()
