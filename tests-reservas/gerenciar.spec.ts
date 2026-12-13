// Autoatendimento (13/12/2026): telefone com reserva em aberto escolhe "alterar" ou "fazer outra"; a página
// /reservar/gerenciar/ abre a reserva com código + telefone, altera a MESMA reserva e cancela. API falsa (nada real).
import { test, expect, type Page } from '@playwright/test';
import { apiFalsa, relogio, PRIMEIRA_RESERVAVEL as PRIMEIRA } from './api-falsa';

const dia = (page: Page, iso: string) => page.locator(`.cal__dia[data-valor="${iso}"]`);

async function escolherPrimeiraData(page: Page) {
  await expect(page.locator('.data-campo:visible, .cal__grade:visible').first()).toBeVisible();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  const campo = page.locator('.data-campo');
  if ((await campo.isVisible()) && (await campo.getAttribute('aria-expanded')) !== 'true') await campo.click();
  for (let i = 0; i < 4 && !(await dia(page, PRIMEIRA).count()); i++) await page.getByRole('button', { name: 'Próximo mês' }).click();
  await dia(page, PRIMEIRA).click();
}

test('telefone com reserva em aberto: oferece alterar ou fazer outra (só com a escolha vai criarOutra)', async ({ page }) => {
  await relogio(page);
  const reg = await apiFalsa(page, { envio: 'existente' });
  await page.goto('/reservar/');
  await page.locator('form.ticket').scrollIntoViewIfNeeded();
  await escolherPrimeiraData(page);
  await page.getByRole('radio', { name: '09:00', exact: true }).click();
  await page.getByLabel('Nome').fill('Maria Teste');
  await page.getByLabel('WhatsApp ou telefone').fill('85987654321');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Confirmar reserva' }).click();

  await expect(page.getByRole('alert')).toContainText('Este telefone já tem uma reserva em aberto.');
  await expect(page.getByRole('link', { name: 'Alterar minha reserva' })).toHaveAttribute('href', '/reservar/gerenciar/');
  expect(reg.envios).toHaveLength(1);
  expect(reg.envios[0].corpo.criarOutra).toBeUndefined();

  await page.getByRole('button', { name: 'Fazer outra reserva' }).click();
  await page.waitForURL(/reserva-confirmada/);
  expect(reg.envios).toHaveLength(2);
  expect(reg.envios[1].corpo.criarOutra).toBe(true);
  expect(reg.envios[1].chave).toBe(reg.envios[0].chave);
});

test('gerenciar: código + telefone abrem a reserva; altera o horário da mesma reserva e cancela', async ({ page }) => {
  await relogio(page);
  const reg = await apiFalsa(page);
  await page.goto('/reservar/gerenciar/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

  await page.getByLabel('Código da reserva').fill('AMB-0000');
  await page.getByLabel('WhatsApp ou telefone').fill('85987654321');
  await page.getByRole('button', { name: 'Abrir minha reserva' }).click();
  await expect(page.getByRole('alert')).toContainText('Não encontramos uma reserva');

  await page.getByLabel('Código da reserva').fill('amb-7q2k');
  await page.getByRole('button', { name: 'Abrir minha reserva' }).click();
  await expect(page.getByText('AMB-7Q2K')).toBeVisible();

  await page.getByRole('button', { name: /Alterar data, horário/ }).click();
  await page.getByRole('radio', { name: '10:30', exact: true }).click();
  await page.getByRole('button', { name: 'Salvar alteração' }).click();
  await expect(page.getByText('Reserva alterada.')).toBeVisible();
  expect(reg.alteracoes).toEqual([{ hora: '10:30' }]);
  await expect(page.locator('.ticket__review')).toContainText('10:30');
});

test('gerenciar: cancelar pede confirmação', async ({ page }) => {
  await relogio(page);
  const reg = await apiFalsa(page);
  await page.goto('/reservar/gerenciar/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByLabel('Código da reserva').fill('AMB-7Q2K');
  await page.getByLabel('WhatsApp ou telefone').fill('(85) 98765-4321');
  await page.getByRole('button', { name: 'Abrir minha reserva' }).click();
  await page.getByRole('button', { name: 'Cancelar reserva' }).click();
  expect(reg.cancelamentos).toBe(0);
  await page.getByRole('button', { name: 'Sim, cancelar reserva' }).click();
  await expect(page.getByRole('heading', { name: 'Reserva cancelada' })).toBeVisible();
  expect(reg.cancelamentos).toBe(1);
});
