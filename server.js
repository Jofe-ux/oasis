process.env.TZ = process.env.TZ || 'America/La_Paz';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const abrir = require('./lib/db');
const crearApi = require('./lib/api');

const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const PUBLICO = path.join(__dirname, 'public');

function crearServidor(carpeta) {
  const db = abrir(carpeta);
  const { rutas, usuarioDe } = crearApi(db, carpeta);

  function responder(res, estado, datos, cabeceras = {}) {
    res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cabeceras });
    res.end(JSON.stringify(datos ?? {}));
  }

  async function leerCuerpo(req) {
    const partes = [];
    let total = 0;
    for await (const parte of req) {
      total += parte.length;
      if (total > 6e6) throw Object.assign(new Error('El archivo es demasiado grande.'), { estado: 413 });
      partes.push(parte);
    }
    return JSON.parse(Buffer.concat(partes).toString() || '{}') || {};
  }

  async function api(req, res, url) {
    const ruta = rutas.find(r => r[0] === req.method && r[1] === url.pathname.slice(5));
    if (!ruta) return responder(res, 404, { error: 'No existe.' });
    // Exigir JSON impide que otra página envíe formularios en nombre del usuario.
    if (req.method === 'POST' && !String(req.headers['content-type']).startsWith('application/json')) return responder(res, 415, { error: 'Formato no admitido.' });

    const token = /(?:^|;\s*)oasis=([a-f0-9]+)/.exec(req.headers.cookie || '')?.[1];
    const usuario = usuarioDe(token);
    const rol = ruta[2];
    if (rol && !usuario) return responder(res, 401, { error: 'Inicia sesión.' });
    if (rol === 'admin' && usuario.rol !== 'admin') return responder(res, 403, { error: 'Solo el administrador puede hacer esto.' });

    // En Render todas las conexiones llegan por su proxy: la dirección real viene en la cabecera.
    const reenviada = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const directa = req.socket.remoteAddress;
    const ip = process.env.RENDER && reenviada ? reenviada : directa;
    const local = !process.env.RENDER && !reenviada && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(directa);
    const cuerpo = req.method === 'POST' ? await leerCuerpo(req) : {};
    const r = ruta[3]({ cuerpo, usuario, token, ip, local, consulta: url.searchParams });

    const cabeceras = {};
    if (r && typeof r.token === 'string') {
      const seguro = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      cabeceras['Set-Cookie'] = `oasis=${r.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${r.token ? 43200 : 0}${seguro}`;
      delete r.token;
    }
    if (r?.descarga) {
      cabeceras['Content-Disposition'] = `attachment; filename="${r.descarga}"`;
      return responder(res, 200, r.contenido, cabeceras);
    }
    responder(res, 200, r, cabeceras);
  }

  function archivo(res, pathname) {
    if (pathname === '/') pathname = '/index.html';
    if (pathname === '/panel') pathname = '/panel.html';
    const esFoto = pathname.startsWith('/fotos/');
    const base = esFoto ? path.join(carpeta, 'fotos') : PUBLICO;
    const destino = path.join(base, esFoto ? pathname.slice(7) : pathname);
    const tipo = TIPOS[path.extname(destino).toLowerCase()];
    if (!destino.startsWith(base + path.sep) || !tipo) { res.writeHead(404); return res.end('No encontrado'); }
    fs.readFile(destino, (error, datos) => {
      if (error) { res.writeHead(404); return res.end('No encontrado'); }
      res.writeHead(200, { 'Content-Type': tipo, 'X-Content-Type-Options': 'nosniff',
        'Cache-Control': esFoto ? 'public, max-age=31536000, immutable' : 'no-cache' });
      res.end(datos);
    });
  }

  const servidor = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://local');
      if (url.pathname.startsWith('/api/')) await api(req, res, url);
      else archivo(res, decodeURIComponent(url.pathname));
    } catch (e) {
      if (e.estado) return responder(res, e.estado, { error: e.message });
      if (e instanceof SyntaxError || e instanceof URIError) return responder(res, 400, { error: 'Solicitud no válida.' });
      console.error(e);
      responder(res, 500, { error: 'Ocurrió un error en el servidor.' });
    }
  });
  servidor.on('close', db.cerrar);
  return servidor;
}

if (require.main === module) {
  const puerto = Number(process.env.PORT) || 3000;
  const anfitrion = process.env.HOST || '127.0.0.1';
  crearServidor(process.env.DATA_DIR || path.join(__dirname, 'datos'))
    .on('error', e => {
      if (e.code !== 'EADDRINUSE') throw e;
      console.error(`El puerto ${puerto} ya está en uso: es probable que Oasis ya esté encendido. Abre http://localhost:${puerto}`);
      process.exit(1);
    })
    .listen(puerto, anfitrion, () => console.log(`Oasis listo: http://localhost:${puerto}  (panel: /panel)`));
}

module.exports = crearServidor;
