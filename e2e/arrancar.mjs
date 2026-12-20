// Arranca Django para las pruebas: compila el panel, crea una base de datos vacía en una carpeta
// temporal y levanta el servidor en el puerto 8101. Así las pruebas nunca tocan tus datos.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const backend = join(raiz, 'backend');
const python = join(backend, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const env = { ...process.env, DATA_DIR: mkdtempSync(join(tmpdir(), 'oasis-e2e-')), DEBUG: '1', CODIGO_INSTALACION: '' };
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const correr = (cmd, args, cwd) => {
  const r = spawnSync(cmd, args, { cwd, env, stdio: 'inherit', shell: process.platform === 'win32' && cmd === npm });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

correr(npm, ['run', 'build'], join(raiz, 'frontend'));
correr(python, ['manage.py', 'migrate', '--noinput', '-v', '0'], backend);

const servidor = spawn(python, ['manage.py', 'runserver', '127.0.0.1:8101', '--noreload'], { cwd: backend, env, stdio: 'inherit' });
const cerrar = () => { servidor.kill(); process.exit(0); };
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
servidor.on('exit', c => process.exit(c ?? 0));
