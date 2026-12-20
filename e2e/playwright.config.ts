import { defineConfig } from '@playwright/test';

// Se usa el Edge que ya trae Windows, así no hay que descargar un navegador aparte.
// En otros equipos: CANAL=chrome npm test (o instalar Chromium con "npx playwright install chromium" y CANAL=chromium).
const canal = process.env.CANAL ?? 'msedge';

export default defineConfig({
  testDir: './pruebas',
  fullyParallel: false,
  workers: 1,                       // los recorridos comparten una base de datos y van en orden
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:8101', channel: canal === 'chromium' ? undefined : canal, locale: 'es-BO', timezoneId: 'America/La_Paz', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: 'node arrancar.mjs', url: 'http://127.0.0.1:8101/api/publico', timeout: 180_000, reuseExistingServer: false, stdout: 'pipe', stderr: 'pipe' },
});
