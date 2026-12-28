import { expect, test } from '@playwright/test';
import { entrarDemo } from './apoio';

test('Planejamento: previsão, o que pagar e caixa físico', async ({ page }) => {
  await entrarDemo(page, 'admin');
  await page.goto('/admin/financeiro?aba=planejamento');
  const previsao = page.getByRole('table', { name: 'Previsão de caixa' });
  await expect(previsao).toContainText('Provável');
  await expect(previsao).not.toContainText('Saldo no fim');
  await expect(page.getByRole('table', { name: 'O que pagar' })).toContainText('chave Pix de Ana');
  await page.getByLabel(/Saldo de hoje/).fill('100000');
  await expect(previsao).toContainText('Saldo no fim');
  await page.screenshot({ path: process.env.FOTO_PREVISAO || 'test-results/previsao.png', fullPage: true });
  await page.getByRole('button', { name: 'Caixa físico' }).click();
  await expect(page.getByText('Deveria haver na gaveta')).toBeVisible();
  await page.getByRole('button', { name: 'Contar o dinheiro' }).click();
  await expect(page.getByRole('dialog')).toContainText('Total contado');
  await page.screenshot({ path: process.env.FOTO_CAIXA || 'test-results/caixa.png' });
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('table', { name: 'Vendas por turno' })).toBeVisible();
  await expect(page.getByText('dia sem contagem de fechamento')).toBeVisible();
  await page.getByRole('button', { name: 'Cartões' }).click();
  await expect(page.getByRole('table', { name: 'Cobrada na máquina, sem venda' })).toContainText('10000000000004');
  await page.getByLabel('Arquivo', { exact: true }).setInputFiles({ name: 'stone.xml', mimeType: 'text/xml', buffer: Buffer.from('<Conciliation/>') });
  await page.getByRole('button', { name: 'Enviar e conferir' }).click();
  await expect(page.getByText('Arquivo conferido.')).toBeVisible();
  await page.screenshot({ path: process.env.FOTO_CARTOES || 'test-results/cartoes.png', fullPage: true });
});
