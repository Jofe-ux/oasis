"""Fotos subidas desde el panel. Se abren con Pillow para comprobar que son imágenes de verdad
y se vuelven a guardar: así se quitan los datos ocultos (ubicación GPS de la cámara) y no
puede colarse otro tipo de archivo."""
import base64
import binascii
import io
import re
import secrets

from django.conf import settings
from PIL import Image, UnidentifiedImageError

from .errores import ErrorApi

MAX_BYTES = 4_000_000
MAX_PIXELES = 40_000_000
FORMATOS = {'JPEG': 'jpg', 'PNG': 'png', 'WEBP': 'webp'}
CALIDAD = {'JPEG': {'quality': 88, 'optimize': True}, 'WEBP': {'quality': 88}, 'PNG': {'optimize': True}}
DATA_URL = re.compile(r'data:image/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)')


def guardar_foto(datos):
    m = DATA_URL.fullmatch(datos or '') if isinstance(datos, str) else None
    if not m:
        raise ErrorApi('Sube una imagen JPG, PNG o WEBP.')
    try:
        crudo = base64.b64decode(m.group(1), validate=True)
    except (binascii.Error, ValueError):
        raise ErrorApi('Sube una imagen JPG, PNG o WEBP.')
    if len(crudo) > MAX_BYTES:
        raise ErrorApi('La imagen no es válida o pesa más de 4 MB.')
    try:
        imagen = Image.open(io.BytesIO(crudo))
        formato = imagen.format
        if formato not in FORMATOS or imagen.width * imagen.height > MAX_PIXELES:
            raise ValueError
        imagen.load()
    except (UnidentifiedImageError, ValueError, OSError, Image.DecompressionBombError):
        raise ErrorApi('La imagen no es válida o pesa más de 4 MB.')

    if formato == 'JPEG' and imagen.mode not in ('RGB', 'L'):
        imagen = imagen.convert('RGB')
    nombre = f'{secrets.token_hex(8)}.{FORMATOS[formato]}'
    # Pillow no copia los datos ocultos (EXIF, GPS) al guardar, salvo que se le pidan.
    imagen.save(settings.FOTOS_DIR / nombre, format=formato, **CALIDAD[formato])
    return f'/fotos/{nombre}'
