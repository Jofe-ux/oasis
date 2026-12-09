const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const CONFIG_INICIAL = require('./config-inicial');

function abrir(carpeta) {
  fs.mkdirSync(path.join(carpeta, 'fotos'), { recursive: true });
  const db = new DatabaseSync(path.join(carpeta, 'oasis.db'));
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS config (id INTEGER PRIMARY KEY CHECK (id = 1), datos TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY, usuario TEXT NOT NULL UNIQUE COLLATE NOCASE, nombre TEXT NOT NULL,
      rol TEXT NOT NULL CHECK (rol IN ('admin','cajero')), clave TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sesiones (
      token TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, vence INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS productos (
      id INTEGER PRIMARY KEY, nombre TEXT NOT NULL, categoria TEXT NOT NULL, precio REAL NOT NULL, costo REAL NOT NULL,
      stock INTEGER NOT NULL DEFAULT 0, minimo INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS movimientos (
      id INTEGER PRIMARY KEY, producto_id INTEGER NOT NULL REFERENCES productos(id), cantidad INTEGER NOT NULL,
      motivo TEXT NOT NULL, usuario TEXT NOT NULL, cuando INTEGER NOT NULL);
    -- Una cuenta es una mesa de billar o un ingreso a la piscina que sigue abierto.
    CREATE TABLE IF NOT EXISTS cuentas (
      id INTEGER PRIMARY KEY, tipo TEXT NOT NULL CHECK (tipo IN ('billar','piscina')), mesa INTEGER UNIQUE,
      nombre TEXT NOT NULL, personas INTEGER NOT NULL DEFAULT 1, precio REAL NOT NULL, multiplicador INTEGER NOT NULL DEFAULT 1,
      regla TEXT NOT NULL, inicio INTEGER NOT NULL, desde INTEGER, acumulado INTEGER NOT NULL DEFAULT 0,
      consumos TEXT NOT NULL DEFAULT '[]');
    CREATE TABLE IF NOT EXISTS cobros (
      id INTEGER PRIMARY KEY, cuando INTEGER NOT NULL, dia TEXT NOT NULL, servicio TEXT NOT NULL, detalle TEXT NOT NULL,
      tiempo REAL NOT NULL DEFAULT 0, productos REAL NOT NULL DEFAULT 0, total REAL NOT NULL,
      costo REAL NOT NULL DEFAULT 0, metodo TEXT NOT NULL, usuario TEXT NOT NULL, items TEXT NOT NULL DEFAULT '[]');
    CREATE TABLE IF NOT EXISTS reservas (
      id INTEGER PRIMARY KEY, fecha TEXT NOT NULL, paquete TEXT NOT NULL, bloquea_piscina INTEGER NOT NULL,
      cliente TEXT NOT NULL, telefono TEXT NOT NULL, total REAL NOT NULL, pagado REAL NOT NULL DEFAULT 0, nota TEXT NOT NULL DEFAULT '');
  `);
  db.prepare('INSERT OR IGNORE INTO config (id, datos) VALUES (1, ?)').run(JSON.stringify(CONFIG_INICIAL));

  const uno = (sql, ...p) => db.prepare(sql).get(...p);
  const todos = (sql, ...p) => db.prepare(sql).all(...p);
  const correr = (sql, ...p) => db.prepare(sql).run(...p);
  function transaccion(fn) {
    db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); db.exec('COMMIT'); return r; }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  const config = () => ({ ...CONFIG_INICIAL, ...JSON.parse(uno('SELECT datos FROM config WHERE id = 1').datos) });
  const guardarConfig = c => correr('UPDATE config SET datos = ? WHERE id = 1', JSON.stringify(c));

  function copiar(destino) {
    correr('VACUUM INTO ?', destino);
    const c = new DatabaseSync(destino);
    c.exec('DELETE FROM sesiones; VACUUM;');
    c.close();
  }

  return { uno, todos, correr, transaccion, config, guardarConfig, copiar, cerrar: () => db.close() };
}

module.exports = abrir;
