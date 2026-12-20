"""La página pública. Se arma en el servidor: el texto, los precios y las fotos ya vienen en el
HTML (lo leen bien los buscadores y se ve rápido). El script solo añade lo que depende del
navegador: calendario, "abierto ahora", menú y animaciones."""
from django.conf import settings
from django.http import FileResponse, HttpResponse
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.http import require_GET

from .models import Config, Reserva

DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']


def bs(n):
    if not n or n <= 0:
        return 'Consultar'
    return f'Bs {int(n) if float(n).is_integer() else f"{n:.2f}"}'


def precios(c, tipo):
    """Las líneas de precio de un servicio, sacadas de la configuración."""
    if not c['mostrarPrecios']:
        return []
    if tipo == 'billar':
        valores = [m['precio'] for m in c['billar']['mesas'] if m['precio'] > 0]
        etiqueta = 'Hora de mesa, desde' if len(set(valores)) > 1 else 'Hora de mesa'
        lineas = [(etiqueta, bs(min(valores) if valores else 0))]
        return lineas + [(f"{e['nombre']} ({e['desde']} a {e['hasta']})", bs(e['precio'])) for e in c['billar']['especiales']]
    if tipo == 'piscina':
        return [('Hora por persona' if c['piscina']['modo'] == 'persona' else 'Hora por grupo', bs(c['piscina']['precio']))]
    if tipo == 'eventos':
        return [(p['nombre'], bs(p['precio'])) for p in c['paquetes']]
    return []


def enlaces_sociales(n):
    return [(nombre, n[clave], clave) for nombre, clave in (('Facebook', 'facebook'), ('Instagram', 'instagram'), ('TikTok', 'tiktok')) if n[clave]]


def version_recursos() -> str:
    """Cambia cuando se edita el CSS o el JS, para que el navegador no use una copia vieja."""
    return str(int(max((settings.BASE_DIR / 'publico' / n).stat().st_mtime for n in ('web.css', 'web.js'))))


@require_GET
def portada(request):
    c = Config.obtener()
    hoy = timezone.localdate()
    n = c['negocio']
    dia_hoy = (hoy.weekday() + 1) % 7   # 0 = domingo, como en la configuración
    horarios = [{'dia': DIAS[i], 'hoy': i == dia_hoy, **c['horarios']['dias'][i]} for i in (1, 2, 3, 4, 5, 6, 0)] if c['horarios']['publicar'] else []
    ocupadas = [f.isoformat() for f in Reserva.objects.filter(fecha__gte=hoy).values_list('fecha', flat=True).order_by('fecha')]
    servicios = [{**s, 'precios': precios(c, s['precio']), 'espera': f'{i % 3 * .12:.2f}'} for i, s in enumerate(c['servicios'])]
    contexto = {
        'n': n, 'a': c['apariencia'], 'nosotros': c['nosotros'], 'servicios': servicios, 'galeria': c['galeria'],
        'preguntas': c['preguntas'], 'horarios': horarios, 'redes': enlaces_sociales(n), 'anio': hoy.year, 'version': version_recursos(),
        'telefono_enlace': n['telefono'].replace(' ', ''),
        # Lo que el script del navegador necesita para el calendario y "abierto ahora".
        'datos_js': {'hoy': hoy.isoformat(), 'ocupadas': ocupadas, 'whatsapp': n['whatsapp'],
                     'dias': c['horarios']['dias'] if horarios else None},
    }
    return render(request, 'oasis/portada.html', contexto)


@require_GET
def panel(request):
    """El panel de administración (React). Se compila con `npm run build` en la carpeta frontend."""
    ruta = settings.BASE_DIR / 'publico' / 'panel' / 'index.html'
    if not ruta.is_file():
        return HttpResponse('Falta compilar el panel: abre la carpeta frontend y ejecuta "npm install" y luego "npm run build".',
                            status=503, content_type='text/plain; charset=utf-8')
    respuesta = FileResponse(open(ruta, 'rb'), content_type='text/html; charset=utf-8')
    respuesta['Cache-Control'] = 'no-cache'   # la página apunta a archivos con nombre nuevo en cada compilación
    return respuesta
