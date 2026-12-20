from datetime import timedelta

import pytest
from django.utils import timezone

from oasis.models import Config, Reserva

pytestmark = pytest.mark.django_db


def pagina(cliente):
    r = cliente.get('/')
    assert r.status_code == 200 and r['Content-Type'].startswith('text/html')
    return r.content.decode()


def test_la_portada_llega_con_el_texto_ya_en_el_html(cliente):
    html = pagina(cliente)
    config = Config.obtener()
    n = config['negocio']
    for texto in (n['nombre'], n['eslogan'], n['direccion'], config['nosotros']['titulo'], config['servicios'][0]['titulo']):
        assert texto in html
    assert f'https://wa.me/{n["whatsapp"]}' in html and '--principal:' in html


def test_los_precios_salen_de_la_configuracion(cliente):
    config = Config.obtener()
    config['billar']['mesas'] = [{'id': 1, 'nombre': 'A', 'precio': 20}, {'id': 2, 'nombre': 'B', 'precio': 25.5}]
    config['piscina'].update(modo='persona', precio=10)
    config['paquetes'] = [{'nombre': 'Súper paquete', 'precio': 1234, 'bloqueaPiscina': False}]
    Config.guardar(config)
    html = pagina(cliente)
    assert 'Hora de mesa, desde' in html and 'Bs 20' in html and 'Hora por persona' in html and 'Súper paquete' in html and 'Bs 1234' in html
    config['mostrarPrecios'] = False
    Config.guardar(config)
    assert 'Bs 20' not in pagina(cliente)


def test_el_texto_del_dueno_no_puede_inyectar_html(cliente):
    config = Config.obtener()
    config['nosotros']['texto'] = '<script>alert(1)</script>'
    config['preguntas'] = [{'p': '<img src=x onerror=alert(1)>', 'r': 'ok'}]
    Config.guardar(config)
    html = pagina(cliente)
    assert '<script>alert(1)</script>' not in html and '<img src=x onerror' not in html
    assert '&lt;script&gt;alert(1)&lt;/script&gt;' in html


def test_secciones_vacias_desaparecen_con_su_enlace_del_menu(cliente):
    config = Config.obtener()
    config.update(galeria=[], preguntas=[])
    Config.guardar(config)
    html = pagina(cliente)
    assert 'id="galeria"' not in html and 'href="#galeria"' not in html and 'id="preguntas"' not in html
    config.update(galeria=['/img/fachada.jpg'], preguntas=[{'p': '¿Cuándo abren?', 'r': 'Todos los días.'}])
    Config.guardar(config)
    html = pagina(cliente)
    assert 'id="galeria"' in html and '¿Cuándo abren?' in html


def test_horarios_ocultos_si_no_se_publican(cliente):
    config = Config.obtener()
    config['horarios']['publicar'] = False
    Config.guardar(config)
    html = pagina(cliente)
    assert 'id="horarios"' not in html and '"dias": null' in html
    config['horarios'] = {'publicar': True, 'dias': [{'abierto': i != 1, 'de': '10:00', 'a': '23:00'} for i in range(7)]}
    Config.guardar(config)
    html = pagina(cliente)
    assert 'id="horarios"' in html and 'Lunes</td><td>Cerrado' in html and 'Martes</td><td>10:00 a 23:00' in html
    assert html.count('class="hoy"') == 2     # el de la sección Visítanos y el del pie de página


def test_el_calendario_recibe_las_fechas_ocupadas_futuras(cliente):
    hoy = timezone.localdate()
    Reserva.objects.create(fecha=hoy - timedelta(days=3), paquete='x', bloquea_piscina=False, cliente='Vieja', total=1)
    Reserva.objects.create(fecha=hoy + timedelta(days=3), paquete='x', bloquea_piscina=False, cliente='Futura', total=1)
    html = pagina(cliente)
    assert (hoy + timedelta(days=3)).isoformat() in html and (hoy - timedelta(days=3)).isoformat() not in html
    assert 'Futura' not in html     # nunca se publica el nombre del cliente


