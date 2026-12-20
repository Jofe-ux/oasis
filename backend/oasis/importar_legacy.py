"""Pasa los datos de la versión anterior (Node, SQLite) a esta base de datos.
Trabaja sobre una copia del archivo original, que nunca se toca. Al terminar compara cuentas y
totales de las dos bases; si algo no coincide, deshace todo."""
import json
import re
import shutil
import sqlite3
import tempfile
from datetime import datetime, timezone as dt_timezone
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from django.conf import settings
from django.db import transaction

from .errores import ErrorApi
from .fotos_nombres import NOMBRE_FOTO
from .hashers import ScryptNodeHasher
from .models import Cobro, Config, Cuenta, Movimiento, Producto, Reserva, Usuario
from .config_inicial import CONFIG_INICIAL
from .validar_config import SECCIONES

CENTAVO = Decimal('0.01')


def dinero(valor):
    return Decimal(repr(float(valor))).quantize(CENTAVO, rounding=ROUND_HALF_UP)


def instante(ms):
    return datetime.fromtimestamp(ms / 1000, tz=dt_timezone.utc)


def _copiar_origen(carpeta):
    """Copia oasis.db (y su registro WAL, si lo hay) a una carpeta temporal para leerla sin riesgo."""
    origen = Path(carpeta) / 'oasis.db'
    if not origen.is_file():
        raise ErrorApi(f'No encuentro {origen}. Indica la carpeta que tiene el archivo oasis.db de la versión anterior.')
    temporal = Path(tempfile.mkdtemp(prefix='oasis-legacy-'))
    for sufijo in ('', '-wal', '-shm'):
        if (Path(str(origen) + sufijo)).exists():
            shutil.copy2(str(origen) + sufijo, temporal / ('oasis.db' + sufijo))
    return temporal


def _configuracion(datos):
    """La configuración vieja pasa por las mismas reglas de validación que la nueva."""
    viejo = json.loads(datos)
    resultado = json.loads(json.dumps(CONFIG_INICIAL))
    for seccion, valor in viejo.items():
        validar = SECCIONES.get(seccion)
        if validar is None:
            continue
        try:
            resultado[seccion] = validar(valor)
        except ErrorApi as e:
            raise ErrorApi(f'La configuración «{seccion}» de la versión anterior no es válida: {e.detail}')
    return resultado


def _linea(l):
    return {**l, 'precio': str(dinero(l['precio'])), 'costo': str(dinero(l['costo']))}


