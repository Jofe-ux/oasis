import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const DJANGO = 'http://127.0.0.1:8100';

// El panel se compila dentro de backend/publico/panel y Django lo sirve en /panel.
export default defineConfig({
  base: '/panel/',
  plugins: [react()],
  build: { outDir: '../backend/publico/panel', emptyOutDir: true, sourcemap: false },
  server: {
    port: 5173,
    // En desarrollo, la API y las fotos las responde Django (puerto 8100).
    proxy: Object.fromEntries(['/api', '/fotos', '/img'].map(ruta => [ruta, {
      target: DJANGO,
      // Django comprueba el origen de las peticiones: se le hace creer que viene de él mismo.
      configure: (proxy: { on: (e: string, f: (r: { setHeader: (k: string, v: string) => void }) => void) => void }) =>
        proxy.on('proxyReq', r => r.setHeader('origin', DJANGO)),
    }])),
  },
  test: { environment: 'node', env: { TZ: 'America/La_Paz' } },
});
