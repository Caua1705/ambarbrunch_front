// Autoatendimento (13/12/2026; só pelo link desde 14/12/2026): telefone com reserva em aberto escolhe "alterar" ou "fazer
// outra"; a página /reservar/gerenciar/ abre a reserva SÓ pelo link privado do WhatsApp (?token=…), altera a MESMA reserva
// e cancela. Sem telefone, sem código. API falsa (nada real).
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

test('gerenciar pelo link: altera o horário da mesma reserva', async ({ page }) => {
  await relogio(page);
  const reg = await apiFalsa(page);
  await page.goto('/reservar/gerenciar/?token=link-ok');
  await expect(page.getByText('AMB-7Q2K')).toBeVisible();
  await page.getByRole('button', { name: /Alterar data, horário/ }).click();
  await page.getByRole('radio', { name: '10:30', exact: true }).click();
  await page.getByRole('button', { name: 'Salvar alteração' }).click();
  await expect(page.getByText('Reserva alterada.')).toBeVisible();
  expect(reg.alteracoes).toEqual([{ hora: '10:30' }]);
  await expect(page.locator('.ticket__review')).toContainText('10:30');
});

test('gerenciar pelo link: cancelar pede confirmação', async ({ page }) => {
  await relogio(page);
  const reg = await apiFalsa(page);
  await page.goto('/reservar/gerenciar/?token=link-ok');
  await page.getByRole('button', { name: 'Cancelar reserva' }).click();
  expect(reg.cancelamentos).toBe(0);
  await page.getByRole('button', { name: 'Sim, cancelar reserva' }).click();
  await expect(page.getByRole('heading', { name: 'Reserva cancelada' })).toBeVisible();
  expect(reg.cancelamentos).toBe(1);
});

// ---- 14/12/2026: só o link privado do WhatsApp — sem atalho público, sem telefone, sem código -----------------------

test('/reservar/: sem atalho público “Gerenciar minha reserva”', async ({ page }) => {
  await relogio(page);
  await apiFalsa(page);
  await page.goto('/reservar/');
  await expect(page.getByRole('link', { name: 'Gerenciar minha reserva' })).toHaveCount(0);
  await expect(page.locator('#reservar')).not.toContainText('Já tem uma reserva?');
});

test('sem o link: nenhum campo de telefone ou código; orienta pelo botão do WhatsApp e pela equipe', async ({ page }) => {
  await relogio(page);
  const reg = await apiFalsa(page, { gerenciarPorTelefone: true });
  await page.goto('/reservar/gerenciar/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(page.getByText('Gerenciar minha reserva', { exact: false })).toBeVisible();
  await expect(page.locator('input')).toHaveCount(0);
  const equipe = page.getByRole('link', { name: 'Falar com a equipe' });
  await expect(equipe).toHaveAttribute('href', 'https://wa.me/5585958551280?text=Ol%C3%A1!%20Preciso%20de%20ajuda%20com%20uma%20reserva%20existente.');
  await expect(equipe).toHaveAttribute('data-wa', 'gerenciar');
  expect(reg.codigosPedidos).toEqual([]);
  expect(reg.links).toEqual([]);
});

test('link do WhatsApp: o token sai da barra de endereço na hora, vira sessão e nada muda sem clique', async ({ page }) => {
  await relogio(page);
  const reg = await apiFalsa(page);
  await page.goto('/reservar/gerenciar/?token=link-ok&utm_source=whatsapp');
  // já no primeiro script da página (antes de qualquer ferramenta de medição): sem token no endereço
  expect(page.url()).not.toContain('link-ok');
  expect(page.url()).not.toContain('token=');
  await expect(page.getByText('AMB-7Q2K')).toBeVisible();
  expect(reg.links).toEqual(['link-ok']);
  expect(await page.evaluate(() => (window as unknown as { __ambarLinkReserva?: string }).__ambarLinkReserva)).toBeUndefined();
  expect(page.url()).not.toContain('link-ok');
  // abrir o link não altera, não cancela e não confirma nada
  expect(reg.alteracoes).toEqual([]);
  expect(reg.cancelamentos).toBe(0);
  expect(reg.presencas).toBe(0);
  // a confirmação de presença só com o clique
  await page.getByRole('button', { name: 'Confirmar presença' }).click();
  await expect(page.getByText('Presença confirmada. Até breve!')).toBeVisible();
  expect(reg.presencas).toBe(1);
});

test('link do WhatsApp vencido: mensagem clara e a ajuda da equipe (sem campos de acesso)', async ({ page }) => {
  await relogio(page);
  const reg = await apiFalsa(page);
  await page.goto('/reservar/gerenciar/?token=vencido');
  expect(page.url()).not.toContain('vencido');
  await expect(page.getByRole('alert')).toContainText('Este link não vale mais');
  await expect(page.locator('input')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Falar com a equipe' })).toBeVisible();
  expect(reg.links).toEqual(['vencido']);
});

test('ajuda humana com a reserva aberta: WhatsApp comercial único com a mensagem de reserva existente', async ({ page }) => {
  await relogio(page);
  await apiFalsa(page);
  await page.goto('/reservar/gerenciar/?token=link-ok');
  await expect(page.getByText('AMB-7Q2K')).toBeVisible();
  const ajuda = page.getByRole('link', { name: 'Fale com a equipe no WhatsApp' });
  await expect(ajuda).toHaveAttribute('href', 'https://wa.me/5585958551280?text=Ol%C3%A1!%20Preciso%20de%20ajuda%20com%20uma%20reserva%20existente.');
  await expect(ajuda).toHaveAttribute('data-wa', 'gerenciar');
});
