"""Las rutas de la API (contrato en docs/api.md). Cada vista valida la forma de lo que llega,
llama a una función de servicios.py y devuelve {} o los datos que corresponden."""
import re

from django.conf import settings
from django.db.models import F, Q
from django.http import FileResponse, Http404
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from . import fotos, respaldo, servicios, validar_config
from .cobro import a_datetime
from .errores import ErrorApi
from .models import Cobro, Config, Cuenta, Movimiento, Producto, Reserva, Usuario
from .permisos import EsAdmin, EsCajero
from .serializadores import (
    AbrirBillarIn, AbrirPiscinaIn, ClaveIn, CobrarIn, CobroOut, ConfigIn, ConsumoIn, CuentaOut, EstadoOut, FotoIn, FotoOut, IdIn,
    MoverIn, MovimientoOut, PagarReservaIn, ProductoIn, QuitarConsumoIn, ReservaIn, ReservaOut, StockIn, UsuarioNuevoIn,
    UsuarioOut, Vacio, VentaIn)
from .validaciones import clave_valida, datos_usuario

RESPUESTA_VACIA = {200: Vacio}


def ms(momento):
    return int(momento.timestamp() * 1000)


class Operacion(APIView):
    """POST con un cuerpo validado. Las subclases definen `entrada` y `ejecutar`."""
    entrada = None
    permission_classes = [EsCajero]

    def post(self, request):
        datos = self.entrada(data=request.data)
        datos.is_valid(raise_exception=True)
        resultado = self.ejecutar(request, datos.validated_data)
        return Response(resultado if isinstance(resultado, dict) else {})


# ---------- público ----------

class Publico(APIView):
    permission_classes = [AllowAny]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        config = Config.obtener()
        config.pop('metodosPago')
        config['billar'] = {**config['billar'], 'mesas': [{'nombre': m['nombre'], 'precio': m['precio']} for m in config['billar']['mesas']]}
        hoy = timezone.localdate()
        config['ocupadas'] = [f.isoformat() for f in Reserva.objects.filter(fecha__gte=hoy).values_list('fecha', flat=True).order_by('fecha')]
        config['hoy'] = hoy.isoformat()
        return Response(config)


# ---------- cajero ----------

class Estado(APIView):
    permission_classes = [EsCajero]

    @extend_schema(responses=EstadoOut)
    def get(self, request):
        hoy = timezone.localdate()
        alquilada = servicios.piscina_alquilada(hoy)
        return Response(EstadoOut({
            'ahora': ms(timezone.now()), 'hoy': hoy, 'config': Config.obtener(),
            'cuentas': Cuenta.objects.all(), 'productos': Producto.objects.all(),
            'reservas': Reserva.objects.filter(Q(fecha__gte=hoy) | Q(pagado__lt=F('total'))),
            'alquilada': alquilada.cliente if alquilada else None,
        }).data)


@extend_schema(request=AbrirBillarIn, responses=RESPUESTA_VACIA)
class AbrirBillar(Operacion):
    entrada = AbrirBillarIn
    ejecutar = lambda self, r, d: servicios.abrir_billar(d['mesa'])


@extend_schema(request=AbrirPiscinaIn, responses=RESPUESTA_VACIA)
class AbrirPiscina(Operacion):
    entrada = AbrirPiscinaIn
    ejecutar = lambda self, r, d: servicios.abrir_piscina(d['nombre'], d['personas'])


@extend_schema(request=IdIn, responses=RESPUESTA_VACIA)
class Pausar(Operacion):
    entrada = IdIn
    ejecutar = lambda self, r, d: servicios.pausar(d['id'])


@extend_schema(request=MoverIn, responses=RESPUESTA_VACIA)
class Mover(Operacion):
    entrada = MoverIn
    ejecutar = lambda self, r, d: servicios.mover(d['id'], d['mesa'])


