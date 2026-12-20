"""Respaldo: un solo archivo JSON con todos los datos y las fotos.
Contiene los datos del negocio y las contraseñas cifradas: hay que guardarlo en un lugar seguro."""
import base64
import json
import re
from datetime import datetime, timezone as zona

from django.conf import settings
from django.core import serializers
from django.db import transaction

from .errores import ErrorApi
from .models import Cobro, Config, Cuenta, Movimiento, Producto, Reserva, Usuario

VERSION = 2
# Orden de restauración: lo que otros modelos referencian va primero.
MODELOS = [Usuario, Config, Producto, Movimiento, Cuenta, Cobro, Reserva]
NOMBRE_FOTO = re.compile(r'[\w.-]+\.(?:jpg|png|webp)', re.ASCII)


def crear_respaldo():
    with transaction.atomic():   # una sola foto del momento, aunque alguien esté cobrando
        objetos = [o for modelo in MODELOS for o in modelo.objects.all()]
        datos = json.loads(serializers.serialize('json', objetos))
    fotos = {p.name: base64.b64encode(p.read_bytes()).decode()
             for p in sorted(settings.FOTOS_DIR.iterdir()) if p.is_file() and NOMBRE_FOTO.fullmatch(p.name)}
    return {'oasis': VERSION, 'creado': datetime.now(zona.utc).isoformat(), 'datos': datos, 'fotos': fotos}


def restaurar_respaldo(copia):
    """Carga un respaldo en una instalación vacía. No pisa datos existentes."""
    if not isinstance(copia, dict) or copia.get('oasis') != VERSION:
        raise ErrorApi('Ese archivo no es un respaldo de Oasis de esta versión. Si es de la versión anterior, usa importar_legacy.')
    with transaction.atomic():
        if any(modelo.objects.exists() for modelo in MODELOS):
            raise ErrorApi('Ya hay datos en esta instalación. Restaura solo en una instalación vacía.', 409)
        for objeto in serializers.deserialize('json', json.dumps(copia['datos'])):
            objeto.save()
    escritas = 0
    for nombre, contenido in copia.get('fotos', {}).items():
        if NOMBRE_FOTO.fullmatch(nombre):   # nada de rutas: solo nombres simples
            (settings.FOTOS_DIR / nombre).write_bytes(base64.b64decode(contenido))
            escritas += 1
    return {'filas': len(copia['datos']), 'fotos': escritas}
