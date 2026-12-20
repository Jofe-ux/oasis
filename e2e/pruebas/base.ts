import { expect, test as base, type Page } from '@playwright/test';

// Cuentas que solo existen en la base temporal de estas pruebas.
export const DUENIO = { usuario: 'duenio', nombre: 'Dueña de prueba', clave: 'clave-e2e-duenio-1' };
export const CAJERO = { usuario: 'cajero1', nombre: 'Cajero de prueba', clave: 'clave-e2e-cajero-2' };

/** Cada prueba falla si el navegador registra un error de consola, de página o una violación de seguridad (CSP). */
export const test = base.extend<{ vigilante: void }>({
  vigilante: [async ({ page }, use) => {
    const problemas: string[] = [];
    page.on('pageerror', e => problemas.push(`error de página: ${e.message}`));
    // Un 4xx esperado (por ejemplo "fecha ya reservada") el navegador también lo anota en la consola: eso no es un fallo.
    const esperado = /Failed to load resource: the server responded with a status of 4\d\d/;
    page.on('console', m => { if (m.type() === 'error' && !esperado.test(m.text())) problemas.push(`consola: ${m.text()}`); });
    await use();
    expect(problemas, 'errores del navegador').toEqual([]);
  }, { auto: true }],
});
export { expect };

export const menu = (page: Page, nombre: string) => page.getByRole('button', { name: nombre, exact: true });

export async function entrar(page: Page, cuenta: { usuario: string; clave: string }) {
  await page.goto('/panel');
  await page.getByLabel('Usuario').fill(cuenta.usuario);
  await page.getByLabel('Contraseña').fill(cuenta.clave);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(menu(page, 'Billar')).toBeVisible();
}

export async function salir(page: Page) {
  await page.getByRole('button', { name: /^Salir/ }).click();
  await expect(page.getByRole('heading', { name: 'Ingresar al panel' })).toBeVisible();
}

export const aviso = (page: Page) => page.locator('#avisos');

/** Fecha local AAAA-MM-DD a tantos días de hoy. */
export function enDias(dias: number): { texto: string; dia: number; mes: number } {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  const dos = (n: number) => String(n).padStart(2, '0');
  return { texto: `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`, dia: d.getDate(), mes: d.getMonth() };
}

/** La fila de un producto en la tabla de inventario (la primera tabla; la segunda es el historial). */
export const filaProducto = (page: Page, nombre: RegExp) => page.getByRole('table').first().getByRole('row', { name: nombre });
