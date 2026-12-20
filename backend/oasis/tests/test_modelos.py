from decimal import Decimal

import pytest
from django.db import IntegrityError, transaction

from oasis.config_inicial import CONFIG_INICIAL
from oasis.models import Config, Cuenta, Producto, Reserva

pytestmark = pytest.mark.django_db


def test_la_configuracion_arranca_con_los_valores_iniciales_y_se_puede_cambiar():
    assert Config.obtener() == CONFIG_INICIAL
    cambio = Config.obtener()
    cambio['billar']['mesas'] = [{'id': 1, 'nombre': 'Mesa 1', 'precio': 20}]
    Config.guardar(cambio)
    assert Config.obtener()['billar']['mesas'][0]['precio'] == 20
    assert Config.objects.count() == 1
    assert CONFIG_INICIAL['billar']['mesas'] == []   # los valores iniciales no se ensucian


def test_el_stock_no_puede_quedar_negativo():
    p = Producto.objects.create(nombre='Gaseosa', precio=8, costo=5, stock=1)
    with pytest.raises(IntegrityError), transaction.atomic():
        Producto.objects.filter(pk=p.pk).update(stock=-1)


def test_una_mesa_no_puede_tener_dos_cuentas_abiertas():
    base = dict(tipo='billar', nombre='Mesa 1', precio=Decimal('20'), regla={'bloque': 15, 'minimo': 15, 'tolerancia': 0})
    Cuenta.objects.create(mesa=1, **base)
    with pytest.raises(IntegrityError), transaction.atomic():
        Cuenta.objects.create(mesa=1, **base)
    # las cuentas de piscina no tienen mesa y pueden ser muchas
    Cuenta.objects.create(tipo='piscina', nombre='A', precio=10, regla={}, mesa=None)
    Cuenta.objects.create(tipo='piscina', nombre='B', precio=10, regla={}, mesa=None)


def test_una_reserva_por_dia_y_no_se_paga_de_mas():
    datos = dict(paquete='Salón', bloquea_piscina=True, cliente='C', total=800)
    Reserva.objects.create(fecha='2099-01-10', pagado=300, **datos)
    with pytest.raises(IntegrityError), transaction.atomic():
        Reserva.objects.create(fecha='2099-01-10', **datos)
    with pytest.raises(IntegrityError), transaction.atomic():
        Reserva.objects.create(fecha='2099-01-11', pagado=801, **datos)