def test_sin_whatsapp_no_hay_botones_de_whatsapp(cliente):
    config = Config.obtener()
    config['negocio']['whatsapp'] = ''
    Config.guardar(config)
    assert 'wa.me' not in pagina(cliente)


def test_estaticos_se_sirven_desde_la_raiz(cliente):
    for ruta, tipo in (('/web.css', 'text/css'), ('/web.js', 'javascript'), ('/img/logo.png', 'image/png'), ('/img/fachada.jpg', 'image/jpeg')):
        r = cliente.get(ruta)
        assert r.status_code == 200 and tipo in r['Content-Type'], ruta
    assert cliente.get('/img/../db.sqlite3').status_code == 404


def test_el_panel_se_sirve_en_panel_y_avisa_si_falta_compilarlo(cliente, settings, tmp_path):
    settings.BASE_DIR = tmp_path
    r = cliente.get('/panel')
    assert r.status_code == 503 and b'npm run build' in r.content
    (tmp_path / 'publico' / 'panel').mkdir(parents=True)
    (tmp_path / 'publico' / 'panel' / 'index.html').write_text('<div id="raiz"></div>', encoding='utf-8')
    for ruta in ('/panel', '/panel/'):
        r = cliente.get(ruta)
        assert r.status_code == 200 and b'id="raiz"' in b''.join(r.streaming_content) and r['Cache-Control'] == 'no-cache'


@pytest.mark.parametrize('ruta', ['/', '/api/publico', '/panel'])
def test_cabeceras_de_seguridad(cliente, ruta):
    r = cliente.get(ruta)
    csp = r['Content-Security-Policy']
    assert "default-src 'self'" in csp and "script-src 'self'" in csp and "frame-ancestors 'none'" in csp and "object-src 'none'" in csp
    assert "script-src 'self' " not in csp and 'unsafe-eval' not in csp      # nada de scripts en línea
    assert r['X-Content-Type-Options'] == 'nosniff' and r['X-Frame-Options'] == 'DENY' and r['Referrer-Policy'] == 'same-origin'


def test_la_pagina_publica_no_tiene_scripts_en_linea(cliente):
    import re
    html = pagina(cliente)
    for etiqueta in re.findall(r'<script\b[^>]*>', html):
        assert 'src="/web.js?v=' in etiqueta or 'type="application/json"' in etiqueta, etiqueta
    assert ' onclick=' not in html and 'javascript:' not in html


def test_el_pie_muestra_contacto_y_solo_las_redes_configuradas(cliente):
    config = Config.obtener()
    config['negocio'].update(telefono='728 12705', direccion='Av. Ganadera', mapa='https://maps.app.goo.gl/x', facebook='https://facebook.com/oasis',
                             instagram='', tiktok='https://tiktok.com/@oasis')
    Config.guardar(config)
    html = pagina(cliente)
    pie = html[html.index('<footer>'):html.index('</footer>')]
    assert 'tel:72812705' in pie and 'Av. Ganadera' in pie and 'https://maps.app.goo.gl/x' in pie and 'Explora' in pie
    assert 'aria-label="Facebook"' in pie and 'aria-label="TikTok"' in pie and 'aria-label="Instagram"' not in pie
    assert 'aria-label="WhatsApp"' in pie and 'Ingreso del personal' not in pie and 'href="/panel"' not in pie


def test_el_boton_flotante_usa_el_logo_y_no_dice_whatsapp(cliente):
    html = pagina(cliente)
    flotante = html[html.index('class="flotante"'):]
    flotante = flotante[:flotante.index('</a>')]
    assert '#i-whatsapp' in flotante and 'aria-label="Escribir por WhatsApp"' in flotante
    assert '>WhatsApp<' not in flotante
