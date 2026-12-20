from rest_framework.permissions import BasePermission


class EsCajero(BasePermission):
    """Cualquier usuario con sesión (cajero o administrador)."""
    message = 'Inicia sesión.'

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_active)


class EsAdmin(EsCajero):
    message = 'Solo el administrador puede hacer esto.'

    def has_permission(self, request, view):
        # Sin sesión se responde 401 (lo decide DRF); con sesión de cajero, 403.
        return super().has_permission(request, view) and request.user.es_admin
