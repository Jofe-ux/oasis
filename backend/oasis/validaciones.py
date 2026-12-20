import re

from .errores import ErrorApi

USUARIO = re.compile(r'^[\w.-]{3,30}$')


def texto(valor, maximo=200):
    return str(valor if valor is not None else '').strip()[:maximo]


def datos_usuario(cuerpo):
    usuario, nombre = texto(cuerpo.get('usuario'), 30), texto(cuerpo.get('nombre'), 60)
    if not USUARIO.match(usuario):
        raise ErrorApi('El usuario debe tener de 3 a 30 letras o números, sin espacios.')
    if not nombre:
        raise ErrorApi('Escribe el nombre.')
    return usuario, nombre


def clave_valida(clave):
    if not isinstance(clave, str) or not 8 <= len(clave) <= 100:
        raise ErrorApi('La contraseña debe tener al menos 8 caracteres.')
    return clave
