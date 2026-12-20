from django.urls import include, path

from oasis.views_api import foto_subida
from oasis.views_publico import panel, portada

urlpatterns = [
    path('', portada),
    path('panel', panel),
    path('panel/', panel),
    path('api/', include('oasis.urls')),
    path('fotos/<str:nombre>', foto_subida),
]