@extend_schema(request=ConsumoIn, responses=RESPUESTA_VACIA)
class Consumo(Operacion):
    entrada = ConsumoIn
    ejecutar = lambda self, r, d: servicios.agregar_consumo(r.user, d['id'], d['producto'], d['cantidad'])


@extend_schema(request=QuitarConsumoIn, responses=RESPUESTA_VACIA)
class QuitarConsumo(Operacion):
    entrada = QuitarConsumoIn
    ejecutar = lambda self, r, d: servicios.quitar_consumo(r.user, d['id'], d['indice'])


@extend_schema(request=CobrarIn, responses=RESPUESTA_VACIA)
class Cobrar(Operacion):
    entrada = CobrarIn

    def ejecutar(self, request, d):
        hasta = a_datetime(d['hasta']) if d.get('hasta') else None
        servicios.cobrar(request.user, d['id'], d['metodo'], hasta)


@extend_schema(request=IdIn, responses=RESPUESTA_VACIA)
class Anular(Operacion):
    entrada = IdIn
    ejecutar = lambda self, r, d: servicios.anular(r.user, d['id'])


@extend_schema(request=VentaIn, responses=RESPUESTA_VACIA)
class Ventas(Operacion):
    entrada = VentaIn
    ejecutar = lambda self, r, d: servicios.vender(r.user, d['items'], d['metodo'])


@extend_schema(request=ReservaIn, responses=RESPUESTA_VACIA)
class Reservas(Operacion):
    entrada = ReservaIn
    ejecutar = lambda self, r, d: servicios.crear_reserva(r.user, d)


@extend_schema(request=PagarReservaIn, responses=RESPUESTA_VACIA)
class PagarReserva(Operacion):
    entrada = PagarReservaIn
    ejecutar = lambda self, r, d: servicios.pagar_reserva(r.user, d['id'], d['monto'], d['metodo'])


class Reporte(APIView):
    permission_classes = [EsCajero]

    @extend_schema(parameters=[OpenApiParameter('desde', str), OpenApiParameter('hasta', str)], responses=CobroOut(many=True))
    def get(self, request):
        def fecha(texto):
            return texto if re.fullmatch(r'\d{4}-\d{2}-\d{2}', texto or '') else timezone.localdate().isoformat()
        hoy = timezone.localdate().isoformat()
        # El cajero solo ve hoy; el historial y la ganancia son del administrador.
        admin = request.user.es_admin
        desde = fecha(request.query_params.get('desde')) if admin else hoy
        hasta = fecha(request.query_params.get('hasta')) if admin else hoy
        datos = CobroOut(Cobro.objects.filter(dia__range=(desde, hasta)), many=True).data
        if not admin:
            datos = [{k: v for k, v in c.items() if k != 'costo'} for c in datos]
        return Response(datos)


# ---------- administrador ----------

@extend_schema(request=ProductoIn, responses=RESPUESTA_VACIA)
class Productos(Operacion):
    entrada = ProductoIn
    permission_classes = [EsAdmin]
    ejecutar = lambda self, r, d: servicios.guardar_producto(r.user, d)


@extend_schema(request=StockIn, responses=RESPUESTA_VACIA)
class Stock(Operacion):
    entrada = StockIn
    permission_classes = [EsAdmin]
    ejecutar = lambda self, r, d: servicios.ajustar_stock(r.user, d['id'], d['cantidad'], d.get('motivo', ''))


class Movimientos(APIView):
    permission_classes = [EsAdmin]

    @extend_schema(responses=MovimientoOut(many=True))
    def get(self, request):
        return Response(MovimientoOut(Movimiento.objects.select_related('producto')[:100], many=True).data)


@extend_schema(request=IdIn, responses=RESPUESTA_VACIA)
class AnularReserva(Operacion):
    entrada = IdIn
    permission_classes = [EsAdmin]
    ejecutar = lambda self, r, d: servicios.anular_reserva(d['id'])


