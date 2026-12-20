from rest_framework.authentication import SessionAuthentication


class SesionOasis(SessionAuthentication):
    """Sesión por cookie. Al declarar la cabecera, quien no inició sesión recibe 401 (no 403)."""

    def authenticate_header(self, request):
        return 'Session'
