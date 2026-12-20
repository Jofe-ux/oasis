from django.urls import path

from . import views

urlpatterns = [
    path('yo', views.Yo.as_view()),
    path('primer-usuario', views.PrimerUsuario.as_view()),
    path('entrar', views.Entrar.as_view()),
    path('salir', views.Salir.as_view()),
]
