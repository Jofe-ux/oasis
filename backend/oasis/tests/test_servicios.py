import threading
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest
from django.db import connection

from oasis import servicios
from oasis.errores import ErrorApi
from oasis.models import Cobro, Config, Cuenta, Movimiento, Producto, Reserva, Usuario

LA_PAZ = ZoneInfo('America/La_Paz')
T0 = datetime(2026, 12, 11, 16, 0, tzinfo=LA_PAZ)   # viernes
pytestmark = pytest.mark.django_db


@pytest.fixture
def negocio(db):
    config = Config.obtener()
    config['billar'] = {'bloque': 15, 'minimo': 15, 'tolerancia': 0, 'especiales': [],
                        'mesas': [{'id': 1, 'nombre': 'Mesa 1', 'precio': 20}, {'id': 2, 'nombre': 'Mesa 2', 'precio': 25}]}
    config['piscina'] = {'modo': 'persona', 'precio': 10, 'bloque': 60, 'minimo': 60, 'tolerancia': 0}
    Config.guardar(config)
    gaseosa = Producto.objects.create(nombre='Gaseosa', categoria='Bebidas', precio='8.00', costo='5.00', stock=3, minimo=1)
    return gaseosa


@pytest.fixture
def cajero(db):
    return Usuario.objects.create_user(username='caja1', password='x' * 8, nombre='Cajera', rol='cajero')


@pytest.fixture
def admin(db):
    return Usuario.objects.create_user(username='duenio', password='x' * 8, nombre='Dueño', rol='admin')


def error(estado, fn, *a, **k):
    with pytest.raises(ErrorApi) as e:
        fn(*a, **k)
    assert e.value.status_code == estado
    return str(e.value.detail)


def test_mesa_con_consumo_se_cobra_y_deja_el_stock_y_la_caja_correctos(negocio, cajero):
    c = servicios.abrir_billar(1, T0)
    assert c.precio == Decimal('20') and c.desde == T0
    assert error(409, servicios.abrir_billar, 1, T0) == 'La mesa ya está ocupada.'

    servicios.agregar_consumo(cajero, c.pk, negocio.pk, 2, T0)
    negocio.refresh_from_db()
    assert negocio.stock == 1
    assert error(400, servicios.agregar_consumo, cajero, c.pk, negocio.pk, 5) == 'Solo quedan 1 de Gaseosa.'

    cobro = servicios.cobrar(cajero, c.pk, 'QR', ahora=T0 + timedelta(seconds=1))
    assert (cobro.tiempo, cobro.productos, cobro.total, cobro.costo) == (Decimal('5.00'), Decimal('16.00'), Decimal('21.00'), Decimal('10.00'))
    assert cobro.servicio == 'Billar' and cobro.detalle == 'Mesa 1, 1 min' and cobro.dia.isoformat() == '2026-12-11'
    assert cobro.usuario == 'Cajera' and cobro.items[0]['cantidad'] == 2
    assert not Cuenta.objects.exists()
    assert error(409, servicios.cobrar, cajero, c.pk, 'QR') == 'Esa cuenta ya fue cerrada. Actualiza la pantalla.'


def test_pausa_y_reanudacion_solo_cobran_el_tiempo_jugado(negocio, cajero):
    c = servicios.abrir_billar(1, T0)
    servicios.pausar(c.pk, T0 + timedelta(minutes=20))                      # jugó 20 min
    servicios.pausar(c.pk, T0 + timedelta(minutes=50))                      # 30 min de pausa
    cobro = servicios.cobrar(cajero, c.pk, 'Efectivo', ahora=T0 + timedelta(minutes=60))   # 10 min más
    assert cobro.detalle == 'Mesa 1, 30 min' and cobro.total == Decimal('10.00')


def test_el_cliente_paga_el_total_que_se_le_mostro_si_fue_hace_menos_de_5_minutos(negocio, cajero):
    c = servicios.abrir_billar(1, T0)
    mostrado = T0 + timedelta(minutes=30)
    cobro = servicios.cobrar(cajero, c.pk, 'Efectivo', hasta=mostrado, ahora=mostrado + timedelta(minutes=3))
    assert cobro.total == Decimal('10.00')                                  # 30 min, no 33

    c = servicios.abrir_billar(2, T0)
    cobro = servicios.cobrar(cajero, c.pk, 'Efectivo', hasta=T0 + timedelta(minutes=30), ahora=T0 + timedelta(minutes=40))
    assert cobro.total == Decimal('18.75')                                  # el aviso era viejo: 40 min se cobran como 45, a 25


