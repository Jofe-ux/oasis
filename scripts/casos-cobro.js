// Genera backend/oasis/tests/casos_cobro.json: resultados de public/calculo.js (versión en Node)
// para cientos de casos. La versión en Python debe dar lo mismo.   node scripts/casos-cobro.js
process.env.TZ = 'America/La_Paz';
const fs = require('node:fs');
const path = require('node:path');
const { minutosCobrados, importeTiempo, precioVigente } = require('../public/calculo');

// Generador con semilla: el archivo sale igual cada vez.
let semilla = 20261208;
const azar = () => { semilla |= 0; semilla = semilla + 0x6D2B79F5 | 0; let t = Math.imul(semilla ^ semilla >>> 15, 1 | semilla); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const uno = lista => lista[Math.floor(azar() * lista.length)];
const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));

const tiempos = [];
for (let i = 0; i < 600; i++) {
  const ms = uno([0, 1, 999, 60000, 60001, entre(0, 6 * 3600e3), entre(0, 90 * 60e3), entre(0, 3 * 3600e3)]);
  const regla = { bloque: uno([1, 5, 10, 15, 30, 60]), minimo: uno([0, 0, 15, 30, 60]), tolerancia: uno([0, 0, 0, 5, 10]) };
  const precio = uno([0, 10, 12.5, 20, 25, 33.33, 7.77, 0.03, 15, 18.5]);
  const multiplicador = uno([1, 1, 1, 2, 3, 8]);
  tiempos.push({ ms, regla, precio, multiplicador, minutos: minutosCobrados(ms, regla), importe: importeTiempo(ms, precio, regla, multiplicador) });
}

const dosd = n => String(n).padStart(2, '0');
const tarifas = [];
for (let i = 0; i < 400; i++) {
  const especiales = Array.from({ length: entre(0, 3) }, () => ({
    dias: [...new Set(Array.from({ length: entre(1, 4) }, () => entre(0, 6)))],
    desde: `${dosd(entre(0, 23))}:${uno(['00', '30', '59'])}`, hasta: `${dosd(entre(0, 23))}:${uno(['00', '30', '59'])}`, precio: uno([15, 22, 30, 35.5])
  }));
  const dia = entre(7, 20), hora = entre(0, 23), minuto = uno([0, 29, 30, 59]);
  const local = `2026-12-${dosd(dia)}T${dosd(hora)}:${dosd(minuto)}:00`;
  tarifas.push({ base: 20, especiales, momento: `${local}-04:00`, precio: precioVigente(20, especiales, new Date(local)) });
}

fs.writeFileSync(path.join(__dirname, '..', 'backend', 'oasis', 'tests', 'casos_cobro.json'), JSON.stringify({ tiempos, tarifas }, null, 1));
console.log(`${tiempos.length} casos de tiempo y ${tarifas.length} de tarifas`);
