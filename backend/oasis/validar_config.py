"""Limpia lo que llega del panel: solo se guardan campos conocidos y con el tipo correcto.
Traducción de lib/validar-config.js de la versión en Node (mismos límites y mensajes)."""
import re

from .errores import ErrorApi
from .validaciones import entero, texto

ASCII = re.ASCII


def _obj(x):
    return x if isinstance(x, dict) else {}


def _lista(v, maximo):
    return v[:maximo] if isinstance(v, list) else []


def _verdadero(v):
    return v not in (None, False, 0, '')


def numero(v, minimo, maximo, nombre):
    try:
        if isinstance(v, bool) or v is None or v == '':
            raise ValueError
        n = float(v)
        if not minimo <= n <= maximo:
            raise ValueError
    except (TypeError, ValueError):
        raise ErrorApi(f'{nombre}: escribe un número entre {minimo} y {maximo}.')
    return int(n) if n == int(n) else n


def _foto(v):
    return v if isinstance(v, str) and re.fullmatch(r'/(fotos|img)/[\w.-]+', v, ASCII) else ''


def _color(v, defecto):
    return v if isinstance(v, str) and re.fullmatch(r'#[0-9a-fA-F]{6}', v) else defecto


def _enlace(v):
    t = texto(v, 300)
    return t if re.match(r'https://', t, re.I) else ''


def _hora(v):
    return v if isinstance(v, str) and re.fullmatch(r'([01]\d|2[0-3]):[0-5]\d', v) else '00:00'


def _regla(v, nombre):
    return {
        'bloque': entero(v.get('bloque'), 1, 1440, f'{nombre}, fracción'),
        'minimo': entero(v.get('minimo'), 0, 1440, f'{nombre}, mínimo'),
        'tolerancia': entero(v.get('tolerancia'), 0, 1439, f'{nombre}, tolerancia'),
    }


def negocio(v):
    v = _obj(v)
    coordenadas = v.get('coordenadas')
    return {
        'nombre': texto(v.get('nombre'), 40) or 'Oasis', 'eslogan': texto(v.get('eslogan'), 90),
        'descripcion': texto(v.get('descripcion'), 300), 'telefono': texto(v.get('telefono'), 20),
        'whatsapp': re.sub(r'\D', '', texto(v.get('whatsapp'), 20), flags=ASCII), 'direccion': texto(v.get('direccion'), 120),
        'mapa': _enlace(v.get('mapa')),
        'coordenadas': coordenadas if isinstance(coordenadas, str) and re.fullmatch(r'-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?', coordenadas) else '',
        'facebook': _enlace(v.get('facebook')), 'instagram': _enlace(v.get('instagram')), 'tiktok': _enlace(v.get('tiktok')),
    }


def apariencia(v):
    v = _obj(v)
    return {
        'principal': _color(v.get('principal'), '#0e7c86'), 'acento': _color(v.get('acento'), '#ff8a5b'),
        'oscuro': _color(v.get('oscuro'), '#0b2530'), 'logo': _foto(v.get('logo')),
        'portada': _foto(v.get('portada')), 'fotoNosotros': _foto(v.get('fotoNosotros')),
    }


def nosotros(v):
    v = _obj(v)
    return {'titulo': texto(v.get('titulo'), 90), 'texto': texto(v.get('texto'), 1200)}


def servicios(v):
    salida = []
    for s in map(_obj, _lista(v, 12)):
        item = {'titulo': texto(s.get('titulo'), 50), 'lugar': texto(s.get('lugar'), 40), 'texto': texto(s.get('texto'), 300),
                'foto': _foto(s.get('foto')), 'precio': s.get('precio') if s.get('precio') in ('billar', 'piscina', 'eventos') else ''}
        if item['titulo']:
            salida.append(item)
    return salida


def galeria(v):
    return [f for f in (_foto(x) for x in _lista(v, 40)) if f]


def horarios(v):
    v = _obj(v)
    dias = v.get('dias') if isinstance(v.get('dias'), list) else []
    salida = []
    for i in range(7):
        d = _obj(dias[i]) if i < len(dias) else {}
        salida.append({'abierto': _verdadero(d.get('abierto')), 'de': _hora(d.get('de')), 'a': _hora(d.get('a'))})
    return {'publicar': _verdadero(v.get('publicar')), 'dias': salida}


def preguntas(v):
    salida = [{'p': texto(q.get('p'), 150), 'r': texto(q.get('r'), 600)} for q in map(_obj, _lista(v, 30))]
    return [q for q in salida if q['p'] and q['r']]


def billar(v):
    v = _obj(v)
    mesas = [{'id': entero(m.get('id'), 1, 9999, 'Mesa'), 'nombre': texto(m.get('nombre'), 30) or f'Mesa {i + 1}',
              'precio': numero(m.get('precio'), 0, 100000, 'Precio de mesa')} for i, m in enumerate(map(_obj, _lista(v.get('mesas'), 50)))]
    especiales = []
    for e in map(_obj, _lista(v.get('especiales'), 20)):
        dias = []
        for d in _lista(e.get('dias'), 7):
            try:
                n = float(d)
            except (TypeError, ValueError):
                continue
            if n == int(n) and 0 <= n <= 6:
                dias.append(int(n))
        especiales.append({'nombre': texto(e.get('nombre'), 40), 'dias': dias, 'desde': _hora(e.get('desde')),
                           'hasta': _hora(e.get('hasta')), 'precio': numero(e.get('precio'), 0, 100000, 'Precio especial')})
    return {**_regla(v, 'Billar'), 'mesas': mesas, 'especiales': especiales}


def piscina(v):
    v = _obj(v)
    return {**_regla(v, 'Piscina'), 'modo': 'grupo' if v.get('modo') == 'grupo' else 'persona',
            'precio': numero(v.get('precio'), 0, 100000, 'Precio de piscina')}


def paquetes(v):
    salida = [{'nombre': texto(p.get('nombre'), 60), 'precio': numero(p.get('precio'), 0, 1000000, 'Precio del paquete'),
               'bloqueaPiscina': _verdadero(p.get('bloqueaPiscina'))} for p in map(_obj, _lista(v, 20))]
    return [p for p in salida if p['nombre']]


def metodosPago(v):
    metodos = [m for m in (texto(x, 30) for x in _lista(v, 8)) if m]
    if not metodos:
        raise ErrorApi('Deja al menos un método de pago.')
    return metodos


def mostrarPrecios(v):
    return _verdadero(v)


SECCIONES = {f.__name__: f for f in (
    negocio, apariencia, nosotros, servicios, galeria, horarios, preguntas, billar, piscina, paquetes, metodosPago, mostrarPrecios)}