def test_metodo_de_pago_invalido(negocio, cajero):
    c = servicios.abrir_billar(1, T0)
    assert error(400, servicios.cobrar, cajero, c.pk, 'Bitcoin', ahora=T0) == 'Elige un método de pago.'
    assert Cuenta.objects.filter(pk=c.pk).exists()


def test_cambio_de_mesa_conserva_la_tarifa(negocio, cajero):
    c = servicios.abrir_billar(1, T0)
    servicios.abrir_billar(2, T0)
    assert error(409, servicios.mover, c.pk, 2) == 'Esa mesa no está libre.'
    Cuenta.objects.filter(mesa=2).delete()
    servicios.mover(c.pk, 2)
    c.refresh_from_db()
    assert (c.mesa, c.nombre, c.precio) == (2, 'Mesa 2', Decimal('20'))


def test_tarifa_especial_al_abrir(negocio):
    config = Config.obtener()
    config['billar']['especiales'] = [{'nombre': 'Noche', 'dias': [5], 'desde': '18:00', 'hasta': '23:59', 'precio': 30}]
    Config.guardar(config)
    assert servicios.abrir_billar(1, T0).precio == Decimal('20')                              # 16:00
    assert servicios.abrir_billar(2, T0.replace(hour=19)).precio == Decimal('30')             # 19:00


def test_piscina_por_persona_y_bloqueo_por_evento(negocio, cajero):
    c = servicios.abrir_piscina('Familia', 4, T0)
    assert (c.multiplicador, c.personas) == (4, 4)
    assert servicios.cobrar(cajero, c.pk, 'Efectivo', ahora=T0 + timedelta(minutes=10)).total == Decimal('40.00')

    assert error(400, servicios.abrir_piscina, ' ', 1, T0) == 'Escribe un nombre.'
    assert 'Personas' in error(400, servicios.abrir_piscina, 'A', 0, T0)

    Reserva.objects.create(fecha='2026-12-11', paquete='Salón', bloquea_piscina=True, cliente='Ana', total=800)
    assert error(409, servicios.abrir_piscina, 'B', 1, T0) == 'Hoy la piscina está alquilada para un evento.'
    assert servicios.abrir_piscina('B', 1, T0 + timedelta(days=1))                            # otro día sí


def test_piscina_por_grupo_cobra_un_solo_precio(negocio):
    config = Config.obtener()
    config['piscina']['modo'] = 'grupo'
    Config.guardar(config)
    assert servicios.abrir_piscina('Grupo', 10, T0).multiplicador == 1


def test_quitar_consumo_devuelve_el_stock_y_anular_tambien(negocio, cajero, admin):
    c = servicios.abrir_billar(1, T0)
    servicios.agregar_consumo(cajero, c.pk, negocio.pk, 2, T0)
    c.refresh_from_db()
    servicios.quitar_consumo(cajero, c.pk, 0, T0)
    negocio.refresh_from_db()
    assert negocio.stock == 3 and Cuenta.objects.get().consumos == []
    assert error(400, servicios.quitar_consumo, cajero, c.pk, 0, T0) == 'Ese producto no está en la cuenta.'

    servicios.agregar_consumo(cajero, c.pk, negocio.pk, 3, T0)
    # pasaron 6 minutos: el cajero ya no puede anular, el administrador sí
    tarde = T0 + timedelta(minutes=6)
    assert 'solo el administrador' in error(403, servicios.anular, cajero, c.pk, tarde)
    servicios.anular(admin, c.pk, tarde)
    negocio.refresh_from_db()
    assert negocio.stock == 3 and not Cuenta.objects.exists()


def test_el_cajero_puede_anular_en_los_primeros_5_minutos(negocio, cajero):
    c = servicios.abrir_billar(1, T0)
    servicios.anular(cajero, c.pk, T0 + timedelta(minutes=5))
    assert not Cuenta.objects.exists() and not Cobro.objects.exists()


