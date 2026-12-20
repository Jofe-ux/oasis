from django.urls import path

from . import views, views_api as v

urlpatterns = [
    path('publico', v.Publico.as_view()),
    path('yo', views.Yo.as_view()),
    path('primer-usuario', views.PrimerUsuario.as_view()),
    path('entrar', views.Entrar.as_view()),
    path('salir', views.Salir.as_view()),
    path('estado', v.Estado.as_view()),
    path('billar/abrir', v.AbrirBillar.as_view()),
    path('piscina/abrir', v.AbrirPiscina.as_view()),
    path('cuenta/pausar', v.Pausar.as_view()),
    path('cuenta/mover', v.Mover.as_view()),
    path('cuenta/consumo', v.Consumo.as_view()),
    path('cuenta/quitar-consumo', v.QuitarConsumo.as_view()),
    path('cuenta/cobrar', v.Cobrar.as_view()),
    path('cuenta/anular', v.Anular.as_view()),
    path('ventas', v.Ventas.as_view()),
    path('reservas', v.Reservas.as_view()),
    path('reservas/pagar', v.PagarReserva.as_view()),
    path('reservas/anular', v.AnularReserva.as_view()),
    path('reporte', v.Reporte.as_view()),
    path('productos', v.Productos.as_view()),
    path('productos/stock', v.Stock.as_view()),
    path('movimientos', v.Movimientos.as_view()),
    path('config', v.Configuracion.as_view()),
    path('foto', v.Foto.as_view()),
    path('respaldo', v.Respaldo.as_view()),
    path('usuarios', v.Usuarios.as_view()),
    path('usuarios/clave', v.CambiarClave.as_view()),
    path('usuarios/borrar', v.BorrarUsuario.as_view()),
]
