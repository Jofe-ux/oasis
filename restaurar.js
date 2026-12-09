// Recupera un respaldo descargado del panel:  node restaurar.js archivo.respaldo.json
// Escribe en la carpeta de datos solo si está vacía, para no pisar información.
const fs = require('node:fs');
const path = require('node:path');

function restaurar(archivo, carpeta) {
  const copia = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  if (copia.oasis !== 1) throw new Error('Ese archivo no es un respaldo de Oasis.');
  const base = path.join(carpeta, 'oasis.db');
  if (fs.existsSync(base)) throw new Error(`Ya hay datos en ${carpeta}. Renombra esa carpeta y vuelve a intentar.`);
  fs.mkdirSync(path.join(carpeta, 'fotos'), { recursive: true });
  for (const [nombre, datos] of Object.entries(copia.fotos)) {
    fs.writeFileSync(path.join(carpeta, 'fotos', path.basename(nombre)), datos, 'base64');
  }
  fs.writeFileSync(base, copia.base, 'base64');
}

if (require.main === module) {
  try {
    if (!process.argv[2]) throw new Error('Indica el archivo de respaldo.');
    restaurar(process.argv[2], process.env.DATA_DIR || path.join(__dirname, 'datos'));
    console.log('Respaldo restaurado.');
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = restaurar;
