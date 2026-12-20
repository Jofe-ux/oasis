import copy

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.core.validators import RegexValidator
from django.db import models
from django.db.models.functions import Lower
from django.utils import timezone

from .config_inicial import CONFIG_INICIAL


class GestorUsuarios(BaseUserManager):
    """AbstractUser pide correo; aquí no existe, así que el gestor propio no lo usa."""

    def create_user(self, username, password=None, **extra):
        usuario = self.model(username=username, **extra)
        usuario.set_password(password)
        usuario.save(using=self._db)
        return usuario

    def create_superuser(self, username, password=None, **extra):
        return self.create_user(username, password, is_staff=True, is_superuser=True, rol='admin', **extra)


class Usuario(AbstractUser):
    class Rol(models.TextChoices):
        ADMIN = 'admin', 'Administrador'
        CAJERO = 'cajero', 'Cajero'

    # El nombre y el correo de AbstractUser no se usan: el panel muestra `nombre`.
    first_name = last_name = email = None
    username = models.CharField(
        'usuario', max_length=30, unique=True,
        validators=[RegexValidator(r'^[\w.-]{3,30}$', 'De 3 a 30 letras, números, punto, guion o guion bajo.')])
    nombre = models.CharField(max_length=60)
    rol = models.CharField(max_length=10, choices=Rol.choices, default=Rol.CAJERO)

    objects = GestorUsuarios()
    REQUIRED_FIELDS = ['nombre']

    class Meta:
        constraints = [models.UniqueConstraint(Lower('username'), name='usuario_unico_sin_mayusculas')]

    @property
    def es_admin(self):
        return self.rol == self.Rol.ADMIN

    def datos_publicos(self):
        return {'id': self.pk, 'usuario': self.username, 'nombre': self.nombre, 'rol': self.rol}


class Config(models.Model):
    """Una sola fila con la configuración del negocio. Cada sección es una clave del JSON."""
    datos = models.JSONField(default=dict)

    @classmethod
    def obtener(cls):
        fila, _ = cls.objects.get_or_create(pk=1)
        return {**copy.deepcopy(CONFIG_INICIAL), **fila.datos}

    @classmethod
    def guardar(cls, config):
        cls.objects.update_or_create(pk=1, defaults={'datos': config})


class Producto(models.Model):
    nombre = models.CharField(max_length=60)
    categoria = models.CharField(max_length=30, default='Otros')
    precio = models.DecimalField(max_digits=12, decimal_places=2)
    costo = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    stock = models.IntegerField(default=0)
    minimo = models.IntegerField(default=0)
    activo = models.BooleanField(default=True)

    class Meta:
        ordering = ['categoria', 'nombre']
        constraints = [models.CheckConstraint(condition=models.Q(stock__gte=0), name='stock_no_negativo')]


class Movimiento(models.Model):
    """Cada entrada o salida de stock, con quién y por qué."""
    producto = models.ForeignKey(Producto, on_delete=models.PROTECT, related_name='movimientos')
    cantidad = models.IntegerField()
    motivo = models.CharField(max_length=120)
    usuario = models.CharField(max_length=60)
    cuando = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ['-id']


class Cuenta(models.Model):
    """Una mesa de billar o un ingreso a la piscina que sigue abierto."""
    class Tipo(models.TextChoices):
        BILLAR = 'billar', 'Billar'
        PISCINA = 'piscina', 'Piscina'

    tipo = models.CharField(max_length=10, choices=Tipo.choices)
    mesa = models.PositiveIntegerField(null=True, blank=True, unique=True)
    nombre = models.CharField(max_length=60)
    personas = models.PositiveIntegerField(default=1)
    precio = models.DecimalField(max_digits=12, decimal_places=2)
    multiplicador = models.PositiveIntegerField(default=1)
    regla = models.JSONField()                 # {bloque, minimo, tolerancia}, fijada al abrir
    inicio = models.DateTimeField(default=timezone.now)
    desde = models.DateTimeField(null=True, blank=True)   # None mientras está en pausa
    acumulado_ms = models.BigIntegerField(default=0)       # tiempo jugado antes de la última pausa
    consumos = models.JSONField(default=list)  # [{producto, nombre, precio, costo, cantidad}]

    class Meta:
        ordering = ['inicio']


class Cobro(models.Model):
    class Servicio(models.TextChoices):
        BILLAR = 'Billar'
        PISCINA = 'Piscina'
        VENTA = 'Venta'
        EVENTOS = 'Eventos'

    cuando = models.DateTimeField(default=timezone.now)
    dia = models.DateField(db_index=True)
    servicio = models.CharField(max_length=10, choices=Servicio.choices)
    detalle = models.CharField(max_length=300)
    tiempo = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    productos = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=12, decimal_places=2)
    costo = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    metodo = models.CharField(max_length=30)
    usuario = models.CharField(max_length=60)
    items = models.JSONField(default=list)

    class Meta:
        ordering = ['-id']


class Reserva(models.Model):
    fecha = models.DateField(unique=True)      # una reserva por día
    paquete = models.CharField(max_length=60)
    bloquea_piscina = models.BooleanField()
    cliente = models.CharField(max_length=60)
    telefono = models.CharField(max_length=20, blank=True)
    total = models.DecimalField(max_digits=12, decimal_places=2)
    pagado = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    nota = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ['fecha']
        constraints = [models.CheckConstraint(condition=models.Q(pagado__lte=models.F('total')), name='pagado_no_supera_total')]
