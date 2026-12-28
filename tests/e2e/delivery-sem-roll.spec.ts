// V4 (2026-12-27): a parceria com a Roll terminou. O carrossel de criadores do /delivery/ (vídeos com a caixa e o perfil
// da antiga parceira) saiu; “cinnamon roll”, o produto, continua. A chamada final segue abrindo o WhatsApp do pedido.
import { test, expect } from '@playwright/test';

test('/delivery/: sem carrossel de criadores; “Quero experimentar” abre o WhatsApp do pedido', async ({ page }) => {
  await page.goto('/delivery/');
  await expect(page.locator('#provas, [data-vitrine]')).toHaveCount(0);
  const cta = page.locator('main a[data-origem="delivery_final"]');
  await expect(cta).toHaveCount(1);
  await expect(cta).toHaveText(/Quero experimentar/);
  await expect(cta).toHaveAttribute('data-wa', 'delivery');
  await expect(cta).toHaveAttribute('target', '_blank');
  await expect(cta).toHaveAttribute('href', /^https:\/\/wa\.me\/5585958551280\?text=/);
  await expect(page.locator('#delivery-cinnamon-rolls')).toHaveCount(1);
});
