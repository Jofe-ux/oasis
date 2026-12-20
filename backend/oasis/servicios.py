"""Operaciones del negocio: abrir y cobrar mesas y piscina, vender y mover el inventario.

Cada función pública es una transacción: o se hace todo o no se hace nada. La base de datos
toma el candado al empezar (ver `transaction_mode` en settings), así que dos cajeros no
pueden cobrar la misma cuenta ni descontar el mismo stock a la vez.

Dinero: Decimal. Las líneas de producto se guardan en JSON con el precio y el costo como
texto ("8.00") para no perder centavos; la API los entrega como números."""
from datetime import date, timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone

from .cobro import centavos, dec, importe_tiempo, precio_vigente, transcurrido_ms
from .errores import ErrorApi
from .models import Cobro, Config, Cuenta, Movimiento, Producto, Reserva
from .validaciones import entero, texto
from .validar_config import numero

CINCO_MINUTOS = timedelta(minutes=5)


def _ahora(ahora):
    return ahora or timezone.now()


def _cuenta(cuenta_id):
    c = Cuenta.objects.filter(pk=cuenta_id).first()
    if c is None:
        raise ErrorApi('Esa cuenta ya fue cerrada. Actualiza la pantalla.', 409)
    return c


def _metodo(metodo):
    if metodo not in Config.obtener()['metodosPago']:
        raise ErrorApi('Elige un método de pago.')
    return metodo


# ---------- inventario ----------

def mover_stock(usuario, producto_id, cantidad, motivo, ahora=None):
    Producto.objects.filter(pk=producto_id).update(stock=F('stock') + cantidad)
    Movimiento.objects.create(producto_id=producto_id, cantidad=cantidad, motivo=motivo,
                              usuario=usuario.nombre, cuando=_ahora(ahora))


def sacar_stock(usuario, producto_id, cantidad, motivo, ahora=None):
    """Descuenta del inventario y devuelve la línea de venta con el precio del momento."""
    p = Producto.objects.filter(pk=producto_id, activo=True).first() if isinstance(producto_id, int) else None
    if p is None:
        raise ErrorApi('Ese producto no existe.')
    n = entero(cantidad, 1, 1000, 'Cantidad')
    # El filtro por stock hace la resta segura aunque algo se cuele entre la lectura y la escritura.
    if not Producto.objects.filter(pk=p.pk, stock__gte=n).update(stock=F('stock') - n):
        p.refresh_from_db()
        raise ErrorApi(f'Solo quedan {p.stock} de {p.nombre}.')
    Movimiento.objects.create(producto=p, cantidad=-n, motivo=motivo, usuario=usuario.nombre, cuando=_ahora(ahora))
    return {'producto': p.pk, 'nombre': p.nombre, 'precio': str(p.precio), 'costo': str(p.costo), 'cantidad': n}


@transaction.atomic
def ajustar_stock(usuario, producto_id, cantidad, motivo='', ahora=None):
    p = Producto.objects.filter(pk=producto_id).first() if isinstance(producto_id, int) else None
    if p is None:
        raise ErrorApi('Ese producto no existe.')
    n = entero(cantidad, -100000, 100000, 'Cantidad')
    if not n or p.stock + n < 0:
        raise ErrorApi('La cantidad dejaría el stock en negativo o no cambia nada.')
    mover_stock(usuario, p.pk, n, texto(motivo, 80) or ('Compra' if n > 0 else 'Ajuste'), ahora)


# ---------- cuentas abiertas ----------

@transaction.atomic
def abrir_billar(mesa_id, ahora=None):
    ahora = _ahora(ahora)
    billar = Config.obtener()['billar']
    mesa = next((m for m in billar['mesas'] if m['id'] == mesa_id), None) if isinstance(mesa_id, int) else None
    if mesa is None:
        raise ErrorApi('Esa mesa no existe.')
    if Cuenta.objects.filter(mesa=mesa['id']).exists():
        raise ErrorApi('La mesa ya está ocupada.', 409)
    regla = {k: billar[k] for k in ('bloque', 'minimo', 'tolerancia')}
    try:
        return Cuenta.objects.create(tipo='billar', mesa=mesa['id'], nombre=mesa['nombre'], regla=regla, inicio=ahora, desde=ahora,
                                     precio=precio_vigente(mesa['precio'], billar['especiales'], ahora))
    except IntegrityError:
        raise ErrorApi('La mesa ya está ocupada.', 409)


def piscina_alquilada(dia):
    return Reserva.objects.filter(fecha=dia, bloquea_piscina=True).first()