@transaction.atomic
def importar(carpeta):
    for modelo in (Usuario, Producto, Movimiento, Cuenta, Cobro, Reserva):
        if modelo.objects.exists():
            raise ErrorApi('Esta instalación ya tiene datos. Importa solo en una instalación vacía.', 409)

    temporal = _copiar_origen(carpeta)
    db = sqlite3.connect(temporal / 'oasis.db')
    db.row_factory = sqlite3.Row
    try:
        todos = lambda sql: db.execute(sql).fetchall()

        for u in todos('SELECT * FROM usuarios ORDER BY id'):
            try:
                clave = ScryptNodeHasher.desde_formato_node(u['clave'])
            except ValueError:
                raise ErrorApi(f'La contraseña de «{u["usuario"]}» tiene un formato desconocido.')
            Usuario.objects.create(id=u['id'], username=u['usuario'].lower(), nombre=u['nombre'], rol=u['rol'], password=clave)

        fila = db.execute('SELECT datos FROM config WHERE id = 1').fetchone()
        if fila:
            Config.guardar(_configuracion(fila['datos']))

        for p in todos('SELECT * FROM productos ORDER BY id'):
            Producto.objects.create(id=p['id'], nombre=p['nombre'], categoria=p['categoria'], precio=dinero(p['precio']), costo=dinero(p['costo']),
                                    stock=p['stock'], minimo=p['minimo'], activo=bool(p['activo']))
        for m in todos('SELECT * FROM movimientos ORDER BY id'):
            Movimiento.objects.create(id=m['id'], producto_id=m['producto_id'], cantidad=m['cantidad'], motivo=m['motivo'], usuario=m['usuario'], cuando=instante(m['cuando']))
        for c in todos('SELECT * FROM cuentas ORDER BY id'):
            Cuenta.objects.create(id=c['id'], tipo=c['tipo'], mesa=c['mesa'], nombre=c['nombre'], personas=c['personas'], precio=dinero(c['precio']),
                                  multiplicador=c['multiplicador'], regla=json.loads(c['regla']), inicio=instante(c['inicio']),
                                  desde=instante(c['desde']) if c['desde'] is not None else None, acumulado_ms=c['acumulado'],
                                  consumos=[_linea(l) for l in json.loads(c['consumos'])])
        for c in todos('SELECT * FROM cobros ORDER BY id'):
            Cobro.objects.create(id=c['id'], cuando=instante(c['cuando']), dia=c['dia'], servicio=c['servicio'], detalle=c['detalle'], tiempo=dinero(c['tiempo']),
                                 productos=dinero(c['productos']), total=dinero(c['total']), costo=dinero(c['costo']), metodo=c['metodo'], usuario=c['usuario'],
                                 items=[_linea(l) for l in json.loads(c['items'])])
        for r in todos('SELECT * FROM reservas ORDER BY id'):
            Reserva.objects.create(id=r['id'], fecha=r['fecha'], paquete=r['paquete'], bloquea_piscina=bool(r['bloquea_piscina']), cliente=r['cliente'],
                                   telefono=r['telefono'], total=dinero(r['total']), pagado=dinero(r['pagado']), nota=r['nota'])

        resumen = _comprobar(db)

        fotos = 0
        origen_fotos = Path(carpeta) / 'fotos'
        if origen_fotos.is_dir():
            for f in origen_fotos.iterdir():
                if f.is_file() and NOMBRE_FOTO.fullmatch(f.name):
                    shutil.copy2(f, settings.FOTOS_DIR / f.name)
                    fotos += 1
        resumen['fotos'] = fotos
        return resumen
    finally:
        db.close()
        shutil.rmtree(temporal, ignore_errors=True)


def _comprobar(db):
    """Compara lo importado con lo que había. Cualquier diferencia cancela la importación."""
    from django.db.models import Count, Sum

    def suma_vieja(columna, tabla='cobros'):
        return sum((dinero(r[0]) for r in db.execute(f'SELECT {columna} FROM {tabla}')), Decimal(0))

    resumen = {}
    for tabla, modelo in (('usuarios', Usuario), ('productos', Producto), ('movimientos', Movimiento), ('cuentas', Cuenta), ('cobros', Cobro), ('reservas', Reserva)):
        antes = db.execute(f'SELECT COUNT(*) FROM {tabla}').fetchone()[0]
        despues = modelo.objects.count()
        if antes != despues:
            raise ErrorApi(f'No coincide la cantidad de {tabla}: antes {antes}, ahora {despues}.')
        resumen[tabla] = despues

    for campo in ('total', 'costo', 'tiempo', 'productos'):
        antes = suma_vieja(campo)
        despues = Cobro.objects.aggregate(s=Sum(campo))['s'] or Decimal(0)
        if antes != despues:
            raise ErrorApi(f'No coincide la suma de «{campo}» en los cobros: antes {antes}, ahora {despues}.')
    resumen['totalCobrado'] = suma_vieja('total')

    por_dia_antes = {d: dinero(t) for d, t in db.execute('SELECT dia, ROUND(SUM(ROUND(total, 2)), 2) FROM cobros GROUP BY dia')}
    por_dia_ahora = {d: t for d, t in Cobro.objects.values_list('dia').annotate(t=Sum('total'))}
    if {str(k): v for k, v in por_dia_ahora.items()} != {k: v for k, v in por_dia_antes.items()}:
        raise ErrorApi('No coinciden los totales por día.')

    for stock, nombre in db.execute('SELECT stock, nombre FROM productos'):
        if Producto.objects.get(nombre=nombre).stock != stock:
            raise ErrorApi(f'No coincide el stock de «{nombre}».')
    for saldo_antes, fecha in db.execute('SELECT total - pagado, fecha FROM reservas'):
        r = Reserva.objects.get(fecha=fecha)
        if r.total - r.pagado != dinero(saldo_antes):
            raise ErrorApi(f'No coincide el saldo de la reserva del {fecha}.')
    return resumen
