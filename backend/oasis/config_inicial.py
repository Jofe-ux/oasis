"""Valores con los que arranca el sistema. Todo se cambia desde el panel, no aquí.
Es la traducción de lib/config-inicial.js de la versión en Node."""

CONFIG_INICIAL = {
    'negocio': {
        'nombre': 'Oasis',
        'eslogan': 'Billar, piscina y eventos en un solo lugar',
        'descripcion': 'Juega billar en la planta alta, refréscate en la piscina o celebra en nuestro salón de eventos.',
        'telefono': '72812705',
        'whatsapp': '59172812705',
        'direccion': 'Av. Ganadera, Trinidad, Beni',
        'mapa': 'https://maps.app.goo.gl/BWdZPZorW6M4vXvy8',
        'coordenadas': '-14.8209005,-64.9030361',
        'facebook': '',
        'instagram': '',
        'tiktok': '',
    },
    'apariencia': {
        'principal': '#0e7c86', 'acento': '#ff8a5b', 'oscuro': '#0b2530',
        'logo': '/img/logo.png', 'portada': '/img/fachada.jpg', 'fotoNosotros': '/img/fachada.jpg',
    },
    'nosotros': {
        'titulo': 'Un lugar para juntarse en Trinidad',
        'texto': ('Oasis está sobre la Av. Ganadera. En la planta alta tenemos las mesas de billar; abajo, '
                  'el salón de eventos y la piscina, que puedes alquilar juntos o usar por hora.'),
    },
    'servicios': [
        {'titulo': 'Billar', 'lugar': 'Planta alta', 'texto': 'Mesas para jugar con tus amigos. Pagas el tiempo que usas.', 'foto': '', 'precio': 'billar'},
        {'titulo': 'Piscina', 'lugar': 'Planta baja', 'texto': 'Refréscate pagando por hora.', 'foto': '', 'precio': 'piscina'},
        {'titulo': 'Salón de eventos', 'lugar': 'Planta baja', 'texto': 'Cumpleaños, reuniones y festejos, con la piscina incluida.', 'foto': '', 'precio': 'eventos'},
    ],
    'galeria': [],
    # Horario por día (0 = domingo). No se muestra en la web hasta que el dueño lo confirme.
    'horarios': {'publicar': False, 'dias': [{'abierto': True, 'de': '14:00', 'a': '23:00'} for _ in range(7)]},
    'preguntas': [
        {'p': '¿Cómo reservo el salón de eventos?', 'r': 'Elige un día libre en el calendario y escríbenos por WhatsApp.'},
        {'p': '¿Se puede usar la piscina sin alquilar el salón?', 'r': 'Sí, se paga por hora, salvo los días en que está alquilada para un evento.'},
        {'p': '¿Dónde están ubicados?', 'r': 'En la Av. Ganadera, Trinidad. Abajo tienes el mapa.'},
    ],
    # Precios en 0 = "consultar" en la web. El dueño los define en el panel.
    'billar': {'mesas': [], 'bloque': 15, 'minimo': 15, 'tolerancia': 0, 'especiales': []},
    'piscina': {'modo': 'persona', 'precio': 0, 'bloque': 60, 'minimo': 60, 'tolerancia': 0},
    'paquetes': [{'nombre': 'Salón de eventos + piscina', 'precio': 0, 'bloqueaPiscina': True}],
    'metodosPago': ['Efectivo', 'QR'],
    'mostrarPrecios': True,
}