@transaction.atomic
def abrir_piscina(nombre, personas, ahora=None):
    ahora = _ahora(ahora)
    if piscina_alquilada(timezone.localdate(ahora)):
        raise ErrorApi('Hoy la piscina está alquilada para un evento.', 409)
    piscina = Config.obtener()['piscina']
    personas = entero(personas, 1, 500, 'Personas')
    nombre = texto(nombre, 40)
    if not nombre:
        raise ErrorApi('Escribe un nombre.')
    regla = {k: piscina[k] for k in ('bloque', 'minimo', 'tolerancia')}
    return Cuenta.objects.create(tipo='piscina', nombre=nombre, personas=personas, precio=dec(piscina['precio']), regla=regla,
                                 multiplicador=personas if piscina['modo'] == 'persona' else 1, inicio=ahora, desde=ahora)


@transaction.atomic
def pausar(cuenta_id, ahora=None):
    """Alterna entre pausar y seguir."""
    ahora = _ahora(ahora)
    c = _cuenta(cuenta_id)
    if c.desde:
        c.acumulado_ms = transcurrido_ms(c.acumulado_ms, c.desde, ahora)
        c.desde = None
    else:
        c.desde = ahora
    c.save(update_fields=['acumulado_ms', 'desde'])


@transaction.atomic
def mover(cuenta_id, mesa_id):
    c = _cuenta(cuenta_id)
    mesa = next((m for m in Config.obtener()['billar']['mesas'] if m['id'] == mesa_id), None) if isinstance(mesa_id, int) else None
    if c.tipo != 'billar' or mesa is None or Cuenta.objects.filter(mesa=mesa['id']).exists():
        raise ErrorApi('Esa mesa no está libre.', 409)
    c.mesa, c.nombre = mesa['id'], mesa['nombre']
    c.save(update_fields=['mesa', 'nombre'])


@transaction.atomic
def agregar_consumo(usuario, cuenta_id, producto_id, cantidad, ahora=None):
    c = _cuenta(cuenta_id)
    c.consumos = [*c.consumos, sacar_stock(usuario, producto_id, cantidad, f'Consumo en {c.nombre}', ahora)]
    c.save(update_fields=['consumos'])


@transaction.atomic
def quitar_consumo(usuario, cuenta_id, indice, ahora=None):
    c = _cuenta(cuenta_id)
    if not isinstance(indice, int) or isinstance(indice, bool) or not 0 <= indice < len(c.consumos):
        raise ErrorApi('Ese producto no está en la cuenta.')
    linea = c.consumos.pop(indice)
    mover_stock(usuario, linea['producto'], linea['cantidad'], f'Quitado de {c.nombre}', ahora)
    c.save(update_fields=['consumos'])


def importes(c, momento):
    """Lo que debe pagar la cuenta si se cierra en `momento`."""
    ms = transcurrido_ms(c.acumulado_ms, c.desde, momento)
    tiempo = importe_tiempo(ms, c.precio, c.regla, c.multiplicador)
    productos = centavos(sum((dec(i['precio']) * i['cantidad'] for i in c.consumos), Decimal(0)))
    return {'ms': ms, 'tiempo': tiempo, 'productos': productos, 'total': tiempo + productos}


def _registrar(usuario, servicio, detalle, total, metodo, ahora, tiempo=Decimal(0), items=()):
    productos = centavos(sum((dec(i['precio']) * i['cantidad'] for i in items), Decimal(0)))
    costo = centavos(sum((dec(i['costo']) * i['cantidad'] for i in items), Decimal(0)))
    return Cobro.objects.create(cuando=ahora, dia=timezone.localdate(ahora), servicio=servicio, detalle=detalle, tiempo=tiempo,
                                productos=productos, total=total, costo=costo, metodo=metodo, usuario=usuario.nombre, items=list(items))


