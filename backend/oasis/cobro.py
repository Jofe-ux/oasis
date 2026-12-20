"""Cálculo del cobro por tiempo. Es la traducción de public/calculo.js de la versión en Node
y debe dar los mismos resultados (ver tests/casos_cobro.json).

Todo el dinero va en Decimal, redondeado a centavos hacia arriba en la mitad."""
from datetime import datetime, timezone as dt_timezone
from decimal import ROUND_HALF_UP, Decimal

from django.utils import timezone

CENTAVO = Decimal('0.01')


def dec(valor):
    """Convierte a Decimal sin arrastrar errores de punto flotante (0.1 + 0.2)."""
    return valor if isinstance(valor, Decimal) else Decimal(str(valor))


def centavos(valor):
    return dec(valor).quantize(CENTAVO, rounding=ROUND_HALF_UP)


def _techo(a, b):
    return -(-a // b)


def transcurrido_ms(acumulado_ms, desde, ahora):
    """Tiempo jugado: lo acumulado antes de la última pausa más el tramo en curso."""
    en_curso = int((ahora - desde).total_seconds() * 1000) if desde else 0
    return acumulado_ms + en_curso


def minutos_cobrados(ms, regla):
    """Se cobra por bloques completos. `tolerancia` perdona minutos al empezar un bloque nuevo
    y `minimo` es lo menos que se cobra. regla: {bloque, minimo, tolerancia} en minutos."""
    bloque = max(1, int(regla['bloque']))
    minutos = _techo(int(ms), 60000)
    bloques = max(0, _techo(minutos - int(regla['tolerancia']), bloque))
    return max(bloques * bloque, int(regla['minimo']))


def importe_tiempo(ms, precio_hora, regla, multiplicador=1):
    return centavos(Decimal(minutos_cobrados(ms, regla)) / 60 * dec(precio_hora) * int(multiplicador))


def precio_vigente(base, especiales, momento):
    """Precio por hora de una tarifa especial vigente (día de la semana y rango horario) o el base.
    El rango puede cruzar la medianoche. `momento` es un datetime con zona horaria."""
    local = timezone.localtime(momento) if timezone.is_aware(momento) else momento
    hhmm = local.strftime('%H:%M')
    hoy = (local.weekday() + 1) % 7      # 0 = domingo, como en la versión en Node
    ayer = (hoy + 6) % 7
    for e in especiales or []:
        dias = e['dias']
        if e['desde'] <= e['hasta']:
            vigente = hoy in dias and e['desde'] <= hhmm < e['hasta']
        else:
            vigente = (hoy in dias and hhmm >= e['desde']) or (ayer in dias and hhmm < e['hasta'])
        if vigente:
            return dec(e['precio'])
    return dec(base)


def a_datetime(milisegundos):
    return datetime.fromtimestamp(milisegundos / 1000, tz=dt_timezone.utc)
