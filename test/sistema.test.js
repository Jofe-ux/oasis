process.env.TZ = 'America/La_Paz';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crearServidor = require('../server');
const abrir = require('../lib/db');
const restaurar = require('../restaurar');
const { importeTiempo, precioVigente } = require('../public/calculo');

const min = 60000;

test('cobro por fracción, mínimo y tolerancia', () => {
  const r = { bloque: 15, minimo: 30, tolerancia: 5 };
  assert.equal(importeTiempo(1 * min, 20, r), 10);   // mínimo 30
  assert.equal(importeTiempo(35 * min, 20, r), 10);  // dentro de la tolerancia
  assert.equal(importeTiempo(36 * min, 20, r), 15);
  assert.equal(importeTiempo(90 * min, 20, { bloque: 1, minimo: 0, tolerancia: 0 }, 3), 90);
});

test('tarifa especial que cruza medianoche', () => {
  const especiales = [{ dias: [5], desde: '22:00', hasta: '02:00', precio: 30 }];
  assert.equal(precioVigente(20, especiales, new Date('2026-12-11T23:00')), 30);  // viernes
  assert.equal(precioVigente(20, especiales, new Date('2026-12-12T01:00')), 30);  // madrugada del sábado
  assert.equal(precioVigente(20, especiales, new Date('2026-12-12T23:00')), 20);
});

test('flujo completo del sistema', async t => {
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-'));
  const servidor = crearServidor(carpeta);
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => servidor.close(() => { fs.rmSync(carpeta, { recursive: true, force: true }); r(); })));
  const base = `http://127.0.0.1:${servidor.address().port}`;

  async function pedir(ruta, cuerpo, cookie) {
    const r = await fetch(`${base}/api/${ruta}`, {
      method: cuerpo ? 'POST' : 'GET', body: cuerpo && JSON.stringify(cuerpo),
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) }
    });
    return { estado: r.status, datos: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] };
  }

  assert.equal((await pedir('estado')).estado, 401);
  const clave = 'clave-de-prueba';
  const admin = (await pedir('primer-usuario', { usuario: 'duenio', nombre: 'Prueba', clave })).cookie;
  assert.equal((await pedir('primer-usuario', { usuario: 'otro', nombre: 'X', clave })).estado, 403);
  const ok = async (ruta, cuerpo, cookie = admin) => {
    const r = await pedir(ruta, cuerpo, cookie);
    assert.equal(r.estado, 200, `${ruta}: ${r.datos.error}`);
    return r.datos;
  };

  await ok('config', { seccion: 'billar', valor: { bloque: 15, minimo: 15, tolerancia: 0, especiales: [], mesas: [{ id: 1, nombre: 'Mesa 1', precio: 20 }] } });
  await ok('productos', { nombre: 'Gaseosa', categoria: 'Bebidas', precio: 8, costo: 5, stock: 3, minimo: 1 });
  let estado = await ok('estado');
  const producto = estado.productos[0].id;

  await ok('billar/abrir', { mesa: 1 });
  assert.equal((await pedir('billar/abrir', { mesa: 1 }, admin)).estado, 409);
  const cuenta = (await ok('estado')).cuentas[0].id;
  await ok('cuenta/consumo', { id: cuenta, producto, cantidad: 2 });
  assert.equal((await pedir('ventas', { items: [{ producto, cantidad: 5 }], metodo: 'Efectivo' }, admin)).estado, 400);
  // Una venta que falla a medias no debe descontar nada.
  assert.equal((await pedir('ventas', { items: [{ producto, cantidad: 1 }, { producto, cantidad: 1 }], metodo: 'Efectivo' }, admin)).estado, 400);
  assert.equal((await ok('estado')).productos[0].stock, 1);
  await ok('cuenta/cobrar', { id: cuenta, metodo: 'QR', hasta: Date.now() });

  const hoy = (await ok('estado')).hoy;
  await ok('reservas', { fecha: hoy, paquete: 'Salón de eventos + piscina', cliente: 'Cliente', total: 500, adelanto: 100, metodo: 'Efectivo' });
  assert.equal((await pedir('piscina/abrir', { nombre: 'A', personas: 2 }, admin)).estado, 409);
  assert.equal((await pedir('reservas', { fecha: hoy, paquete: 'Salón de eventos + piscina', cliente: 'B', total: 1 }, admin)).estado, 409);

  const cobros = await ok('reporte');
  assert.deepEqual(cobros.map(c => c.total).sort((a, b) => a - b), [21, 100]);   // 5 de mesa + 16 de bebidas

  await ok('usuarios', { usuario: 'caja1', nombre: 'Caja', rol: 'cajero', clave });
  const cajero = (await pedir('entrar', { usuario: 'caja1', clave })).cookie;
  assert.equal((await pedir('config', { seccion: 'mostrarPrecios', valor: false }, cajero)).estado, 403);
  assert.equal((await ok('reporte', null, cajero))[0].costo, undefined);

  const publico = (await pedir('publico')).datos;
  assert.deepEqual(publico.ocupadas, [hoy]);
  assert.equal(publico.metodosPago, undefined);

  assert.equal((await pedir('respaldo', null, cajero)).estado, 403);
  const copia = await ok('respaldo');
  const archivo = path.join(carpeta, 'copia.json');
  fs.writeFileSync(archivo, JSON.stringify(copia));
  const destino = path.join(carpeta, 'restaurado');
  restaurar(archivo, destino);
  const recuperada = abrir(destino);
  assert.equal(recuperada.todos('SELECT * FROM cobros').length, 2);
  assert.equal(recuperada.todos('SELECT * FROM sesiones').length, 0);
  recuperada.cerrar();
  assert.throws(() => restaurar(archivo, destino), /Ya hay datos/);

  assert.equal((await fetch(`${base}/..%2fserver.js`)).status, 404);
  assert.equal((await fetch(`${base}/fotos/..%2foasis.db`)).status, 404);
});

test('en internet, la primera cuenta exige el código de instalación', async t => {
  process.env.CODIGO_INSTALACION = 'codigo-de-prueba-123';
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'oasis-'));
  const servidor = crearServidor(carpeta);
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => servidor.close(() => {
    delete process.env.CODIGO_INSTALACION;
    fs.rmSync(carpeta, { recursive: true, force: true });
    r();
  })));
  const crear = codigo => fetch(`http://127.0.0.1:${servidor.address().port}/api/primer-usuario`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.5' },
    body: JSON.stringify({ usuario: 'duenio', nombre: 'Prueba', clave: 'clave-de-prueba', codigo })
  });
  assert.equal((await crear('otro')).status, 403);
  assert.equal((await crear('codigo-de-prueba-123')).status, 200);
});
