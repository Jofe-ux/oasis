from django.urls import include, path

from oasis.views_api import foto_subida
from oasis.views_publico import portada

urlpatterns = [
    path('', portada),
    path('api/', include('oasis.urls')),
    path('fotos/<str:nombre>', foto_subida),
]
