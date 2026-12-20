"""Contraseñas creadas por la versión anterior (Node): `sal:scrypt(clave, sal, 32)` en hexadecimal.
Se guardan como `oasis_scrypt$sal$hash`. Quien entra con una de ellas queda con el cifrado
normal de Django en ese mismo inicio de sesión, y deja de depender de este formato."""
import hashlib

from django.contrib.auth.hashers import BasePasswordHasher
from django.utils.crypto import constant_time_compare


class ScryptNodeHasher(BasePasswordHasher):
    algorithm = 'oasis_scrypt'

    @staticmethod
    def _calcular(clave, sal):
        # Node usa la sal como texto (los 32 caracteres hexadecimales), no como bytes decodificados.
        return hashlib.scrypt(clave.encode(), salt=sal.encode(), n=16384, r=8, p=1, dklen=32).hex()

    @classmethod
    def desde_formato_node(cls, guardada):
        """Convierte `sal:hash` en el formato que guarda Django."""
        sal, _, hash_ = guardada.partition(':')
        if not sal or not hash_ or ':' in hash_ or '$' in guardada:
            raise ValueError('Contraseña con un formato desconocido.')
        return f'{cls.algorithm}${sal}${hash_}'

    def encode(self, password, salt):
        return f'{self.algorithm}${salt}${self._calcular(password, salt)}'

    def decode(self, encoded):
        algoritmo, sal, hash_ = encoded.split('$', 2)
        return {'algorithm': algoritmo, 'salt': sal, 'hash': hash_}

    def verify(self, password, encoded):
        d = self.decode(encoded)
        return constant_time_compare(self._calcular(password, d['salt']), d['hash'])

    def safe_summary(self, encoded):
        d = self.decode(encoded)
        return {'algorithm': d['algorithm'], 'salt': d['salt'][:2] + '*' * 6, 'hash': d['hash'][:6] + '*' * 6}

    def must_update(self, encoded):
        return True   # al entrar, Django la reemplaza por su cifrado normal

    def harden_runtime(self, password, encoded):
        pass


