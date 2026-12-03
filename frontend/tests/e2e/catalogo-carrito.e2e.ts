import { expect, test } from '@playwright/test';

test('catálogo agrega producto al carrito y persiste tras recargar /carrito', async ({ page }) => {
  await page.goto('/catalogo');
  await expect(page.getByRole('heading', { name: 'Catálogo' })).toBeVisible();

  const addButton = page.getByRole('button', { name: /Agregar .* al carrito/i, disabled: false }).first();
  await expect(addButton).toBeVisible();

  const ariaLabel = (await addButton.getAttribute('aria-label')) ?? '';
  const match = ariaLabel.match(/^Agregar (.+) al carrito$/);
  const productName = match ? match[1] : '';
  expect(productName.length).toBeGreaterThan(0);

  await addButton.click();

  await expect(page.getByRole('status').filter({ hasText: 'Producto agregado al carrito.' })).toBeVisible();
  const cartLink = page.getByRole('link', { name: 'Carrito: 1' });
  await expect(cartLink).toBeVisible();

  await cartLink.click();
  await expect(page).toHaveURL(/\/carrito$/);
  await expect(page.getByRole('heading', { name: 'Carrito' })).toBeVisible();

  await page.reload();

  await expect(page.getByRole('heading', { name: 'Carrito' })).toBeVisible();
  await expect(page.getByRole('link', { name: productName })).toBeVisible();
  await expect(page.getByText(/Subtotal:\s*[1-9]\d*\.\d{2}\s*PEN|Subtotal:\s*0\.[1-9]\d\s*PEN|Subtotal:\s*0\.0[1-9]\s*PEN/).first()).toBeVisible();
});
