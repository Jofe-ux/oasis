from django.urls import include, path

from oasis.views_api import foto_subida

urlpatterns = [
    path('api/', include('oasis.urls')),
    path('fotos/<str:nombre>', foto_subida),
]