def test_venta_directa_y_venta_que_falla_a_medias_no_descuenta_nada(negocio, cajero):
    gaseosa = negocio
    papas = Producto.objects.create(nombre='Papas', precio='12.00', costo='7.00', stock=5)
    assert error(400, servicios.vender, cajero, [{'producto': gaseosa.pk, 'cantidad': 1}, {'producto': gaseosa.pk, 'cantidad': 3}], 'Efectivo', T0)
    gaseosa.refresh_from_db()
    assert gaseosa.stock == 3 and not Movimiento.objects.exists() and not Cobro.objects.exists()

    cobro = servicios.vender(cajero, [{'producto': gaseosa.pk, 'cantidad': 2}, {'producto': papas.pk, 'cantidad': 1}], 'Efectivo', T0)
    assert cobro.total == Decimal('28.00') and cobro.servicio == 'Venta' and cobro.detalle == '2 × Gaseosa, 1 × Papas'
    assert (cobro.costo, cobro.productos) == (Decimal('17.00'), Decimal('28.00'))
    gaseosa.refresh_from_db()
    assert gaseosa.stock == 1 and Movimiento.objects.count() == 2
    assert error(400, servicios.vender, cajero, [], 'Efectivo', T0) == 'Agrega productos a la venta.'


def test_el_precio_cobrado_es_el_del_momento_aunque_cambie_despues(negocio, cajero):
    c = servicios.abrir_billar(1, T0)
    servicios.agregar_consumo(cajero, c.pk, negocio.pk, 1, T0)
    negocio.precio = Decimal('99.00')
    negocio.save()
    assert servicios.cobrar(cajero, c.pk, 'Efectivo', ahora=T0).productos == Decimal('8.00')


def test_ajuste_de_stock(negocio, admin):
    servicios.ajustar_stock(admin, negocio.pk, 10, '', T0)
    servicios.ajustar_stock(admin, negocio.pk, -2, 'Se venció', T0)
    negocio.refresh_from_db()
    assert negocio.stock == 11
    assert list(Movimiento.objects.values_list('motivo', flat=True)) == ['Se venció', 'Compra']
    assert error(400, servicios.ajustar_stock, admin, negocio.pk, -12, '', T0)
    assert error(400, servicios.ajustar_stock, admin, negocio.pk, 0, '', T0)
    assert error(400, servicios.ajustar_stock, admin, 9999, 1, '', T0) == 'Ese producto no existe.'


def test_producto_oculto_no_se_puede_vender(negocio, cajero):
    negocio.activo = False
    negocio.save()
    assert error(400, servicios.vender, cajero, [{'producto': negocio.pk, 'cantidad': 1}], 'Efectivo', T0) == 'Ese producto no existe.'


# ---------- dos cajeros a la vez ----------

def en_paralelo(tarea, n=2):
    resultados, barrera = [], threading.Barrier(n)

    def correr():
        try:
            barrera.wait()
            resultados.append(('ok', tarea()))
        except ErrorApi as e:
            resultados.append(('error', e.status_code))
        finally:
            connection.close()

    hilos = [threading.Thread(target=correr) for _ in range(n)]
    [h.start() for h in hilos]
    [h.join() for h in hilos]
    return resultados


@pytest.mark.django_db(transaction=True)
def test_dos_cajeros_no_pueden_cobrar_la_misma_cuenta():
    config = Config.obtener()
    config['billar']['mesas'] = [{'id': 1, 'nombre': 'Mesa 1', 'precio': 20}]
    Config.guardar(config)
    usuario = Usuario.objects.create_user(username='caja1', password='x' * 8, nombre='Cajera')
    c = servicios.abrir_billar(1, T0)
    resultados = en_paralelo(lambda: servicios.cobrar(usuario, c.pk, 'Efectivo', ahora=T0 + timedelta(minutes=30)))
    assert sorted(r[0] for r in resultados) == ['error', 'ok']
    assert Cobro.objects.count() == 1


@pytest.mark.django_db(transaction=True)
def test_dos_cajeros_no_pueden_vender_la_ultima_unidad():
    usuario = Usuario.objects.create_user(username='caja1', password='x' * 8, nombre='Cajera')
    p = Producto.objects.create(nombre='Gaseosa', precio='8.00', costo='5.00', stock=1)
    resultados = en_paralelo(lambda: servicios.vender(usuario, [{'producto': p.pk, 'cantidad': 1}], 'Efectivo'), n=4)
    assert sorted(r[0] for r in resultados) == ['error', 'error', 'error', 'ok']
    p.refresh_from_db()
    assert p.stock == 0 and Cobro.objects.count() == 1 and Movimiento.objects.count() == 1


@pytest.mark.django_db(transaction=True)
def test_dos_cajeros_no_pueden_abrir_la_misma_mesa():
    config = Config.obtener()
    config['billar']['mesas'] = [{'id': 1, 'nombre': 'Mesa 1', 'precio': 20}]
    Config.guardar(config)
    resultados = en_paralelo(lambda: servicios.abrir_billar(1))
    assert sorted(r[0] for r in resultados) == ['error', 'ok'] and Cuenta.objects.count() == 1
