import hmac

from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.middleware.csrf import get_token
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import frenos, red, validaciones
from .errores import ErrorApi
from .models import Usuario
from .serializadores import EntrarIn, PrimerUsuarioIn, SesionOut, Vacio, YoOut

BACKEND = 'django.contrib.auth.backends.ModelBackend'


def abrir_sesion(request, usuario):
    login(request._request, usuario, backend=BACKEND)
    return Response({'usuario': usuario.datos_publicos()})


class Yo(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses=YoOut)
    def get(self, request):
        get_token(request._request)   # el panel necesita la cookie csrftoken para sus POST
        usuario = request.user if request.user.is_authenticated else None
        return Response({
            'usuario': usuario.datos_publicos() if usuario else None,
            'sinUsuarios': not Usuario.objects.exists(),
            'pideCodigo': not red.es_local(request),
        })


class PrimerUsuario(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=PrimerUsuarioIn, responses=SesionOut)
    def post(self, request):
        cuerpo = request.data
        # Fuera de la propia computadora hace falta el código secreto del servidor.
        if not red.es_local(request):
            codigo = settings.CODIGO_INSTALACION
            if len(codigo) < 12:
                raise ErrorApi('Falta definir CODIGO_INSTALACION (12 caracteres o más) en el servidor.', 403)
            frenos.frenar('instalar', 10)
            enviado = validaciones.texto(cuerpo.get('codigo'))
            if not hmac.compare_digest(enviado.encode(), codigo.encode()):
                frenos.fallo('instalar')
                raise ErrorApi('El código de instalación no es correcto.', 403)
        if Usuario.objects.exists():
            raise ErrorApi('Ya existe un administrador.', 403)
        username, nombre = validaciones.datos_usuario(cuerpo)
        clave = validaciones.clave_valida(cuerpo.get('clave'))
        usuario = Usuario.objects.create_user(username=username, password=clave, nombre=nombre, rol=Usuario.Rol.ADMIN)
        return abrir_sesion(request, usuario)


class Entrar(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=EntrarIn, responses=SesionOut)
    def post(self, request):
        nombre = validaciones.texto(request.data.get('usuario'), 30).lower()
        clave = str(request.data.get('clave') or '')[:100]
        ip = red.direccion(request)
        # Doble freno: por equipo y por usuario, porque la dirección puede falsearse.
        por_equipo, por_usuario = f'{ip} {nombre}', f'usuario {nombre}'
        frenos.frenar(por_equipo, 5)
        frenos.frenar(por_usuario, 20)
        usuario = authenticate(request._request, username=nombre, password=clave)
        if usuario is None:
            frenos.fallo(por_equipo)
            frenos.fallo(por_usuario)
            raise ErrorApi('Usuario o contraseña incorrectos.', 401)
        frenos.olvidar(por_equipo)
        frenos.olvidar(por_usuario)
        return abrir_sesion(request, usuario)


class Salir(APIView):
    permission_classes = [AllowAny]

    @extend_schema(request=None, responses={200: Vacio})
    def post(self, request):
        logout(request._request)
        return Response({})
