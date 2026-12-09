// Limpia lo que llega del panel: solo se guardan campos conocidos y con el tipo correcto.
class Error400 extends Error { constructor(m, estado = 400) { super(m); this.estado = estado; } }

const texto = (v, max = 200) => String(v ?? '').trim().slice(0, max);
function numero(v, min, max, nombre) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error400(`${nombre}: escribe un número entre ${min} y ${max}.`);
  return n;
}
const entero = (v, min, max, nombre) => Math.round(numero(v, min, max, nombre));
const lista = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const foto = v => (/^\/(fotos|img)\/[\w.-]+$/.test(v) ? v : '');
const color = (v, def) => (/^#[0-9a-f]{6}$/i.test(v) ? v : def);
const enlace = v => (/^https:\/\//i.test(texto(v, 300)) ? texto(v, 300) : '');
const hora = v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '00:00');
const regla = (v, nombre) => ({
  bloque: entero(v.bloque, 1, 1440, `${nombre}, fracción`),
  minimo: entero(v.minimo, 0, 1440, `${nombre}, mínimo`),
  tolerancia: entero(v.tolerancia, 0, 1439, `${nombre}, tolerancia`)
});

const secciones = {
  negocio: v => ({
    nombre: texto(v.nombre, 40) || 'Oasis', eslogan: texto(v.eslogan, 90), descripcion: texto(v.descripcion, 300),
    telefono: texto(v.telefono, 20), whatsapp: texto(v.whatsapp, 20).replace(/\D/g, ''), direccion: texto(v.direccion, 120),
    mapa: enlace(v.mapa), coordenadas: /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(v.coordenadas) ? v.coordenadas : '',
    facebook: enlace(v.facebook), instagram: enlace(v.instagram), tiktok: enlace(v.tiktok)
  }),
  apariencia: v => ({
    principal: color(v.principal, '#0e7c86'), acento: color(v.acento, '#ff8a5b'), oscuro: color(v.oscuro, '#0b2530'),
    logo: foto(v.logo), portada: foto(v.portada), fotoNosotros: foto(v.fotoNosotros)
  }),
  nosotros: v => ({ titulo: texto(v.titulo, 90), texto: texto(v.texto, 1200) }),
  servicios: v => lista(v, 12).map(s => ({
    titulo: texto(s.titulo, 50), lugar: texto(s.lugar, 40), texto: texto(s.texto, 300), foto: foto(s.foto),
    precio: ['billar', 'piscina', 'eventos'].includes(s.precio) ? s.precio : ''
  })).filter(s => s.titulo),
  galeria: v => lista(v, 40).map(foto).filter(Boolean),
  horarios: v => ({
    publicar: !!v.publicar,
    dias: [0, 1, 2, 3, 4, 5, 6].map(i => {
      const d = v.dias?.[i] || {};
      return { abierto: !!d.abierto, de: hora(d.de), a: hora(d.a) };
    })
  }),
  preguntas: v => lista(v, 30).map(q => ({ p: texto(q.p, 150), r: texto(q.r, 600) })).filter(q => q.p && q.r),
  billar: v => ({
    ...regla(v, 'Billar'),
    mesas: lista(v.mesas, 50).map((m, i) => ({
      id: entero(m.id, 1, 9999, 'Mesa'), nombre: texto(m.nombre, 30) || `Mesa ${i + 1}`,
      precio: numero(m.precio, 0, 100000, 'Precio de mesa')
    })),
    especiales: lista(v.especiales, 20).map(e => ({
      nombre: texto(e.nombre, 40), dias: lista(e.dias, 7).map(Number).filter(d => d >= 0 && d <= 6),
      desde: hora(e.desde), hasta: hora(e.hasta), precio: numero(e.precio, 0, 100000, 'Precio especial')
    }))
  }),
  piscina: v => ({ ...regla(v, 'Piscina'), modo: v.modo === 'grupo' ? 'grupo' : 'persona', precio: numero(v.precio, 0, 100000, 'Precio de piscina') }),
  paquetes: v => lista(v, 20).map(p => ({
    nombre: texto(p.nombre, 60), precio: numero(p.precio, 0, 1000000, 'Precio del paquete'), bloqueaPiscina: !!p.bloqueaPiscina
  })).filter(p => p.nombre),
  metodosPago: v => {
    const m = lista(v, 8).map(x => texto(x, 30)).filter(Boolean);
    if (!m.length) throw new Error400('Deja al menos un método de pago.');
    return m;
  },
  mostrarPrecios: v => !!v
};

module.exports = { secciones, Error400, texto, numero, entero };
