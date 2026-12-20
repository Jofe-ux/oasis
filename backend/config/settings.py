"""Configuración de Oasis. Todo lo que cambia entre tu computadora y Render sale de variables de entorno."""
import os
from pathlib import Path

from django.utils.csp import CSP

BASE_DIR = Path(__file__).resolve().parent.parent


def entorno(nombre, defecto=''):
    return os.environ.get(nombre, defecto)


DEBUG = entorno('DEBUG', '1') == '1'

# En producción la clave es obligatoria; en tu computadora se usa una de desarrollo.
SECRET_KEY = entorno('SECRET_KEY') or ('clave-solo-para-desarrollo' if DEBUG else '')
if not SECRET_KEY:
    raise RuntimeError('Falta definir SECRET_KEY (o DEBUG=1 solo para desarrollo).')

ALLOWED_HOSTS = [h for h in entorno('ALLOWED_HOSTS', 'localhost,127.0.0.1,testserver').split(',') if h]
CSRF_TRUSTED_ORIGINS = []
# Render da su propia dirección (algo.onrender.com). Un dominio propio se agrega en ALLOWED_HOSTS.
if entorno('RENDER_EXTERNAL_HOSTNAME'):
    ALLOWED_HOSTS.append(entorno('RENDER_EXTERNAL_HOSTNAME'))
for _host in ALLOWED_HOSTS:
    if _host not in ('localhost', '127.0.0.1', 'testserver'):
        CSRF_TRUSTED_ORIGINS.append(f'https://{_host}')

# Render pone todas las visitas detrás de su proxy: la dirección real viene en X-Forwarded-For.
CONFIAR_PROXY = bool(entorno('RENDER')) or entorno('CONFIAR_PROXY') == '1'
if CONFIAR_PROXY:
    SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

# Código para crear la primera cuenta desde internet (12 caracteres o más).
CODIGO_INSTALACION = entorno('CODIGO_INSTALACION')

INSTALLED_APPS = [
    'django.contrib.contenttypes',
    'django.contrib.auth',
    'django.contrib.sessions',
    'django.contrib.messages',
    'rest_framework',
    'drf_spectacular',
    'oasis',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.middleware.csp.ContentSecurityPolicyMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'
WSGI_APPLICATION = 'config.wsgi.application'
AUTH_USER_MODEL = 'oasis.Usuario'
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Carpeta con la base de datos y las fotos (en Render, el disco montado).
DATA_DIR = Path(entorno('DATA_DIR') or BASE_DIR / 'datos')
DATA_DIR.mkdir(parents=True, exist_ok=True)

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': DATA_DIR / 'oasis.db',
        'OPTIONS': {
            # IMMEDIATE: la transacción toma el candado al empezar; así dos cajeros
            # no pueden descontar el mismo stock a la vez.
            'transaction_mode': 'IMMEDIATE',
            'init_command': 'PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;',
            'timeout': 10,
        },
        # Archivo y no memoria: las pruebas de concurrencia necesitan conexiones que compartan el candado real.
        'TEST': {'NAME': BASE_DIR / 'test_oasis.db'},
    }
}

LANGUAGE_CODE = 'es'
TIME_ZONE = 'America/La_Paz'
USE_TZ = True

# Sesión por cookie, igual que la versión en Node: 12 horas, solo del mismo sitio.
SESSION_COOKIE_NAME = 'oasis'
SESSION_COOKIE_AGE = 12 * 3600
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'Strict'
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SAMESITE = 'Strict'
CSRF_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_HTTPONLY = False   # el panel de React lee este valor y lo manda en X-CSRFToken

REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': ['oasis.autenticacion.SesionOasis'],
    'DEFAULT_PERMISSION_CLASSES': ['oasis.permisos.EsCajero'],
    'DEFAULT_PARSER_CLASSES': ['rest_framework.parsers.JSONParser'],   # otro formato responde 415
    'DEFAULT_RENDERER_CLASSES': ['rest_framework.renderers.JSONRenderer'],
    'EXCEPTION_HANDLER': 'oasis.errores.manejador',
    'DEFAULT_SCHEMA_CLASS': 'drf_spectacular.openapi.AutoSchema',
    'TEST_REQUEST_DEFAULT_FORMAT': 'json',
}

PASSWORD_HASHERS = [
    'django.contrib.auth.hashers.PBKDF2PasswordHasher',
    'oasis.hashers.ScryptNodeHasher',   # solo para las contraseñas traídas de la versión anterior
]
AUTH_PASSWORD_VALIDATORS = []   # la regla (8 a 100 caracteres) está en oasis.validaciones
STATIC_URL = '/static/'

# Cabeceras de seguridad. La política solo deja cargar código y datos del propio sitio; lo único externo
# es el mapa de Google de la web pública. Los estilos en línea son necesarios (colores del negocio, gráficos).
SECURE_CSP = {
    'default-src': [CSP.SELF],
    'script-src': [CSP.SELF],
    'style-src': [CSP.SELF, CSP.UNSAFE_INLINE],
    'img-src': [CSP.SELF, 'data:'],
    'connect-src': [CSP.SELF],
    'frame-src': ['https://maps.google.com', 'https://www.google.com'],
    'frame-ancestors': [CSP.NONE],
    'base-uri': [CSP.SELF],
    'form-action': [CSP.SELF],
    'object-src': [CSP.NONE],
}
SECURE_REFERRER_POLICY = 'same-origin'
X_FRAME_OPTIONS = 'DENY'
SECURE_CONTENT_TYPE_NOSNIFF = True
# Archivos de la web pública (hoja de estilos, script, imágenes): se sirven desde la raíz del sitio.
WHITENOISE_ROOT = BASE_DIR / 'publico'
WHITENOISE_AUTOREFRESH = DEBUG
WHITENOISE_MAX_AGE = 300

TEMPLATES = [{
    'BACKEND': 'django.template.backends.django.DjangoTemplates',
    'APP_DIRS': True,
    'OPTIONS': {'context_processors': []},
}]

DATA_UPLOAD_MAX_MEMORY_SIZE = 7_000_000   # una foto de 4 MB viaja como ~5,4 MB en base64

SPECTACULAR_SETTINGS = {
    'TITLE': 'API de Oasis',
    'DESCRIPTION': 'Billar, piscina, ventas, inventario y reservas. Contrato en docs/api.md.',
    'VERSION': '2.0.0',
    'SERVE_INCLUDE_SCHEMA': False,
    'COMPONENT_SPLIT_REQUEST': True,
}

# Fotos subidas desde el panel (dentro del disco de datos, junto a la base).
FOTOS_DIR = DATA_DIR / 'fotos'
FOTOS_DIR.mkdir(parents=True, exist_ok=True)