@transaction.atomic
def cobrar(usuario, cuenta_id, metodo, hasta=None, ahora=None):
    """Cierra la cuenta y registra el cobro. `hasta` es el momento en que se le mostró el total
    al cliente: se respeta si fue hace 5 minutos o menos, para que pague lo que vio."""
    ahora = _ahora(ahora)
    metodo = _metodo(metodo)
    c = _cuenta(cuenta_id)
    momento = ahora
    if hasta and ahora - CINCO_MINUTOS < hasta <= ahora:
        momento = max(hasta, c.desde) if c.desde else hasta
    i = importes(c, momento)
    minutos = -(-i['ms'] // 60000)
    detalle = f"{c.nombre}{f' ({c.personas} pers.)' if c.tipo == 'piscina' else ''}, {minutos} min"
    cobro = _registrar(usuario, 'Billar' if c.tipo == 'billar' else 'Piscina', detalle, i['total'], metodo, ahora, i['tiempo'], c.consumos)
    c.delete()
    return cobro


@transaction.atomic
def anular(usuario, cuenta_id, ahora=None):
    """No cobra nada y devuelve los productos al inventario. El cajero solo puede en los
    primeros 5 minutos, para que nadie borre tiempo jugado sin cobrar."""
    ahora = _ahora(ahora)
    c = _cuenta(cuenta_id)
    if not usuario.es_admin and transcurrido_ms(c.acumulado_ms, c.desde, ahora) > 5 * 60000:
        raise ErrorApi('Pasados 5 minutos, solo el administrador puede anular.', 403)
    for linea in c.consumos:
        mover_stock(usuario, linea['producto'], linea['cantidad'], f'Anulación de {c.nombre}', ahora)
    c.delete()


@transaction.atomic
def vender(usuario, items, metodo, ahora=None):
    """Venta directa de productos. Todo o nada: si una línea falla, no se descuenta ninguna."""
    ahora = _ahora(ahora)
    if not isinstance(items, list) or not items:
        raise ErrorApi('Agrega productos a la venta.')
    metodo = _metodo(metodo)
    lineas = [sacar_stock(usuario, x.get('producto'), x.get('cantidad'), 'Venta', ahora) for x in items[:100] if isinstance(x, dict)]
    if not lineas:
        raise ErrorApi('Agrega productos a la venta.')
    total = centavos(sum((dec(i['precio']) * i['cantidad'] for i in lineas), Decimal(0)))
    detalle = ', '.join(f"{i['cantidad']} × {i['nombre']}" for i in lineas)
    return _registrar(usuario, 'Venta', detalle, total, metodo, ahora, items=lineas)


@transaction.atomic
def guardar_producto(usuario, datos, ahora=None):
    """Crea un producto (con su stock inicial) o edita uno existente."""
    nombre = texto(datos.get('nombre'), 60)
    if not nombre:
        raise ErrorApi('Escribe el nombre del producto.')
    campos = {'nombre': nombre, 'categoria': texto(datos.get('categoria'), 30) or 'Otros',
              'precio': centavos(numero(datos.get('precio'), 0, 100000, 'Precio')),
              'costo': centavos(numero(datos.get('costo'), 0, 100000, 'Costo')),
              'minimo': entero(datos.get('minimo'), 0, 100000, 'Stock mínimo'),
              'activo': datos.get('activo') is not False}
    if datos.get('id') is not None:
        if not Producto.objects.filter(pk=datos['id']).update(**campos):
            raise ErrorApi('Ese producto no existe.')
        return
    stock = entero(datos.get('stock') or 0, 0, 100000, 'Stock inicial')
    p = Producto.objects.create(**campos)
    if stock:
        mover_stock(usuario, p.pk, stock, 'Stock inicial', ahora)


# ---------- reservas del salón ----------

@transaction.atomic
def crear_reserva(usuario, datos, ahora=None):
    ahora = _ahora(ahora)
    hoy = timezone.localdate(ahora)
    try:
        fecha = date.fromisoformat(texto(datos.get('fecha'), 10))
    except ValueError:
        fecha = None
    if fecha is None or fecha < hoy:
        raise ErrorApi('Elige una fecha desde hoy.')
    paquete = next((p for p in Config.obtener()['paquetes'] if p['nombre'] == datos.get('paquete')), None)
    if paquete is None:
        raise ErrorApi('Elige un paquete.')
    if Reserva.objects.filter(fecha=fecha).exists():
        raise ErrorApi('Esa fecha ya está reservada.', 409)
    if paquete['bloqueaPiscina'] and fecha == hoy and Cuenta.objects.filter(tipo='piscina').exists():
        raise ErrorApi('Hay personas en la piscina. Cóbralas antes de alquilar hoy.', 409)
    cliente = texto(datos.get('cliente'), 60)
    if not cliente:
        raise ErrorApi('Escribe el nombre del cliente.')
    total = centavos(numero(datos.get('total'), 0, 1000000, 'Precio total'))
    adelanto = centavos(numero(datos.get('adelanto') or 0, 0, float(total), 'Adelanto'))
    reserva = Reserva.objects.create(fecha=fecha, paquete=paquete['nombre'], bloquea_piscina=paquete['bloqueaPiscina'], cliente=cliente,
                                     telefono=texto(datos.get('telefono'), 20), total=total, pagado=adelanto, nota=texto(datos.get('nota'), 200))
    if adelanto:
        _registrar(usuario, 'Eventos', f'Adelanto de {cliente}, {fecha.isoformat()}', adelanto, _metodo(datos.get('metodo')), ahora)
    return reserva


@transaction.atomic
def pagar_reserva(usuario, reserva_id, monto, metodo, ahora=None):
    ahora = _ahora(ahora)
    r = Reserva.objects.filter(pk=reserva_id).first()
    if r is None or r.pagado >= r.total:
        raise ErrorApi('Esa reserva no tiene saldo.', 409)
    monto = centavos(numero(monto, 0.01, float(r.total - r.pagado), 'Monto'))
    metodo = _metodo(metodo)
    r.pagado += monto
    r.save(update_fields=['pagado'])
    _registrar(usuario, 'Eventos', f'Pago de {r.cliente}, {r.fecha.isoformat()}', monto, metodo, ahora)


def anular_reserva(reserva_id):
    """Libera la fecha. Lo ya cobrado sigue registrado en caja."""
    Reserva.objects.filter(pk=reserva_id).delete()
