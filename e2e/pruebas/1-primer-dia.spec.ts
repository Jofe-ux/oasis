import { aviso, DUENIO, entrar, expect, filaProducto, menu, test } from './base';

test.describe.configure({ mode: 'serial' });

test('el dueño crea su cuenta, configura una mesa y un producto, cobra y ve la caja', async ({ page }) => {
  // 1. Primera cuenta: con la base vacía el panel pide crear al dueño.
  await page.goto('/panel');
  await expect(page.getByRole('heading', { name: 'Crea la cuenta del dueño' })).toBeVisible();
  await page.getByLabel('Tu nombre').fill(DUENIO.nombre);
  await page.getByLabel('Usuario').fill(DUENIO.usuario);
  await page.getByLabel('Contraseña (mínimo 8)').fill(DUENIO.clave);
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(menu(page, 'Configuración')).toBeVisible();

  // 2. Sin mesas todavía: lo lleva a configurarlas.
  await expect(page.getByText('Todavía no hay mesas registradas.')).toBeVisible();
  await page.getByRole('button', { name: 'Agregar mesas' }).click();
  await page.getByRole('button', { name: '+ Agregar mesa' }).click();
  await page.getByLabel('Precio por hora (Bs)').fill('20');
  await page.getByLabel('Cobrar cada (minutos)').fill('15');
  await page.getByLabel('Mínimo a cobrar (minutos)').fill('15');
  await page.getByLabel('Tolerancia (minutos)').fill('0');
  await expect(page.getByText('Ejemplo con la primera mesa: 20 min = Bs 10')).toBeVisible();   // 20 min se cobran como 30
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(aviso(page)).toHaveText('Cambios guardados');

  // 3. Un producto con stock.
  await menu(page, 'Inventario').click();
  await page.getByRole('button', { name: 'Nuevo producto' }).click();
  const nuevo = page.getByRole('dialog');
  await nuevo.getByLabel('Nombre').fill('Gaseosa');
  await nuevo.getByLabel('Precio de venta (Bs)').fill('8');
  await nuevo.getByLabel('Costo de compra (Bs)').fill('5');
  await nuevo.getByLabel('Stock inicial').fill('10');
  await nuevo.getByRole('button', { name: 'Guardar' }).click();
  await expect(aviso(page)).toHaveText('Producto guardado');
  await expect(filaProducto(page, /Gaseosa/)).toContainText('10');

  // 4. Una partida con dos gaseosas.
  await menu(page, 'Billar').click();
  await expect(page.getByText('0 de 1 mesas ocupadas')).toBeVisible();
  await page.getByRole('button', { name: 'Iniciar' }).click();
  await expect(page.getByText('1 de 1 mesas ocupadas')).toBeVisible();
  await page.getByRole('button', { name: '+ Producto' }).click();
  await page.getByRole('dialog').getByLabel('Cantidad').fill('2');
  await page.getByRole('dialog').getByRole('button', { name: 'Agregar' }).click();
  await expect(page.getByText('2 × Gaseosa')).toBeVisible();

  // 5. Cobro: el mínimo son 15 minutos a Bs 20 la hora (Bs 5) más Bs 16 de gaseosas.
  await page.getByRole('button', { name: 'Cobrar', exact: true }).click();
  const cobro = page.getByRole('dialog');
  await expect(cobro).toContainText('Bs 21');
  await cobro.getByLabel('Forma de pago').selectOption('QR');
  await cobro.getByRole('button', { name: 'Confirmar cobro' }).click();
  await expect(aviso(page)).toHaveText('Cobro registrado');
  await expect(page.getByText('0 de 1 mesas ocupadas')).toBeVisible();

  // 6. El stock bajó y la caja lo refleja.
  await menu(page, 'Inventario').click();
  await expect(filaProducto(page, /Gaseosa/)).toContainText('8');
  await menu(page, 'Caja').click();
  await expect(page.locator('.totales div', { hasText: 'Total cobrado' })).toContainText('Bs 21');
  await expect(page.locator('.totales div', { hasText: 'Ganancia en productos' })).toContainText('Bs 6');
  await expect(page.getByRole('row', { name: /Billar/ })).toContainText('QR');
});

test('la sesión se recuerda al recargar y las contraseñas incorrectas se rechazan', async ({ page }) => {
  await page.goto('/panel');
  await page.getByLabel('Usuario').fill(DUENIO.usuario);
  await page.getByLabel('Contraseña').fill('clave-equivocada');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Usuario o contraseña incorrectos.');
  await entrar(page, DUENIO);
  await page.reload();
  await expect(menu(page, 'Billar')).toBeVisible();
});