@extend_schema(request=ConfigIn, responses=RESPUESTA_VACIA)
class Configuracion(Operacion):
    entrada = ConfigIn
    permission_classes = [EsAdmin]

    def ejecutar(self, request, d):
        validar = validar_config.SECCIONES.get(d['seccion'])
        if validar is None:
            raise ErrorApi('Sección desconocida.')
        config = Config.obtener()
        config[d['seccion']] = validar(d['valor'])
        if d['seccion'] == 'billar':
            ids = [m['id'] for m in config['billar']['mesas']]
            if len(set(ids)) != len(ids):
                raise ErrorApi('Hay mesas repetidas.')
            ocupadas = Cuenta.objects.filter(mesa__isnull=False).values_list('mesa', flat=True)
            if any(m not in ids for m in ocupadas):
                raise ErrorApi('No puedes quitar una mesa que está ocupada.', 409)
        Config.guardar(config)


@extend_schema(request=FotoIn, responses=FotoOut)
class Foto(Operacion):
    entrada = FotoIn
    permission_classes = [EsAdmin]
    ejecutar = lambda self, r, d: {'url': fotos.guardar_foto(d['datos'])}


class Respaldo(APIView):
    permission_classes = [EsAdmin]

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def get(self, request):
        nombre = f'oasis-{timezone.localdate().isoformat()}.respaldo.json'
        return Response(respaldo.crear_respaldo(), headers={'Content-Disposition': f'attachment; filename="{nombre}"'})


class Usuarios(APIView):
    permission_classes = [EsAdmin]

    @extend_schema(responses=UsuarioOut(many=True))
    def get(self, request):
        return Response(UsuarioOut(Usuario.objects.order_by('nombre'), many=True).data)

    @extend_schema(request=UsuarioNuevoIn, responses=RESPUESTA_VACIA)
    def post(self, request):
        d = UsuarioNuevoIn(data=request.data)
        d.is_valid(raise_exception=True)
        username, nombre = datos_usuario(d.validated_data)
        if Usuario.objects.filter(username__iexact=username).exists():
            raise ErrorApi('Ese usuario ya existe.')
        Usuario.objects.create_user(username=username, password=clave_valida(d.validated_data['clave']), nombre=nombre,
                                    rol='admin' if d.validated_data.get('rol') == 'admin' else 'cajero')
        return Response({})


@extend_schema(request=ClaveIn, responses=RESPUESTA_VACIA)
class CambiarClave(Operacion):
    entrada = ClaveIn
    permission_classes = [EsAdmin]

    def ejecutar(self, request, d):
        usuario = Usuario.objects.filter(pk=d['id']).first()
        if usuario is None:
            raise ErrorApi('Ese usuario no existe.')
        usuario.set_password(clave_valida(d['clave']))   # cambiar la contraseña cierra sus sesiones abiertas
        usuario.save(update_fields=['password'])


@extend_schema(request=IdIn, responses=RESPUESTA_VACIA)
class BorrarUsuario(Operacion):
    entrada = IdIn
    permission_classes = [EsAdmin]

    def ejecutar(self, request, d):
        if d['id'] == request.user.pk:
            raise ErrorApi('No puedes borrar tu propia cuenta.')
        Usuario.objects.filter(pk=d['id']).delete()


def foto_subida(request, nombre):
    """Sirve /fotos/<archivo>: solo nombres simples dentro de la carpeta de fotos."""
    if not re.fullmatch(r'[\w.-]+\.(jpg|png|webp)', nombre, re.ASCII):
        raise Http404
    ruta = settings.FOTOS_DIR / nombre
    if not ruta.is_file():
        raise Http404
    tipo = {'jpg': 'image/jpeg', 'png': 'image/png', 'webp': 'image/webp'}[nombre.rsplit('.', 1)[1]]
    respuesta = FileResponse(open(ruta, 'rb'), content_type=tipo)
    respuesta['Cache-Control'] = 'public, max-age=31536000, immutable'
    return respuesta
