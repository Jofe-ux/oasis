import { aviso, CAJERO, DUENIO, entrar, expect, filaProducto, menu, salir, test } from './base';

test.describe.configure({ mode: 'serial' });

test('el dueño crea un cajero, que vende y ve la caja sin costos ni ajustes', async ({ page }) => {
  await entrar(page, DUENIO);
  await menu(page, 'Usuarios').click();
  await page.getByLabel('Nombre', { exact: true }).fill(CAJERO.nombre);
  await page.getByLabel('Usuario').fill(CAJERO.usuario);
  await page.getByLabel('Contraseña (mínimo 8)').fill(CAJERO.clave);
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  await expect(aviso(page)).toHaveText('Usuario creado');
  await expect(page.getByRole('row', { name: new RegExp(CAJERO.usuario) })).toContainText('Cajero');
  await salir(page);

  // El cajero no ve las pantallas del administrador...
  await entrar(page, CAJERO);
  for (const oculto of ['Configuración', 'Página web', 'Usuarios']) await expect(menu(page, oculto)).toHaveCount(0);

  // ...ni el servidor se las da aunque pida la ruta a mano.
  for (const ruta of ['/api/usuarios', '/api/respaldo', '/api/movimientos']) {
    const r = await page.request.get(ruta);
    expect(r.status(), ruta).toBe(403);
  }
  const reporte = await page.request.get('/api/reporte?desde=2000-01-01&hasta=2099-12-31');
  for (const cobro of (await reporte.json()) as Record<string, unknown>[]) expect(cobro).not.toHaveProperty('costo');

  // Venta de mostrador: dos gaseosas a Bs 8.
  await menu(page, 'Ventas').click();
  const gaseosa = page.locator('button.producto', { hasText: 'Gaseosa' });
  await gaseosa.click();
  await gaseosa.click();
  await expect(page.getByText('Total Bs 16')).toBeVisible();
  await page.getByLabel('Forma de pago').selectOption('Efectivo');
  await page.getByRole('button', { name: 'Cobrar venta' }).click();
  await expect(aviso(page)).toHaveText('Venta registrada');
  await expect(page.getByText('Quedan 6')).toBeVisible();

  // Inventario sin costos; caja solo de hoy y sin ganancia.
  await menu(page, 'Inventario').click();
  await expect(filaProducto(page, /Gaseosa/)).toContainText('—');
  await expect(page.getByRole('button', { name: 'Nuevo producto' })).toHaveCount(0);
  await menu(page, 'Caja').click();
  await expect(page.getByText('Cobros de hoy.')).toBeVisible();
  await expect(page.locator('.totales div', { hasText: 'Total cobrado' })).toContainText('Bs 37');   // 21 de la mesa + 16 de la venta
  await expect(page.getByText('Ganancia en productos')).toHaveCount(0);
});

test('no se puede vender más de lo que hay y el aviso es claro', async ({ page }) => {
  await entrar(page, CAJERO);
  await menu(page, 'Ventas').click();
  const gaseosa = page.locator('button.producto', { hasText: 'Gaseosa' });
  for (let i = 0; i < 6; i++) await gaseosa.click();
  await expect(gaseosa).toBeDisabled();                       // ya no quedan: el botón se apaga
  await expect(page.getByText('Total Bs 48')).toBeVisible();
});
