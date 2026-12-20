"""Errores de la API con el mismo formato que la versión en Node: {"error": "texto"}."""
import logging

from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler

registro = logging.getLogger('oasis')


class ErrorApi(exceptions.APIException):
    """Error esperado, con mensaje para mostrar a la persona que usa el panel."""
    status_code = status.HTTP_400_BAD_REQUEST

    def __init__(self, mensaje, estado=400):
        super().__init__(mensaje)
        self.status_code = estado


def manejador(exc, contexto):
    respuesta = exception_handler(exc, contexto)
    if respuesta is None:
        registro.exception('Error sin controlar', exc_info=exc)
        return Response({'error': 'Ocurrió un error en el servidor.'}, status=500)

    if isinstance(exc, exceptions.NotAuthenticated):
        mensaje = 'Inicia sesión.'
    elif isinstance(exc, exceptions.PermissionDenied):
        mensaje = str(exc.detail)
    elif isinstance(exc, exceptions.UnsupportedMediaType):
        mensaje = 'Formato no admitido.'
    elif isinstance(exc, exceptions.ParseError):
        mensaje = 'Solicitud no válida.'
    elif isinstance(exc, exceptions.NotFound):
        mensaje = 'No existe.'
    elif isinstance(exc, exceptions.MethodNotAllowed):
        mensaje = 'No existe.'
    else:
        mensaje = str(exc.detail)
    respuesta.data = {'error': mensaje}
    return respuesta
