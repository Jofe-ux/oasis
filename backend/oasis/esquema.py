from drf_spectacular.extensions import OpenApiAuthenticationExtension


class EsquemaSesion(OpenApiAuthenticationExtension):
    target_class = 'oasis.autenticacion.SesionOasis'
    name = 'sesion'

    def get_security_definition(self, auto_schema):
        return {'type': 'apiKey', 'in': 'cookie', 'name': 'oasis'}
