// Reservas: navegação da tela como o dono a definiu em 11/11/2026 (83fe0d2) — abre no Calendário mensal, cabeçalho compacto
// (‹ Hoje ›, Calendário | Lista, Buscar, Nova reserva), sem seletor Dia/Semana/Mês nem botão Atualizar. "Abrir o dia" leva ao
// dia, e é lá que fica o "Por ambiente" (com a capacidade vinda do backend e os estados vazio e de erro). A Semana saiu: links
// antigos com ?vista=semana caem no mês.
import { test, expect, type Page } from '@playwright/test';
import { DEMO, entrarDemo, semRolagemHorizontal } from './apoio';

const visualizacao = (page: Page) => page.getByRole('group', { name: 'Visualização' });
const verDiaPor = (page: Page) => page.getByRole('group', { name: 'Ver o dia por' });
const calendario = (page: Page) => page.getByRole('group', { name: /^Reservas de / });
const secoes = (page: Page) => page.getByRole('region', { name: 'Reservas por ambiente' });
const DIA_POR_AMBIENTE = '/admin/reservas?vista=dia&apresentacao=ambiente';

function somarDia(d: string, n: number) {
  return new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/** Espera o pedido da lista de reservas e devolve o intervalo. */
const pedidoDaLista = (page: Page) =>
  page.waitForRequest((r) => /\/admin\/api\/reservas\?/.test(r.url()) && r.url().includes('data_ate=')).then((r) => {
    const q = new URL(r.url()).searchParams;
    return { de: q.get('data_de')!, ate: q.get('data_ate')! };
  });

test.beforeEach(async ({ page }) => {
  await entrarDemo(page, 'gerente');
});

test('abre no Calendário mensal com hoje escolhido; cabeçalho compacto, sem Período, Semana nem Atualizar', async ({ page }) => {
  await page.goto(`${DEMO}/admin/reservas`);
  await expect(calendario(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Próximo mês' })).toBeVisible();
  await expect(page.locator('.cal-mes__dia[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator('.cal-mes__dia--hoje')).toHaveAttribute('aria-pressed', 'true');
  await expect(visualizacao(page).getByRole('button', { name: 'Calendário' })).toHaveAttribute('aria-pressed', 'true');
  await expect(visualizacao(page).getByRole('button', { name: 'Lista' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Buscar', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nova reserva' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Período' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Atualizar agora' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Próxima semana' })).toHaveCount(0);
  // "Por ambiente" não é filtro da tela principal: só aparece no dia aberto.
  await expect(verDiaPor(page)).toHaveCount(0);
});

test('links antigos continuam abrindo: ?vista=semana e ?vista=lista caem no mês; ?vista=ambientes abre o dia por ambiente', async ({ page }) => {
  await page.goto(`${DEMO}/admin/reservas?vista=semana`);
  await expect(calendario(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Próxima semana' })).toHaveCount(0);

  await page.goto(`${DEMO}/admin/reservas?vista=lista&periodo=semana`);
  await expect(calendario(page)).toBeVisible();
  await expect(page).not.toHaveURL(/periodo=/);

  await page.goto(`${DEMO}/admin/reservas?vista=ambientes`);
  await expect(verDiaPor(page).getByRole('button', { name: 'Por ambiente' })).toHaveAttribute('aria-pressed', 'true');
  await expect(secoes(page)).toBeVisible();
  await expect(page.getByRole('region', { name: /^Salão: .* neste dia$/ })).toBeVisible();
});

test('escolher um dia no mês, abrir o dia e voltar com "Ver mês" para o mesmo dia', async ({ page }) => {
  await page.goto(`${DEMO}/admin/reservas`);
  const outro = page.locator('.cal-mes__dia[aria-pressed="false"]').first();
  const rotulo = (await outro.getAttribute('aria-label'))!;
  await outro.click();
  const escolhido = page.getByRole('button', { name: rotulo, exact: true });
  await expect(escolhido).toHaveAttribute('aria-pressed', 'true');
  const dataLonga = rotulo.split(',').slice(0, 2).join(',');

  await page.getByRole('button', { name: 'Abrir o dia' }).click();
  const titulo = page.locator('.agenda-barra__titulo');
  await expect(titulo).toHaveText(dataLonga);
  await expect(verDiaPor(page).getByRole('button', { name: 'Horários' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/vista=dia/);

  await page.getByRole('button', { name: 'Ver mês' }).click();
  await expect(calendario(page)).toBeVisible();
  await expect(escolhido).toHaveAttribute('aria-pressed', 'true');
  await expect(page).not.toHaveURL(/vista=/);
});

test('link com data e reserva ("Abrir no painel" do Modo Operação) abre o mês da reserva com o dia dela e o detalhe', async ({ page }) => {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
  const lista = await (await page.request.get(`${DEMO}/admin/api/reservas?limite=200`)).json();
  const alvo = lista.itens.find((r: { data: string }) => r.data !== hoje);
  await page.goto(`${DEMO}/admin/reservas?data=${alvo.data}&reserva=${alvo.id}`);
  await expect(page.getByRole('dialog', { name: alvo.contato_nome })).toBeVisible();
  const escolhido = page.locator('.cal-mes__dia[aria-pressed="true"]');
  await expect(escolhido).toHaveCount(1);
  await expect(escolhido.locator('.cal-mes__num')).toHaveText(String(Number(alvo.data.slice(8, 10))));
  if (alvo.data.slice(0, 7) !== hoje.slice(0, 7)) await expect(page.locator('.cal-mes__dia--hoje')).toHaveCount(0);
});

test('Lista: períodos próprios, na URL, e Calendário volta ao mês', async ({ page }) => {
  await page.goto(`${DEMO}/admin/reservas`);
  await visualizacao(page).getByRole('button', { name: 'Lista' }).click();
  await expect(page.getByRole('heading', { name: 'Lista de reservas' })).toBeVisible();
  const periodos = page.getByRole('group', { name: 'Período' });
  for (const nome of ['Hoje', 'Amanhã', 'Próximos 7 dias', 'Todas']) await expect(periodos.getByRole('button', { name: nome })).toBeVisible();
  await expect(page).toHaveURL(/modo=lista/);
  await periodos.getByRole('button', { name: 'Próximos 7 dias' }).click();
  await expect(page).toHaveURL(/lista=semana/);
  await expect(page.getByRole('table', { name: 'Lista de reservas' }).getByRole('row').nth(1)).toBeVisible();

  await page.reload();
  await expect(page.getByRole('group', { name: 'Período' }).getByRole('button', { name: 'Próximos 7 dias' })).toHaveAttribute('aria-pressed', 'true');
  await visualizacao(page).getByRole('button', { name: 'Calendário' }).click();
  await expect(calendario(page)).toBeVisible();
  await expect(page).not.toHaveURL(/modo=lista/);
});

test('Por ambiente: o dia aberto consulta só aquele dia, segue a navegação e fica na URL', async ({ page }) => {
  await page.goto(`${DEMO}/admin/reservas?vista=dia`);
  let pedido = pedidoDaLista(page);
  await verDiaPor(page).getByRole('button', { name: 'Por ambiente' }).click();
  const dia = await pedido;
  expect(dia.de).toBe(dia.ate);
  await expect(page.getByRole('region', { name: /^Salão: .* neste dia$/ })).toBeVisible();
  await expect(page).toHaveURL(/apresentacao=ambiente/);

  pedido = pedidoDaLista(page);
  await page.getByRole('button', { name: 'Próximo dia' }).click();
  const seguinte = await pedido;
  expect(seguinte.de).toBe(somarDia(dia.de, 1));
  expect(seguinte.ate).toBe(seguinte.de);
  await expect(verDiaPor(page).getByRole('button', { name: 'Por ambiente' })).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await expect(verDiaPor(page).getByRole('button', { name: 'Por ambiente' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: /^Salão: / })).toBeVisible();
});

test('Por ambiente: no dia mostra a ocupação calculada pelo backend', async ({ page }) => {
  await page.goto(`${DEMO}${DIA_POR_AMBIENTE}`);
  const salao = page.getByRole('region', { name: /^Salão: / });
  await expect(salao.locator('.ocupacao-dia')).toContainText(/Pico de \d+ de 56 lugares às \d\d:\d\d/);
});

test('a capacidade de cada ambiente vem do backend', async ({ page }) => {
  const oficiais = [['Jardim externo', 20], ['Salão principal', 30], ['Lounge', 15], ['Sala privativa', 20]] as const;
  await page.route('**/admin/api/reservas/ambientes*', (r) => r.fulfill({ json: oficiais.map(([nome, capacidade_max], i) => ({ id: `a${i}000000-0000-4000-8000-000000000000`, unidade: 'ambar_cafe', codigo: `c${i}`, nome, capacidade_max, duracao_min: 120, ativo: true })) }));
  await page.route('**/admin/api/reservas/lotacao*', (r) => r.fulfill({ json: { ambiente_id: 'x', ambiente: 'x', data: '2026-11-09', capacidade_max: 30, duracao_min: 120, ativo: true, pessoas: 1, horarios: [] } }));
  await page.route(/\/admin\/api\/reservas\?/, (r) => r.fulfill({ json: { total: 0, itens: [] } }));
  await page.goto(`${DEMO}${DIA_POR_AMBIENTE}`);
  for (const [nome, capacidade] of oficiais) await expect(page.getByRole('region', { name: new RegExp(`^${nome}: `) })).toContainText(`Até ${capacidade} pessoas`);
  await expect(page.getByText('Sem horários de reserva nesta data').first()).toBeVisible();
});

test('Por ambiente: dia sem reservas mostra os ambientes livres', async ({ page }) => {
  await page.route(/\/admin\/api\/reservas\?/, (r) => r.fulfill({ json: { total: 0, itens: [] } }));
  await page.goto(`${DEMO}${DIA_POR_AMBIENTE}`);
  await expect(page.getByText('Nenhuma reserva neste dia.')).toBeVisible();
  await expect(page.getByRole('region', { name: /^Salão: 0 reservas neste dia$/ })).toContainText('Livre');
  await expect(page.getByText('Sem reservas neste dia.').first()).toBeVisible();
});

test('Por ambiente: erro da API aparece com nova tentativa', async ({ page }) => {
  let falhar = true;
  await page.route(/\/admin\/api\/reservas\?/, (r) => (falhar ? r.fulfill({ status: 503, json: { detail: 'Fora do ar.' } }) : r.fallback()));
  await page.goto(`${DEMO}${DIA_POR_AMBIENTE}`);
  await expect(secoes(page).getByRole('heading', { name: 'Não foi possível carregar' })).toBeVisible();
  falhar = false;
  await secoes(page).getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.getByRole('region', { name: /^Salão: / })).toBeVisible();
});

// Desde 12/11/2026 (6cda3cd) o Atendente não abre esta tela: qualquer link dela (inclusive o do dia por ambiente) leva ao
// Modo Operação, cuja agenda tem teste em operacao.spec.ts. A janela dele (hoje até 14 dias) segue garantida na API.
test('Atendente: links da agenda levam ao Modo Operação; a API segue presa à janela de 14 dias', async ({ page }) => {
  await entrarDemo(page, 'operador');
  const r = await page.request.get(`${DEMO}${DIA_POR_AMBIENTE}`, { maxRedirects: 0 });
  expect(r.status()).toBe(303);
  expect(r.headers().location).toBe('/admin/operacao');
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
  // a lista corta o pedido na janela (sem erro); a agenda de um dia fora dela é recusada
  const lista = await (await page.request.get(`${DEMO}/admin/api/reservas?data_de=${somarDia(hoje, -30)}&data_ate=${somarDia(hoje, 60)}&limite=500`)).json();
  expect(lista.itens.length).toBeGreaterThan(0);
  expect(lista.itens.every((x: { data: string }) => x.data >= hoje && x.data <= somarDia(hoje, 14))).toBe(true);
  expect((await page.request.get(`${DEMO}/admin/api/reservas/operacao?data=${somarDia(hoje, 14)}`)).status()).toBe(200);
  expect((await page.request.get(`${DEMO}/admin/api/reservas/operacao?data=${somarDia(hoje, -1)}`)).status()).toBe(403);
  expect((await page.request.get(`${DEMO}/admin/api/reservas/operacao?data=${somarDia(hoje, 15)}`)).status()).toBe(403);
});

test('tablet: barra, calendário, dia, ambientes e lista cabem sem rolagem horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  for (const url of ['/admin/reservas', '/admin/reservas?vista=dia', DIA_POR_AMBIENTE, '/admin/reservas?modo=lista']) {
    await page.goto(`${DEMO}${url}`);
    await expect(visualizacao(page)).toBeVisible();
    expect(await semRolagemHorizontal(page), url).toBe(true);
  }
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(`${DEMO}${DIA_POR_AMBIENTE}`);
  await expect(page.getByRole('region', { name: /^Salão: / })).toBeVisible();
  expect(await semRolagemHorizontal(page)).toBe(true);
});
