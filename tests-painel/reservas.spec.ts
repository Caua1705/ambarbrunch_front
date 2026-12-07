// Fluxo da gerente nas Reservas (demonstração): ver o dia, aprovar, abrir o detalhe, filtrar e criar.
// Desde 11/11/2026 (dono) a tela abre no Calendário mensal com hoje escolhido; o dia (lista, resumo, filtros e o "Por
// ambiente") se abre pelo "Abrir o dia" — o caminho que a gerente faz, e que cada teste percorre aqui.
import { test, expect } from '@playwright/test';
import { DEMO, entrarDemo } from './apoio';

/** Data em Fortaleza daqui a `n` dias, pulando a segunda-feira (fechado às segundas). */
function diaAberto(n: number) {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
  const d = new Date(Date.parse(`${hoje}T12:00:00Z`) + n * 86_400_000);
  if (d.getUTCDay() === 1) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

test.beforeEach(async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/reservas`);
  await expect(page.getByRole('group', { name: /^Reservas de / })).toBeVisible();
  await page.getByRole('button', { name: 'Abrir o dia' }).click();
  await expect(page.getByRole('heading', { name: /^Hoje, / })).toBeVisible();
});

test('mostra o resumo e a lista do dia (sem cartões de indicador)', async ({ page }) => {
  await expect(page.locator('.agenda-resumo')).toContainText(/\d+ reservas? · \d+ pessoas?/);
  await expect(page.locator('.indicador')).toHaveCount(0);
  await expect(page.locator('[data-linha]:visible').first()).toBeVisible();
});

test('aprova uma reserva pendente pela gaveta de pendentes', async ({ page }) => {
  await page.getByRole('button', { name: /aguardando aprovação/ }).click();
  const gaveta = page.getByRole('dialog', { name: 'Aguardando aprovação' });
  const primeiro = gaveta.getByRole('button', { name: /^Aprovar a reserva de / }).first();
  const nome = (await primeiro.getAttribute('aria-label'))!.replace('Aprovar a reserva de ', '');
  await primeiro.click();
  await expect(page.getByText(`Reserva de ${nome} aprovada.`)).toBeVisible();
});

test('abre o detalhe com contato e ações coerentes com a situação', async ({ page }) => {
  await page.locator('[data-linha]:visible').first().click();
  const g = page.getByRole('dialog');
  await expect(g.getByText('Contato')).toBeVisible();
  await expect(g.getByRole('link', { name: 'Ligar' })).toBeVisible();
  await g.getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('alterar: só contato e observações; data, horário, ambiente e pessoas só para leitura', async ({ page }) => {
  // amanhã: reservas confirmadas que ainda não começaram (só elas têm Alterar)
  await page.getByRole('button', { name: 'Próximo dia' }).click();
  await page.locator('[data-linha]:visible', { hasText: 'Confirmada' }).first().click();
  const g = page.getByRole('dialog');
  await g.getByRole('button', { name: 'Alterar' }).click();
  await expect(g.getByRole('heading', { name: 'Alterar contato e observações' })).toBeVisible();
  await expect(g.getByText('Data, horário, ambiente e pessoas não mudam pelo painel')).toBeVisible();
  for (const rotulo of ['Data', 'Pessoas', 'Ambiente']) await expect(g.getByLabel(rotulo, { exact: true })).toHaveCount(0);
  await g.getByLabel('Observações').fill('Mesa perto da janela');
  await g.getByRole('button', { name: 'Salvar contato e observações' }).click();
  // salvo: a gaveta volta ao detalhe com a observação nova (o aviso some sozinho em alguns segundos)
  await expect(g.getByRole('heading', { name: 'Alterar contato e observações' })).toHaveCount(0);
  await expect(g).toContainText('Mesa perto da janela');
});

test('filtro por situação e busca', async ({ page }) => {
  await page.getByRole('button', { name: /^Canceladas/ }).click();
  await page.getByRole('searchbox', { name: 'Buscar reserva' }).fill('zzzz-ninguem');
  await expect(page.getByText('Nenhuma reserva com esses filtros')).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await expect(page.locator('[data-linha]:visible').first()).toBeVisible();
});

test('nova reserva: valida os campos e cria com um horário disponível', async ({ page }) => {
  await page.getByRole('button', { name: 'Nova reserva' }).click();
  const g = page.getByRole('dialog', { name: 'Nova reserva' });
  await g.getByRole('button', { name: 'Criar reserva' }).click();
  await expect(g.getByText('Escolha um horário disponível.')).toBeVisible();
  await g.getByLabel('Pessoas').fill('3');
  // dois dias à frente (ou três, se cair na segunda, quando o Âmbar fecha): não depende da hora em que o teste roda
  await g.getByLabel('Data').fill(diaAberto(2));
  const livre = g.getByRole('group', { name: 'Salão', exact: true }).getByRole('radio').and(page.locator(':enabled')).first();
  await livre.waitFor();
  await livre.click();
  await g.getByLabel('Nome do cliente').fill('Cliente do Teste');
  await g.getByLabel('Telefone (WhatsApp)').fill('85999998888');
  await g.getByRole('button', { name: 'Criar reserva' }).click();
  await expect(page.getByText('Reserva de Cliente do Teste criada.')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Cliente do Teste' })).toBeVisible();
});

test('tema escuro persiste depois de recarregar', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'mesmo comportamento; coberto no desktop');
  await page.getByRole('button', { name: 'Alternar tema claro/escuro' }).click();
  const tema = await page.evaluate(() => document.documentElement.dataset.tema);
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset.tema)).toBe(tema);
});

test('Ver mês volta ao calendário; Por ambiente fica dentro do dia aberto', async ({ page }) => {
  await page.getByRole('button', { name: 'Ver mês' }).click();
  await expect(page.getByRole('button', { name: 'Próximo mês' })).toBeVisible();
  await expect(page.getByRole('group', { name: /^Reservas de / })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Ver o dia por' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Abrir o dia' }).click();
  await page.getByRole('group', { name: 'Ver o dia por' }).getByRole('button', { name: 'Por ambiente' }).click();
  await expect(page.getByRole('region', { name: /^Salão: .* neste dia$/ })).toBeVisible();
});

test('detalhe: cancelar reserva confirmada com motivo opcional', async ({ page }) => {
  await page.getByRole('button', { name: 'Próximo dia' }).click();
  await page.locator('[data-linha]:visible', { hasText: 'Confirmada' }).first().click();
  const g = page.getByRole('dialog');
  await g.getByRole('button', { name: 'Cancelar reserva' }).click();
  const d = page.getByRole('alertdialog', { name: /^Cancelar a reserva de / });
  await d.getByRole('button', { name: 'Cancelar reserva' }).click();
  await expect(page.getByText(/Reserva cancelada/).first()).toBeVisible();
});
