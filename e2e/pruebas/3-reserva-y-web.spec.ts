import { aviso, DUENIO, enDias, entrar, expect, menu, test } from './base';

test.describe.configure({ mode: 'serial' });

test('una reserva con adelanto se cobra y la fecha aparece ocupada en la web pública', async ({ page }) => {
  const fecha = enDias(5);
  await entrar(page, DUENIO);
  await menu(page, 'Reservas').click();
  await page.getByLabel('Fecha').fill(fecha.texto);
  await page.getByLabel('Cliente').fill('Familia Prueba');
  await page.getByLabel('Precio total (Bs)').fill('500');
  await page.getByLabel('Adelanto (Bs)').fill('100');
  await page.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(aviso(page)).toHaveText('Reserva guardada');
  const fila = page.getByRole('row', { name: /Familia Prueba/ });
  await expect(fila).toContainText('Bs 400');

  // Una segunda reserva el mismo día se rechaza.
  await page.getByLabel('Fecha').fill(fecha.texto);
  await page.getByLabel('Cliente').fill('Otra familia');
  await page.getByRole('button', { name: 'Guardar reserva' }).click();
  await expect(aviso(page)).toHaveText('Esa fecha ya está reservada.');

  // Cobra el saldo.
  await fila.getByRole('button', { name: 'Cobrar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar cobro' }).click();
  await expect(aviso(page)).toHaveText('Pago registrado');
  await expect(page.getByRole('row', { name: /Familia Prueba/ })).toContainText('Pagado');

  // La web pública muestra el día como reservado, sin revelar quién reservó.
  const web = await page.context().newPage();
  await web.goto('/');
  if (new Date().getMonth() !== fecha.mes) await web.getByRole('button', { name: 'Mes siguiente' }).click();
  await expect(web.locator('.calendario .ocupado', { hasText: new RegExp(`^${fecha.dia}$`) })).toHaveAttribute('title', 'Reservado');
  await expect(web.locator('body')).not.toContainText('Familia Prueba');
});

test('lo que el dueño cambia en "Página web" se ve en la web pública', async ({ page }) => {
  await entrar(page, DUENIO);
  await menu(page, 'Página web').click();
  await page.getByLabel('Título principal').fill('Diversión para toda la familia');
  await page.getByLabel('Teléfono').fill('72812705');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(aviso(page)).toHaveText('Cambios guardados');

  // Una pregunta frecuente nueva aparece como sección en la web.
  await page.getByRole('tab', { name: 'Preguntas' }).click();
  await page.getByRole('button', { name: '+ Agregar pregunta' }).click();
  await page.getByLabel('Pregunta').last().fill('¿Hay parqueo?');
  await page.getByLabel('Respuesta').last().fill('Sí, frente al local.');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(aviso(page)).toHaveText('Cambios guardados');

  const web = await page.context().newPage();
  await web.goto('/');
  await expect(web.getByRole('heading', { level: 1 })).toHaveText('Diversión para toda la familia');
  await expect(web.locator('#visitanos').getByRole('link', { name: '72812705' })).toHaveAttribute('href', 'tel:72812705');
  await web.getByText('¿Hay parqueo?').click();
  await expect(web.getByText('Sí, frente al local.')).toBeVisible();
  await expect(web.locator('.barra nav').getByRole('link', { name: 'Preguntas' })).toBeVisible();
});

test('cerrar sesión impide seguir usando el panel', async ({ page }) => {
  await entrar(page, DUENIO);
  await page.getByRole('button', { name: /^Salir/ }).click();
  await expect(page.getByRole('heading', { name: 'Ingresar al panel' })).toBeVisible();
  expect((await page.request.get('/api/estado')).status()).toBe(401);
});
