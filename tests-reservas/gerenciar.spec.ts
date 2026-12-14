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

// ---- 13/12/2026: link privado do WhatsApp, verificação pelo telefone, confirmar presença, ajuda humana ----------------

test('/reservar/: “Já tem uma reserva? Gerenciar minha reserva” à vista, antes do formulário', async ({ page }) => {
  await relogio(page);
  await apiFalsa(page);
  await page.goto('/reservar/');
  const link = page.getByRole('link', { name: 'Gerenciar minha reserva' });
  await expect(link).toHaveAttribute('href', '/reservar/gerenciar/');
  await expect(page.locator('#reservar')).toContainText('Já tem uma reserva?');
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

test('link do WhatsApp vencido: mensagem clara e o caminho pelo código da reserva', async ({ page }) => {
  await relogio(page);
  const reg = await apiFalsa(page);
  await page.goto('/reservar/gerenciar/?token=vencido');
  expect(page.url()).not.toContain('vencido');
  await expect(page.getByRole('alert')).toContainText('Este link não vale mais');
  await expect(page.getByLabel('Código da reserva')).toBeVisible();
  expect(reg.links).toEqual(['vencido']);
});

test('pelo telefone: código no WhatsApp (resposta genérica), código errado, escolher entre duas reservas', async ({ page }) => {
  await relogio(page);
  const reg = await apiFalsa(page, { gerenciarPorTelefone: true, reservasDoTelefone: 2 });
  await page.goto('/reservar/gerenciar/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(page.getByLabel('Código da reserva')).toHaveCount(0);
  await page.getByLabel('WhatsApp ou telefone').fill('85987654321');
  await page.getByRole('button', { name: 'Receber código no WhatsApp' }).click();
  await expect(page.getByText('Se houver reserva em aberto para esse número, enviaremos um código pelo WhatsApp.')).toBeVisible();
  expect(reg.codigosPedidos).toEqual(['85987654321']);
  await page.getByLabel('Código recebido').fill('000000');
  await page.getByRole('button', { name: 'Abrir minha reserva' }).click();
  await expect(page.getByRole('alert')).toContainText('Código incorreto ou vencido');
  await page.getByLabel('Código recebido').fill('123456');
  await page.getByRole('button', { name: 'Abrir minha reserva' }).click();
  await expect(page.getByText('Este telefone tem 2 reservas em aberto.')).toBeVisible();
  await page.getByRole('button', { name: /Jardim externo/ }).click();
  await expect(page.getByText('AMB-7Q2K')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar presença' })).toBeVisible();
});

test('pelo telefone sem reserva: a mesma resposta genérica e, no código certo, “não encontramos”', async ({ page }) => {
  await relogio(page);
  await apiFalsa(page, { gerenciarPorTelefone: true });
  await page.goto('/reservar/gerenciar/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByLabel('WhatsApp ou telefone').fill('85911112222');
  await page.getByRole('button', { name: 'Receber código no WhatsApp' }).click();
  await expect(page.getByText('Se houver reserva em aberto para esse número, enviaremos um código pelo WhatsApp.')).toBeVisible();
  await page.getByLabel('Código recebido').fill('123456');
  await page.getByRole('button', { name: 'Abrir minha reserva' }).click();
  await expect(page.getByText('Não encontramos reserva em aberto para este telefone.')).toBeVisible();
});

test('verificação pelo WhatsApp ainda não ligada (503): volta ao código da reserva + telefone', async ({ page }) => {
  await relogio(page);
  await apiFalsa(page, { gerenciarPorTelefone: true, verificacao: 'indisponivel' });
  await page.goto('/reservar/gerenciar/');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByLabel('WhatsApp ou telefone').fill('85987654321');
  await page.getByRole('button', { name: 'Receber código no WhatsApp' }).click();
  await expect(page.getByRole('alert')).toContainText('não está disponível agora');
  await page.getByLabel('Código da reserva').fill('AMB-7Q2K');
  await page.getByRole('button', { name: 'Abrir minha reserva' }).click();
  await expect(page.getByText('AMB-7Q2K')).toBeVisible();
});

test('ajuda humana: WhatsApp comercial único com a mensagem de reserva existente', async ({ page }) => {
  await relogio(page);
  await apiFalsa(page);
  await page.goto('/reservar/gerenciar/');
  const ajuda = page.getByRole('link', { name: 'Fale com a equipe no WhatsApp' });
  await expect(ajuda).toHaveAttribute('href', 'https://wa.me/5585958551280?text=Ol%C3%A1!%20Preciso%20de%20ajuda%20com%20uma%20reserva%20existente.');
  await expect(ajuda).toHaveAttribute('data-wa', 'gerenciar');
});
