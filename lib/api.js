const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { red, transcurrido, importeTiempo, precioVigente } = require('../public/calculo');
const { secciones, Error400, texto, numero, entero } = require('./validar-config');

function dia(ms = Date.now()) {
  const d = new Date(ms), dos = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}
const cifrar = (clave, sal = crypto.randomBytes(16).toString('hex')) => sal + ':' + crypto.scryptSync(clave, sal, 32).toString('hex');
function coincide(clave, guardada) {
  const sal = guardada.split(':')[0];
  return crypto.timingSafeEqual(Buffer.from(cifrar(clave, sal)), Buffer.from(guardada));
}

module.exports = function crearApi(db, carpeta) {
  const { uno, todos, correr, transaccion, config, guardarConfig } = db;
  const intentos = new Map();   // freno a quien prueba contraseñas
  const codigo = process.env.CODIGO_INSTALACION || '';

  // Cuenta los fallos del último minuto por clave y corta al pasar el máximo.
  function frenar(clave, maximo) {
    const f = intentos.get(clave);
    if (f && f.n >= maximo && Date.now() - f.cuando < 60000) throw new Error400('Demasiados intentos. Espera un minuto.', 429);
  }
  function fallo(clave) {
    const f = intentos.get(clave);
    if (intentos.size > 5000) intentos.clear();
    intentos.set(clave, { n: f && Date.now() - f.cuando < 60000 ? f.n + 1 : 1, cuando: Date.now() });
  }
  const mismoTexto = (a, b) => crypto.timingSafeEqual(
    crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());

  // Un solo archivo con la base de datos (sin sesiones abiertas) y las fotos.
  function respaldo() {
    const copia = path.join(carpeta, `copia-${crypto.randomBytes(6).toString('hex')}.db`);
    try {
      db.copiar(copia);
      const fotos = {};
      for (const f of fs.readdirSync(path.join(carpeta, 'fotos'))) fotos[f] = fs.readFileSync(path.join(carpeta, 'fotos', f), 'base64');
      return { oasis: 1, creado: new Date().toISOString(), base: fs.readFileSync(copia, 'base64'), fotos };
    } finally {
      fs.rmSync(copia, { force: true });
    }
  }

  function datosUsuario(c) {
    const usuario = texto(c.usuario, 30), nombre = texto(c.nombre, 60);
    if (!/^[\w.-]{3,30}$/.test(usuario)) throw new Error400('El usuario debe tener de 3 a 30 letras o números, sin espacios.');
    if (!nombre) throw new Error400('Escribe el nombre.');
    return { usuario, nombre };
  }
  function claveValida(clave) {
    if (typeof clave !== 'string' || clave.length < 8 || clave.length > 100) throw new Error400('La contraseña debe tener al menos 8 caracteres.');
    return clave;
  }
  function iniciarSesion(u) {
    const token = crypto.randomBytes(32).toString('hex');
    correr('DELETE FROM sesiones WHERE vence < ?', Date.now());
    correr('INSERT INTO sesiones VALUES (?,?,?)', token, u.id, Date.now() + 12 * 3600e3);
    return { token, usuario: { id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol } };
  }
  const usuarioDe = token => token && uno(
    `SELECT u.id, u.usuario, u.nombre, u.rol FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
     WHERE s.token = ? AND s.vence > ?`, token, Date.now()) || null;

  function metodoValido(m) {
    if (!config().metodosPago.includes(m)) throw new Error400('Elige un método de pago.');
    return m;
  }
  function registrarCobro(u, { servicio, detalle, tiempo = 0, items = [], total, metodo }) {
    const productos = red(items.reduce((t, i) => t + i.precio * i.cantidad, 0));
    const costo = red(items.reduce((t, i) => t + i.costo * i.cantidad, 0));
    correr(`INSERT INTO cobros (cuando, dia, servicio, detalle, tiempo, productos, total, costo, metodo, usuario, items)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
      Date.now(), dia(), servicio, detalle, tiempo, productos, total, costo, metodo, u.nombre, JSON.stringify(items));
  }
  function mover(u, productoId, cantidad, motivo) {
    correr('UPDATE productos SET stock = stock + ? WHERE id = ?', cantidad, productoId);
    correr('INSERT INTO movimientos (producto_id, cantidad, motivo, usuario, cuando) VALUES (?,?,?,?,?)',
      productoId, cantidad, motivo, u.nombre, Date.now());
  }
  // Descuenta del inventario y devuelve la línea de venta con el precio del momento.
  function sacar(u, productoId, cantidad, motivo) {
    const p = uno('SELECT * FROM productos WHERE id = ? AND activo = 1', Number(productoId));
    if (!p) throw new Error400('Ese producto no existe.');
    const n = entero(cantidad, 1, 1000, 'Cantidad');
    if (p.stock < n) throw new Error400(`Solo quedan ${p.stock} de ${p.nombre}.`);
    mover(u, p.id, -n, motivo);
    return { producto: p.id, nombre: p.nombre, precio: p.precio, costo: p.costo, cantidad: n };
  }
  function cuenta(id) {
    const c = uno('SELECT * FROM cuentas WHERE id = ?', Number(id));
    if (!c) throw new Error400('Esa cuenta ya fue cerrada. Actualiza la pantalla.', 409);
    return { ...c, regla: JSON.parse(c.regla), consumos: JSON.parse(c.consumos) };
  }
  function importes(c, hasta) {
    const ms = transcurrido(c, hasta);
    const tiempo = importeTiempo(ms, c.precio, c.regla, c.multiplicador);
    const productos = red(c.consumos.reduce((t, i) => t + i.precio * i.cantidad, 0));
    return { ms, tiempo, productos, total: red(tiempo + productos) };
  }
  const alquiladaHoy = () => uno('SELECT cliente FROM reservas WHERE fecha = ? AND bloquea_piscina = 1', dia());

  function guardarFoto(datos) {
    const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(datos || '');
    if (!m) throw new Error400('Sube una imagen JPG, PNG o WEBP.');
    const bytes = Buffer.from(m[1], 'base64');
    const ext = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'jpg'
      : bytes.subarray(1, 4).toString() === 'PNG' ? 'png'
      : bytes.subarray(8, 12).toString() === 'WEBP' ? 'webp' : null;
    if (!ext || bytes.length > 4e6) throw new Error400('La imagen no es válida o pesa más de 4 MB.');
    const nombre = crypto.randomBytes(8).toString('hex') + '.' + ext;
    fs.writeFileSync(path.join(carpeta, 'fotos', nombre), bytes);
    return '/fotos/' + nombre;
  }

  function productoLimpio(c) {
    const nombre = texto(c.nombre, 60);
    if (!nombre) throw new Error400('Escribe el nombre del producto.');
    return [nombre, texto(c.categoria, 30) || 'Otros', numero(c.precio, 0, 100000, 'Precio'),
      numero(c.costo, 0, 100000, 'Costo'), entero(c.minimo, 0, 100000, 'Stock mínimo'), c.activo === false ? 0 : 1];
  }

  // [método, ruta, rol necesario, manejador]. rol: null = público.
  const rutas = [
    ['GET', 'publico', null, () => {
      const { metodosPago, ...c } = config();
      return {
        ...c,
        billar: { ...c.billar, mesas: c.billar.mesas.map(m => ({ nombre: m.nombre, precio: m.precio })) },
        ocupadas: todos('SELECT DISTINCT fecha FROM reservas WHERE fecha >= ?', dia()).map(r => r.fecha),
        hoy: dia()
      };
    }],
    ['GET', 'yo', null, ({ usuario, local }) => ({ usuario, sinUsuarios: !uno('SELECT 1 FROM usuarios'), pideCodigo: !local })],
    ['POST', 'primer-usuario', null, ({ cuerpo, local, ip }) => {
      // Fuera de la propia computadora hace falta el código secreto del servidor.
      if (!local) {
        if (codigo.length < 12) throw new Error400('Falta definir CODIGO_INSTALACION (12 caracteres o más) en el servidor.', 403);
        frenar('instalar', 10);
        if (!mismoTexto(String(cuerpo.codigo || '').trim(), codigo)) { fallo('instalar'); throw new Error400('El código de instalación no es correcto.', 403); }
      }
      if (uno('SELECT 1 FROM usuarios')) throw new Error400('Ya existe un administrador.', 403);
      const { usuario, nombre } = datosUsuario(cuerpo);
      correr("INSERT INTO usuarios (usuario, nombre, rol, clave) VALUES (?,?,'admin',?)", usuario, nombre, cifrar(claveValida(cuerpo.clave)));
      return iniciarSesion(uno('SELECT * FROM usuarios WHERE usuario = ?', usuario));
    }],
    ['POST', 'entrar', null, ({ cuerpo, ip }) => {
      const nombre = texto(cuerpo.usuario, 30).toLowerCase();
      // Doble freno: por equipo y por usuario, porque la dirección puede falsearse.
      frenar(`${ip} ${nombre}`, 5);
      frenar(nombre, 20);
      const u = uno('SELECT * FROM usuarios WHERE usuario = ?', nombre);
      if (!u || !coincide(String(cuerpo.clave).slice(0, 100), u.clave)) {
        fallo(`${ip} ${nombre}`);
        fallo(nombre);
        throw new Error400('Usuario o contraseña incorrectos.', 401);
      }
      intentos.delete(`${ip} ${nombre}`);
      intentos.delete(nombre);
      return iniciarSesion(u);
    }],
    ['POST', 'salir', null, ({ token }) => { correr('DELETE FROM sesiones WHERE token = ?', token || ''); return { token: '' }; }],

    ['GET', 'estado', 'cajero', () => {
      const c = config();
      return {
        ahora: Date.now(), hoy: dia(), config: c,
        cuentas: todos('SELECT id FROM cuentas ORDER BY inicio').map(x => cuenta(x.id)),
        productos: todos('SELECT * FROM productos ORDER BY categoria, nombre'),
        reservas: todos('SELECT * FROM reservas WHERE fecha >= ? OR pagado < total ORDER BY fecha', dia()),
        alquilada: alquiladaHoy()?.cliente || null
      };
    }],

    ['POST', 'billar/abrir', 'cajero', ({ cuerpo }) => {
      const { billar } = config();
      const mesa = billar.mesas.find(m => m.id === Number(cuerpo.mesa));
      if (!mesa) throw new Error400('Esa mesa no existe.');
      if (uno('SELECT 1 FROM cuentas WHERE mesa = ?', mesa.id)) throw new Error400('La mesa ya está ocupada.', 409);
      const precio = precioVigente(mesa.precio, billar.especiales, new Date());
      const { bloque, minimo, tolerancia } = billar;
      correr(`INSERT INTO cuentas (tipo, mesa, nombre, precio, regla, inicio, desde) VALUES ('billar',?,?,?,?,?,?)`,
        mesa.id, mesa.nombre, precio, JSON.stringify({ bloque, minimo, tolerancia }), Date.now(), Date.now());
    }],
    ['POST', 'piscina/abrir', 'cajero', ({ cuerpo }) => {
      if (alquiladaHoy()) throw new Error400('Hoy la piscina está alquilada para un evento.', 409);
      const { piscina } = config();
      const personas = entero(cuerpo.personas, 1, 500, 'Personas');
      const nombre = texto(cuerpo.nombre, 40);
      if (!nombre) throw new Error400('Escribe un nombre.');
      const { bloque, minimo, tolerancia } = piscina;
      correr(`INSERT INTO cuentas (tipo, nombre, personas, precio, multiplicador, regla, inicio, desde) VALUES ('piscina',?,?,?,?,?,?,?)`,
        nombre, personas, piscina.precio, piscina.modo === 'persona' ? personas : 1,
        JSON.stringify({ bloque, minimo, tolerancia }), Date.now(), Date.now());
    }],
    ['POST', 'cuenta/pausar', 'cajero', ({ cuerpo }) => {
      const c = cuenta(cuerpo.id);
      correr('UPDATE cuentas SET acumulado = ?, desde = ? WHERE id = ?',
        transcurrido(c, Date.now()), c.desde ? null : Date.now(), c.id);
    }],
    ['POST', 'cuenta/mover', 'cajero', ({ cuerpo }) => {
      const c = cuenta(cuerpo.id);
      const mesa = config().billar.mesas.find(m => m.id === Number(cuerpo.mesa));
      if (c.tipo !== 'billar' || !mesa || uno('SELECT 1 FROM cuentas WHERE mesa = ?', mesa.id)) throw new Error400('Esa mesa no está libre.', 409);
      correr('UPDATE cuentas SET mesa = ?, nombre = ? WHERE id = ?', mesa.id, mesa.nombre, c.id);
    }],
    ['POST', 'cuenta/consumo', 'cajero', ({ cuerpo, usuario }) => transaccion(() => {
      const c = cuenta(cuerpo.id);
      c.consumos.push(sacar(usuario, cuerpo.producto, cuerpo.cantidad, `Consumo en ${c.nombre}`));
      correr('UPDATE cuentas SET consumos = ? WHERE id = ?', JSON.stringify(c.consumos), c.id);
    })],
    ['POST', 'cuenta/quitar-consumo', 'cajero', ({ cuerpo, usuario }) => transaccion(() => {
      const c = cuenta(cuerpo.id);
      const [item] = c.consumos.splice(entero(cuerpo.indice, 0, c.consumos.length - 1, 'Consumo'), 1);
      mover(usuario, item.producto, item.cantidad, `Quitado de ${c.nombre}`);
      correr('UPDATE cuentas SET consumos = ? WHERE id = ?', JSON.stringify(c.consumos), c.id);
    })],
    ['POST', 'cuenta/cobrar', 'cajero', ({ cuerpo, usuario }) => transaccion(() => {
      const c = cuenta(cuerpo.id);
      // "hasta" es el momento en que se mostró el total al cliente; se acepta hasta 5 minutos después.
      const ahora = Date.now(), hasta = Number(cuerpo.hasta);
      const i = importes(c, hasta <= ahora && hasta > ahora - 300000 ? Math.max(hasta, c.desde || 0) : ahora);
      const minutos = Math.ceil(i.ms / 60000);
      registrarCobro(usuario, {
        servicio: c.tipo === 'billar' ? 'Billar' : 'Piscina',
        detalle: `${c.nombre}${c.tipo === 'piscina' ? ` (${c.personas} pers.)` : ''}, ${minutos} min`,
        tiempo: i.tiempo, items: c.consumos, total: i.total, metodo: metodoValido(cuerpo.metodo)
      });
      correr('DELETE FROM cuentas WHERE id = ?', c.id);
    })],
    ['POST', 'cuenta/anular', 'cajero', ({ cuerpo, usuario }) => transaccion(() => {
      const c = cuenta(cuerpo.id);
      // Un cajero solo puede anular recién abierta; evita borrar tiempo jugado sin cobrar.
      if (usuario.rol !== 'admin' && transcurrido(c, Date.now()) > 5 * 60000) throw new Error400('Pasados 5 minutos, solo el administrador puede anular.', 403);
      for (const x of c.consumos) mover(usuario, x.producto, x.cantidad, `Anulación de ${c.nombre}`);
      correr('DELETE FROM cuentas WHERE id = ?', c.id);
    })],

    ['POST', 'ventas', 'cajero', ({ cuerpo, usuario }) => transaccion(() => {
      if (!Array.isArray(cuerpo.items) || !cuerpo.items.length) throw new Error400('Agrega productos a la venta.');
      const items = cuerpo.items.slice(0, 100).map(x => sacar(usuario, x.producto, x.cantidad, 'Venta'));
      registrarCobro(usuario, {
        servicio: 'Venta', detalle: items.map(i => `${i.cantidad} × ${i.nombre}`).join(', '), items,
        total: red(items.reduce((t, i) => t + i.precio * i.cantidad, 0)), metodo: metodoValido(cuerpo.metodo)
      });
    })],

    ['POST', 'productos', 'admin', ({ cuerpo, usuario }) => transaccion(() => {
      const datos = productoLimpio(cuerpo);
      if (cuerpo.id) {
        correr('UPDATE productos SET nombre=?, categoria=?, precio=?, costo=?, minimo=?, activo=? WHERE id=?', ...datos, Number(cuerpo.id));
      } else {
        const r = correr('INSERT INTO productos (nombre, categoria, precio, costo, minimo, activo) VALUES (?,?,?,?,?,?)', ...datos);
        const stock = entero(cuerpo.stock || 0, 0, 100000, 'Stock inicial');
        if (stock) mover(usuario, Number(r.lastInsertRowid), stock, 'Stock inicial');
      }
    })],
    ['POST', 'productos/stock', 'admin', ({ cuerpo, usuario }) => transaccion(() => {
      const p = uno('SELECT * FROM productos WHERE id = ?', Number(cuerpo.id));
      if (!p) throw new Error400('Ese producto no existe.');
      const n = entero(cuerpo.cantidad, -100000, 100000, 'Cantidad');
      if (!n || p.stock + n < 0) throw new Error400('La cantidad dejaría el stock en negativo o no cambia nada.');
      mover(usuario, p.id, n, texto(cuerpo.motivo, 80) || (n > 0 ? 'Compra' : 'Ajuste'));
    })],
    ['GET', 'movimientos', 'admin', () => todos(
      `SELECT m.*, p.nombre AS producto FROM movimientos m JOIN productos p ON p.id = m.producto_id ORDER BY m.id DESC LIMIT 100`)],

    ['POST', 'reservas', 'cajero', ({ cuerpo, usuario }) => transaccion(() => {
      const fecha = texto(cuerpo.fecha, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha < dia()) throw new Error400('Elige una fecha desde hoy.');
      const paquete = config().paquetes.find(p => p.nombre === cuerpo.paquete);
      if (!paquete) throw new Error400('Elige un paquete.');
      if (uno('SELECT 1 FROM reservas WHERE fecha = ?', fecha)) throw new Error400('Esa fecha ya está reservada.', 409);
      if (paquete.bloqueaPiscina && fecha === dia() && uno("SELECT 1 FROM cuentas WHERE tipo = 'piscina'")) throw new Error400('Hay personas en la piscina. Cóbralas antes de alquilar hoy.', 409);
      const cliente = texto(cuerpo.cliente, 60);
      if (!cliente) throw new Error400('Escribe el nombre del cliente.');
      const total = numero(cuerpo.total, 0, 1000000, 'Precio total');
      const adelanto = numero(cuerpo.adelanto || 0, 0, total, 'Adelanto');
      correr('INSERT INTO reservas (fecha, paquete, bloquea_piscina, cliente, telefono, total, pagado, nota) VALUES (?,?,?,?,?,?,?,?)',
        fecha, paquete.nombre, paquete.bloqueaPiscina ? 1 : 0, cliente, texto(cuerpo.telefono, 20), total, adelanto, texto(cuerpo.nota, 200));
      if (adelanto) registrarCobro(usuario, { servicio: 'Eventos', detalle: `Adelanto de ${cliente}, ${fecha}`, total: adelanto, metodo: metodoValido(cuerpo.metodo) });
    })],
    ['POST', 'reservas/pagar', 'cajero', ({ cuerpo, usuario }) => transaccion(() => {
      const r = uno('SELECT * FROM reservas WHERE id = ?', Number(cuerpo.id));
      if (!r || r.pagado >= r.total) throw new Error400('Esa reserva no tiene saldo.', 409);
      const monto = numero(cuerpo.monto, 0.01, red(r.total - r.pagado), 'Monto');
      correr('UPDATE reservas SET pagado = ? WHERE id = ?', red(r.pagado + monto), r.id);
      registrarCobro(usuario, { servicio: 'Eventos', detalle: `Pago de ${r.cliente}, ${r.fecha}`, total: monto, metodo: metodoValido(cuerpo.metodo) });
    })],
    ['POST', 'reservas/anular', 'admin', ({ cuerpo }) => { correr('DELETE FROM reservas WHERE id = ?', Number(cuerpo.id)); }],

    ['GET', 'reporte', 'cajero', ({ consulta, usuario }) => {
      const valida = f => /^\d{4}-\d{2}-\d{2}$/.test(f) ? f : dia();
      // El cajero solo ve el día de hoy; el historial y la ganancia son del administrador.
      const admin = usuario.rol === 'admin';
      const desde = admin ? valida(consulta.get('desde')) : dia();
      const hasta = admin ? valida(consulta.get('hasta')) : dia();
      return todos('SELECT * FROM cobros WHERE dia BETWEEN ? AND ? ORDER BY id DESC', desde, hasta)
        .map(({ items, costo, ...c }) => admin ? { ...c, costo } : c);
    }],

    ['POST', 'config', 'admin', ({ cuerpo }) => {
      const validar = Object.hasOwn(secciones, cuerpo.seccion) && secciones[cuerpo.seccion];
      if (!validar) throw new Error400('Sección desconocida.');
      const c = config();
      c[cuerpo.seccion] = validar(cuerpo.valor);
      if (cuerpo.seccion === 'billar') {
        const ids = new Set(c.billar.mesas.map(m => m.id));
        if (ids.size !== c.billar.mesas.length) throw new Error400('Hay mesas repetidas.');
        if (todos('SELECT mesa FROM cuentas WHERE mesa IS NOT NULL').some(x => !ids.has(x.mesa))) throw new Error400('No puedes quitar una mesa que está ocupada.', 409);
      }
      guardarConfig(c);
    }],
    ['POST', 'foto', 'admin', ({ cuerpo }) => ({ url: guardarFoto(cuerpo.datos) })],

    ['GET', 'respaldo', 'admin', () => ({ descarga: `oasis-${dia()}.respaldo.json`, contenido: respaldo() })],

    ['GET', 'usuarios', 'admin', () => todos('SELECT id, usuario, nombre, rol FROM usuarios ORDER BY nombre')],
    ['POST', 'usuarios', 'admin', ({ cuerpo }) => {
      const { usuario, nombre } = datosUsuario(cuerpo);
      if (uno('SELECT 1 FROM usuarios WHERE usuario = ?', usuario)) throw new Error400('Ese usuario ya existe.');
      correr('INSERT INTO usuarios (usuario, nombre, rol, clave) VALUES (?,?,?,?)',
        usuario, nombre, cuerpo.rol === 'admin' ? 'admin' : 'cajero', cifrar(claveValida(cuerpo.clave)));
    }],
    ['POST', 'usuarios/clave', 'admin', ({ cuerpo }) => {
      correr('UPDATE usuarios SET clave = ? WHERE id = ?', cifrar(claveValida(cuerpo.clave)), Number(cuerpo.id));
      correr('DELETE FROM sesiones WHERE usuario_id = ?', Number(cuerpo.id));
    }],
    ['POST', 'usuarios/borrar', 'admin', ({ cuerpo, usuario }) => {
      if (Number(cuerpo.id) === usuario.id) throw new Error400('No puedes borrar tu propia cuenta.');
      correr('DELETE FROM usuarios WHERE id = ?', Number(cuerpo.id));
    }]
  ];

  return { rutas, usuarioDe };
};
