import json

from django.core.management.base import BaseCommand, CommandError

from oasis.errores import ErrorApi
from oasis.respaldo import restaurar_respaldo


class Command(BaseCommand):
    help = 'Restaura un respaldo descargado del panel en una instalación vacía.'

    def add_arguments(self, parser):
        parser.add_argument('archivo')

    def handle(self, *args, archivo, **opciones):
        try:
            with open(archivo, encoding='utf-8') as f:
                copia = json.load(f)
            resultado = restaurar_respaldo(copia)
        except (OSError, ValueError) as e:
            raise CommandError(f'No se pudo leer el archivo: {e}')
        except ErrorApi as e:
            raise CommandError(str(e.detail))
        self.stdout.write(self.style.SUCCESS(f"Respaldo restaurado: {resultado['filas']} registros y {resultado['fotos']} fotos."))
