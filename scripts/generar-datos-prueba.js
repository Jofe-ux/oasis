// Crea una carpeta de datos inventada (sin información real) y un archivo con los totales
// que cualquier importador debe reproducir.   node scripts/generar-datos-prueba.js [carpeta]
// Sirve para la etapa 6 de MIGRACION.md.
process.env.TZ = 'America/La_Paz';
const fs = require('node:fs');
const path = require('node:path');
const crearServidor = require('../server');
const abrir = require('../lib/db');

const carpeta = path.resolve(process.argv[2] || path.join(__dirname, '..', 'datos-prueba'));
if (fs.existsSync(carpeta)) { console.error(`Ya existe ${carpeta}. Bórrala o elige otra.`); process.exit(1); }

async function main() {
  const servidor = crearServidor(carpeta);
  await new Promise(r => servidor.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${servidor.address().port}/api/`;
  let cookie = '';
  async function pedir(ruta, cuerpo) {
    const r = await fetch(base + ruta, { method: cuerpo ? 'POST' : 'GET', body: cuerpo && JSON.stringify(cuerpo),
      headers: { 'Content-Type': 'application/json', Cookie: cookie } });
    const datos = await r.json();
    if (!r.ok) throw new Error(`${ruta}: ${datos.error}`);
    cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie;
    return datos;
  }

  await pedir('primer-usuario', { usuario: 'prueba', nombre: 'Usuario de prueba', clave: 'clave-de-prueba-1' });
  await pedir('config', { seccion: 'billar', valor: { bloque: 15, minimo: 15, tolerancia: 0, especiales: [],
    mesas: [{ id: 1, nombre: 'Mesa 1', precio: 20 }, { id: 2, nombre: 'Mesa 2', precio: 25 }] } });
  await pedir('config', { seccion: 'piscina', valor: { modo: 'persona', precio: 10, bloque: 60, minimo: 60, tolerancia: 0 } });
  await pedir('config', { seccion: 'paquetes', valor: [{ nombre: 'Salón + piscina', precio: 800, bloqueaPiscina: true }] });
  for (const [nombre, categoria, precio, costo, stock] of [['Gaseosa', 'Bebidas', 8, 5, 40], ['Cerveza', 'Bebidas', 15, 10, 60], ['Papas', 'Comidas', 12, 7, 25]]) {
    await pedir('productos', { nombre, categoria, precio, costo, stock, minimo: 5 });
  }
  await pedir('usuarios', { usuario: 'caja', nombre: 'Cajera de prueba', rol: 'cajero', clave: 'clave-de-prueba-2' });
  await pedir('reservas', { fecha: '2099-01-10', paquete: 'Salón + piscina', cliente: 'Cliente de prueba', telefono: '70000000', total: 800, adelanto: 300, nota: '', metodo: 'QR' });
  servidor.close();
  await new Promise(r => servidor.on('close', r));

  // Historial: tres días con cobros de valores conocidos, escritos directo en la base.
  const db = abrir(carpeta);
  const productos = Object.fromEntries(db.todos('SELECT * FROM productos').map(p => [p.nombre, p]));
  const dias = ['2026-12-01', '2026-12-02', '2026-12-03'];
  const linea = (n, c) => ({ producto: productos[n].id, nombre: n, precio: productos[n].precio, costo: productos[n].costo, cantidad: c });
  let k = 0;
  function cobro(dia, servicio, detalle, tiempo, items, metodo) {
    const prod = items.reduce((t, i) => t + i.precio * i.cantidad, 0);
    const costo = items.reduce((t, i) => t + i.costo * i.cantidad, 0);
    db.correr(`INSERT INTO cobros (cuando, dia, servicio, detalle, tiempo, productos, total, costo, metodo, usuario, items)
               VALUES (?,?,?,?,?,?,?,?,?,?,?)`, new Date(`${dia}T${String(15 + k++ % 6).padStart(2, '0')}:10`).getTime(),
    dia, servicio, detalle, tiempo, prod, tiempo + prod, costo, metodo, 'Usuario de prueba', JSON.stringify(items));
    for (const i of items) {
      db.correr('UPDATE productos SET stock = stock - ? WHERE id = ?', i.cantidad, i.producto);
      db.correr('INSERT INTO movimientos (producto_id, cantidad, motivo, usuario, cuando) VALUES (?,?,?,?,?)', i.producto, -i.cantidad, 'Venta', 'Usuario de prueba', Date.now());
    }
  }
  dias.forEach((d, n) => {
    cobro(d, 'Billar', 'Mesa 1, 75 min', 25, [linea('Gaseosa', 2)], 'Efectivo');
    cobro(d, 'Billar', 'Mesa 2, 130 min', 55, [linea('Cerveza', 3 + n)], 'QR');
    cobro(d, 'Piscina', 'Familia, 4 pers., 60 min', 40, [], 'Efectivo');
    cobro(d, 'Venta', '2 × Papas', 0, [linea('Papas', 2)], 'Efectivo');
  });
  cobro('2026-12-03', 'Eventos', 'Pago de Cliente de prueba, 2099-01-10', 500, [], 'Efectivo');
  // El adelanto se registró con la fecha de hoy; se fija a una fecha propia para que los totales no cambien con los días.
  db.correr("UPDATE cobros SET dia = '2026-12-02', cuando = ? WHERE servicio = 'Eventos' AND total = 300", new Date('2026-12-02T12:00').getTime());
  db.correr('UPDATE reservas SET pagado = total');   // el segundo cobro de Eventos (500) completa el saldo

  const agrupar = col => Object.fromEntries(db.todos(`SELECT ${col} AS k, ROUND(SUM(total), 2) AS t FROM cobros GROUP BY ${col} ORDER BY ${col}`).map(r => [r.k, r.t]));
  const esperado = {
    filas: Object.fromEntries(['usuarios', 'productos', 'movimientos', 'cobros', 'reservas', 'cuentas'].map(t => [t, db.uno(`SELECT COUNT(*) AS n FROM ${t}`).n])),
    totalCobrado: db.uno('SELECT ROUND(SUM(total), 2) AS t FROM cobros').t,
    gananciaProductos: db.uno('SELECT ROUND(SUM(productos) - SUM(costo), 2) AS t FROM cobros').t,
    porDia: agrupar('dia'), porServicio: agrupar('servicio'), porMetodo: agrupar('metodo'),
    stock: Object.fromEntries(db.todos('SELECT nombre, stock FROM productos ORDER BY nombre').map(p => [p.nombre, p.stock])),
    reservas: db.todos('SELECT fecha, cliente, total, pagado FROM reservas')
  };
  db.cerrar();
  fs.writeFileSync(path.join(carpeta, 'esperado.json'), JSON.stringify(esperado, null, 2));
  console.log(`Datos de prueba en ${carpeta}\nTotal cobrado esperado: ${esperado.totalCobrado}`);
}
main().catch(e => { console.error(e); process.exit(1); });
