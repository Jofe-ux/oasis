import json
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from oasis.cobro import importe_tiempo, minutos_cobrados, precio_vigente, transcurrido_ms

LA_PAZ = ZoneInfo('America/La_Paz')
MIN = 60000
CASOS = json.loads((Path(__file__).parent / 'casos_cobro.json').read_text(encoding='utf-8'))


def test_cobro_por_fraccion_minimo_y_tolerancia():
    r = {'bloque': 15, 'minimo': 30, 'tolerancia': 5}
    assert importe_tiempo(1 * MIN, 20, r) == Decimal('10.00')    # mínimo 30 min
    assert importe_tiempo(35 * MIN, 20, r) == Decimal('10.00')   # dentro de la tolerancia
    assert importe_tiempo(36 * MIN, 20, r) == Decimal('15.00')
    assert importe_tiempo(90 * MIN, 20, {'bloque': 1, 'minimo': 0, 'tolerancia': 0}, 3) == Decimal('90.00')


def test_el_dinero_no_arrastra_errores_de_punto_flotante():
    # 0.1 + 0.2 no es 0.3 en flotantes; aquí 3 personas a 0.10 la hora durante una hora sí da 0.30.
    assert importe_tiempo(60 * MIN, 0.1, {'bloque': 60, 'minimo': 0, 'tolerancia': 0}, 3) == Decimal('0.30')
    # la mitad de un centavo sube
    assert importe_tiempo(30 * MIN, '0.03', {'bloque': 30, 'minimo': 0, 'tolerancia': 0}) == Decimal('0.02')


def test_tarifa_especial_que_cruza_medianoche():
    especiales = [{'dias': [5], 'desde': '22:00', 'hasta': '02:00', 'precio': 30}]
    en = lambda *a: datetime(*a, tzinfo=LA_PAZ)
    assert precio_vigente(20, especiales, en(2026, 12, 11, 23, 0)) == 30     # viernes
    assert precio_vigente(20, especiales, en(2026, 12, 12, 1, 0)) == 30      # madrugada del sábado
    assert precio_vigente(20, especiales, en(2026, 12, 12, 23, 0)) == 20
    assert precio_vigente(20, [], en(2026, 12, 12, 23, 0)) == 20


def test_la_hora_se_toma_en_hora_de_bolivia_aunque_llegue_en_utc():
    especiales = [{'dias': [5], 'desde': '22:00', 'hasta': '23:59', 'precio': 30}]
    utc = datetime(2026, 12, 12, 3, 0, tzinfo=ZoneInfo('UTC'))   # viernes 23:00 en Bolivia
    assert precio_vigente(20, especiales, utc) == 30


def test_transcurrido_suma_lo_acumulado_y_el_tramo_en_curso():
    inicio = datetime(2026, 12, 11, 20, 0, tzinfo=LA_PAZ)
    assert transcurrido_ms(5000, None, inicio) == 5000
    assert transcurrido_ms(5000, inicio, datetime(2026, 12, 11, 20, 1, tzinfo=LA_PAZ)) == 65000


def _es_medio_centavo(caso):
    """True si el importe exacto cae justo en medio centavo (por ejemplo 34,965)."""
    exacto = Decimal(minutos_cobrados(caso['ms'], caso['regla'])) / 60 * Decimal(str(caso['precio'])) * caso['multiplicador']
    return (exacto * 100) % 1 == Decimal('0.5')


@pytest.mark.parametrize('caso', CASOS['tiempos'], ids=lambda c: f"ms{c['ms']}-{c['regla']['bloque']}")
def test_mismo_resultado_que_la_version_en_node_tiempos(caso):
    assert minutos_cobrados(caso['ms'], caso['regla']) == caso['minutos']
    esperado = Decimal(str(caso['importe'])).quantize(Decimal('0.01'))
    obtenido = importe_tiempo(caso['ms'], caso['precio'], caso['regla'], caso['multiplicador'])
    if _es_medio_centavo(caso):
        # Única diferencia aceptada: la versión en Node usa decimales binarios y a veces baja un
        # centavo (34,965 daba 34,96). Aquí siempre sube, que es lo correcto.
        assert obtenido - esperado in (0, Decimal('0.01'))
    else:
        assert obtenido == esperado


@pytest.mark.parametrize('caso', CASOS['tarifas'], ids=lambda c: c['momento'])
def test_mismo_resultado_que_la_version_en_node_tarifas(caso):
    momento = datetime.fromisoformat(caso['momento'])
    assert precio_vigente(caso['base'], caso['especiales'], momento) == Decimal(str(caso['precio']))


def test_a_datetime_convierte_milisegundos_a_un_instante_con_zona():
    from oasis.cobro import a_datetime
    momento = a_datetime(1_700_000_000_123)
    assert momento.utcoffset().total_seconds() == 0 and int(momento.timestamp() * 1000) == 1_700_000_000_123
