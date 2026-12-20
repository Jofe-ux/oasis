"""Configuración de Oasis. Todo lo que cambia entre tu computadora y Render sale de variables de entorno."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def entorno(nombre, defecto=''):
    return os.environ.get(nombre, defecto)


DEBUG = entorno('DEBUG', '1') == '1'

# En producción la clave es obligatoria; en tu computadora se usa una de desarrollo.
SECRET_KEY = entorno('SECRET_KEY') or ('clave-solo-para-desarrollo' if DEBUG else '')
if not SECRET_KEY:
    raise RuntimeError('Falta definir SECRET_KEY (o DEBUG=1 solo para desarrollo).')

ALLOWED_HOSTS = [h for h in entorno('ALLOWED_HOSTS', 'localhost,127.0.0.1,testserver').split(',') if h]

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
    'oasis',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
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
}

AUTH_PASSWORD_VALIDATORS = []   # la regla (8 a 100 caracteres) está en oasis.validaciones
STATIC_URL = '/static/'
