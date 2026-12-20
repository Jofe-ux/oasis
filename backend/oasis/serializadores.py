"""Formas de entrada y salida de la API (las mismas que en docs/api.md).

Entrada: los campos llevan su tipo para generar el esquema OpenAPI; las reglas del negocio
(rangos, mensajes en español) las aplican las funciones de servicios.py.
Salida: el dinero sale como número y los instantes como milisegundos desde 1970."""
from rest_framework import serializers


class Milisegundos(serializers.IntegerField):
    def to_representation(self, valor):
        return None if valor is None else int(valor.timestamp() * 1000)


class Vacio(serializers.Serializer):
    pass


# ---------- salida ----------

class LineaOut(serializers.Serializer):
    producto = serializers.IntegerField()
    nombre = serializers.CharField()
    precio = serializers.FloatField()
    costo = serializers.FloatField()
    cantidad = serializers.IntegerField()


class ReglaOut(serializers.Serializer):
    bloque = serializers.IntegerField()
    minimo = serializers.IntegerField()
    tolerancia = serializers.IntegerField()


class CuentaOut(serializers.Serializer):
    id = serializers.IntegerField()
    tipo = serializers.ChoiceField(['billar', 'piscina'])
    mesa = serializers.IntegerField(allow_null=True)
    nombre = serializers.CharField()
    personas = serializers.IntegerField()
    precio = serializers.FloatField()
    multiplicador = serializers.IntegerField()
    regla = ReglaOut()
    inicio = Milisegundos()
    desde = Milisegundos(allow_null=True)
    acumulado = serializers.IntegerField(source='acumulado_ms')
    consumos = LineaOut(many=True)


class ProductoOut(serializers.Serializer):
    id = serializers.IntegerField()
    nombre = serializers.CharField()
    categoria = serializers.CharField()
    precio = serializers.FloatField()
    costo = serializers.FloatField()
    stock = serializers.IntegerField()
    minimo = serializers.IntegerField()
    activo = serializers.BooleanField()


class ReservaOut(serializers.Serializer):
    id = serializers.IntegerField()
    fecha = serializers.DateField()
    paquete = serializers.CharField()
    bloquea_piscina = serializers.BooleanField()
    cliente = serializers.CharField()
    telefono = serializers.CharField(allow_blank=True)
    total = serializers.FloatField()
    pagado = serializers.FloatField()
    nota = serializers.CharField(allow_blank=True)


class CobroOut(serializers.Serializer):
    id = serializers.IntegerField()
    cuando = Milisegundos()
    dia = serializers.DateField()
    servicio = serializers.CharField()
    detalle = serializers.CharField()
    tiempo = serializers.FloatField()
    productos = serializers.FloatField()
    total = serializers.FloatField()
    costo = serializers.FloatField(required=False)   # el cajero no lo recibe
    metodo = serializers.CharField()
    usuario = serializers.CharField()


class MovimientoOut(serializers.Serializer):
    id = serializers.IntegerField()
    producto_id = serializers.IntegerField()
    producto = serializers.CharField(source='producto.nombre')
    cantidad = serializers.IntegerField()
    motivo = serializers.CharField()
    usuario = serializers.CharField()
    cuando = Milisegundos()


class UsuarioOut(serializers.Serializer):
    id = serializers.IntegerField()
    usuario = serializers.CharField(source='username')
    nombre = serializers.CharField()
    rol = serializers.ChoiceField(['admin', 'cajero'])


class EstadoOut(serializers.Serializer):
    ahora = serializers.IntegerField()
    hoy = serializers.DateField()
    config = serializers.DictField()
    cuentas = CuentaOut(many=True)
    productos = ProductoOut(many=True)
    reservas = ReservaOut(many=True)
    alquilada = serializers.CharField(allow_null=True)


class FotoOut(serializers.Serializer):
    url = serializers.CharField()


# ---------- entrada ----------

class IdIn(serializers.Serializer):
    id = serializers.IntegerField()


class AbrirBillarIn(serializers.Serializer):
    mesa = serializers.IntegerField()


class AbrirPiscinaIn(serializers.Serializer):
    nombre = serializers.CharField(allow_blank=True)
    personas = serializers.IntegerField()


class MoverIn(IdIn):
    mesa = serializers.IntegerField()


class ConsumoIn(IdIn):
    producto = serializers.IntegerField()
    cantidad = serializers.IntegerField()


class QuitarConsumoIn(IdIn):
    indice = serializers.IntegerField()


class CobrarIn(IdIn):
    metodo = serializers.CharField(allow_blank=True)
    hasta = serializers.IntegerField(required=False, allow_null=True)


class ItemVentaIn(serializers.Serializer):
    producto = serializers.IntegerField()
    cantidad = serializers.IntegerField()


class VentaIn(serializers.Serializer):
    items = ItemVentaIn(many=True)
    metodo = serializers.CharField(allow_blank=True)


class ReservaIn(serializers.Serializer):
    fecha = serializers.CharField()
    paquete = serializers.CharField()
    cliente = serializers.CharField(allow_blank=True)
    telefono = serializers.CharField(required=False, allow_blank=True)
    total = serializers.FloatField()
    adelanto = serializers.FloatField(required=False)
    nota = serializers.CharField(required=False, allow_blank=True)
    metodo = serializers.CharField(required=False, allow_blank=True)


class PagarReservaIn(IdIn):
    monto = serializers.FloatField()
    metodo = serializers.CharField(allow_blank=True)


class ProductoIn(serializers.Serializer):
    id = serializers.IntegerField(required=False)
    nombre = serializers.CharField(allow_blank=True)
    categoria = serializers.CharField(required=False, allow_blank=True)
    precio = serializers.FloatField()
    costo = serializers.FloatField()
    minimo = serializers.IntegerField()
    activo = serializers.BooleanField(required=False)
    stock = serializers.IntegerField(required=False)


class StockIn(IdIn):
    cantidad = serializers.IntegerField()
    motivo = serializers.CharField(required=False, allow_blank=True)


class ConfigIn(serializers.Serializer):
    seccion = serializers.CharField()
    valor = serializers.JSONField(allow_null=True)


class FotoIn(serializers.Serializer):
    datos = serializers.CharField()


class UsuarioNuevoIn(serializers.Serializer):
    usuario = serializers.CharField()
    nombre = serializers.CharField(allow_blank=True)
    rol = serializers.ChoiceField(['admin', 'cajero'], required=False)
    clave = serializers.CharField()


class ClaveIn(IdIn):
    clave = serializers.CharField()


class YoOut(serializers.Serializer):
    usuario = UsuarioOut(allow_null=True)
    sinUsuarios = serializers.BooleanField()
    pideCodigo = serializers.BooleanField()


class SesionOut(serializers.Serializer):
    usuario = UsuarioOut()


class PrimerUsuarioIn(serializers.Serializer):
    usuario = serializers.CharField()
    nombre = serializers.CharField(allow_blank=True)
    clave = serializers.CharField()
    codigo = serializers.CharField(required=False, allow_blank=True)


class EntrarIn(serializers.Serializer):
    usuario = serializers.CharField()
    clave = serializers.CharField()
