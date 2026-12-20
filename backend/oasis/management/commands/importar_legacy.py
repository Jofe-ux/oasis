from django.core.management.base import BaseCommand, CommandError

from oasis.errores import ErrorApi
from oasis.importar_legacy import importar


class Command(BaseCommand):
    help = 'Importa los datos de la versión anterior (carpeta con oasis.db y fotos) a una instalación vacía.'

    def add_arguments(self, parser):
        parser.add_argument('carpeta', help='Carpeta de la versión anterior, la que tiene oasis.db (normalmente "datos").')

    def handle(self, *args, carpeta, **opciones):
        try:
            r = importar(carpeta)
        except ErrorApi as e:
            raise CommandError(str(e.detail))
        self.stdout.write(self.style.SUCCESS('Importación terminada y comprobada.'))
        for clave, valor in r.items():
            self.stdout.write(f'  {clave}: {valor}')
