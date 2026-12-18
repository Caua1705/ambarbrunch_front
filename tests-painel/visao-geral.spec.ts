// Visão Geral (demonstração e respostas simuladas): os números na tela são os do backend (GET /relatorios/painel, no regime
// escolhido: competência por padrão, caixa no seletor), sem loja ligada não há zero nem faixa de aviso, e falha de API
// aparece onde aconteceu, com nova tentativa. Não prova a integração real com a Eyemobile.
import { test, expect, type Page } from '@playwright/test';
import { DEMO, entrarDemo } from './apoio';

const SEM_LOJA = 'A loja do PDV desta unidade não está ligada: a receita é desconhecida.';
const brl = (v: string) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ');
const kpi = (page: Page, nome: string) => page.locator('.indicador', { hasText: nome });

async function semLoja(page: Page) {
  await page.route('**/admin/api/financeiro/relatorios/vendas*', (r) => {
    const u = new URL(r.request().url());
    return r.fulfill({ json: { disponivel: false, de: u.searchParams.get('de'), ate: u.searchParams.get('ate'), agrupar: u.searchParams.get('agrupar'), motivo: SEM_LOJA } });
  });
  // O painel (financeiro/regimes) responde receita desconhecida: total e baldes nulos, nunca zero.
  await page.route('**/admin/api/financeiro/relatorios/painel*', async (r) => {
    const j = await (await r.fetch()).json();
    j.receitas = { ...j.receitas, disponivel: false, total: null, faturamento: null, periodos: j.receitas.periodos?.map((b: { inicio: string }) => ({ inicio: b.inicio, valor: null })) };
    j.resultado = { ...j.resultado, valor: null, tipo: j.regime === 'caixa' ? 'caixa' : 'indisponivel', rotulo: 'Resultado indisponível' };
    return r.fulfill({ json: j });
  });
}

test.beforeEach(async ({ page }) => {
  await entrarDemo(page, 'gerente');
});

test('receitas, despesas e resultado vêm do painel do backend (competência por padrão); ticket do relatório de vendas', async ({ page }) => {
  // "Este mês", o período padrão: do dia 1 até hoje (as outras consultas pedem o mês anterior e a janela do gráfico).
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
  const doPeriodo = (u: string) => u.includes(`de=${hoje.slice(0, 8)}01`) && u.includes(`ate=${hoje}`);
  const respostaVendas = page.waitForResponse((r) => /relatorios\/vendas\?/.test(r.url()) && doPeriodo(r.url()) && r.ok());
  const respostaPainel = page.waitForResponse((r) => /relatorios\/painel\?/.test(r.url()) && doPeriodo(r.url()) && r.ok());
  await page.goto(`${DEMO}/admin`);
  const vendas = await (await respostaVendas).json();
  const rPainel = await respostaPainel;
  const painel = await rPainel.json();
  // 18/12/2026: competência é o padrão dos indicadores; o painel não calcula nada.
  expect(new URL(rPainel.url()).searchParams.get('regime')).toBe('competencia');
  await expect(page.getByRole('group', { name: 'Regime' }).getByRole('button', { name: 'Competência' })).toHaveAttribute('aria-pressed', 'true');
  await expect(kpi(page, 'Receitas').locator('.indicador__valor')).toHaveText(brl(painel.receitas.total));
  await expect(kpi(page, 'Despesas').locator('.indicador__valor')).toHaveText(brl(painel.despesas.total));
  await expect(kpi(page, 'Resultado parcial').locator('.indicador__valor')).toHaveText(brl(painel.resultado.valor));
  await expect(kpi(page, 'Resultado parcial')).toContainText('sem CMV');
  await expect(kpi(page, 'Ticket médio por venda').locator('.indicador__valor')).toHaveText(brl(vendas.totais.ticket_medio_venda));
  for (const t of ['Total da Eyemobile', 'sem a taxa de serviço', 'Pagas em', 'Não é lucro contábil', 'por pagamento']) await expect(page.locator('.indicadores')).not.toContainText(t);
  await expect(page.getByText('Em conferência')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Produtos mais vendidos' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Despesas por categoria' })).toBeVisible();
  await expect(page.locator('.cartao', { has: page.getByRole('heading', { name: 'Despesas por categoria' }) })).toContainText('Por competência');
  await expect(page.getByRole('heading', { name: 'Receitas × despesas' })).toBeVisible();
  // Nenhuma soma no navegador: a lista de pagamentos não é mais pedida para o gráfico.
  await expect(page.locator('.cartao', { has: page.getByRole('heading', { name: 'Receitas × despesas' }) })).toContainText('por competência');
});

test('o seletor Caixa pede o regime caixa e troca os rótulos; volta a Competência', async ({ page }) => {
  await page.goto(`${DEMO}/admin`);
  await expect(kpi(page, 'Despesas').locator('.indicador__valor')).not.toHaveText('—');
  const pedido = page.waitForResponse((r) => /relatorios\/painel\?/.test(r.url()) && /regime=caixa/.test(r.url()) && r.ok());
  await page.getByRole('group', { name: 'Regime' }).getByRole('button', { name: 'Caixa' }).click();
  const painel = await (await pedido).json();
  await expect(kpi(page, 'Despesas pagas').locator('.indicador__valor')).toHaveText(brl(painel.despesas.total));
  await expect(kpi(page, 'Receitas recebidas').locator('.indicador__valor')).toHaveText(brl(painel.receitas.total));
  await expect(kpi(page, 'Saldo de caixa')).toContainText('não é saldo bancário');
  await expect(page.locator('.cartao', { has: page.getByRole('heading', { name: 'Despesas por categoria' }) })).toContainText('Pagas');
  expect(new URL(page.url()).searchParams.get('regime')).toBe('caixa');
  await page.getByRole('group', { name: 'Regime' }).getByRole('button', { name: 'Competência' }).click();
  await expect(kpi(page, 'Resultado parcial')).toBeVisible();
  expect(new URL(page.url()).searchParams.get('regime')).toBeNull();
});

test('receitas × despesas: receita verde e despesa vermelha nas barras, na legenda e na dica; o vinho fica na marca', async ({ page }) => {
  await page.goto(`${DEMO}/admin`);
  const cartao = page.locator('.cartao', { has: page.getByRole('heading', { name: 'Receitas × despesas' }) });
  const grafico = cartao.locator('.grafico svg');
  await expect(grafico).toBeVisible();
  const VERDE = 'rgb(47, 107, 70)';
  const VERMELHO = 'rgb(192, 71, 59)';
  await expect(cartao.locator('.legenda')).toContainText('Receitas');
  await expect(cartao.locator('.legenda')).toContainText('Despesas');
  expect(await cartao.locator('.legenda i').nth(0).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(VERDE);
  expect(await cartao.locator('.legenda i').nth(1).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(VERMELHO);
  const fills = await grafico.locator('rect[rx]').evaluateAll((rs) => [...new Set(rs.map((r) => getComputedStyle(r).fill))]);
  expect(fills.length).toBeGreaterThan(0);
  for (const f of fills) expect([VERDE, VERMELHO]).toContain(f);
  const caixa = (await grafico.boundingBox())!;
  await page.mouse.move(caixa.x + caixa.width * 0.9, caixa.y + caixa.height * 0.5);
  const dica = cartao.locator('.grafico__dica');
  await expect(dica).toBeVisible();
  await expect(dica.locator('.grafico__dica-serie')).toHaveText(['Receitas', 'Despesas']);
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--marca').trim())).toBe('#670d27');
});

test('receitas × despesas sem vendas sincronizadas: nenhuma barra verde (receita indisponível não vira zero)', async ({ page }) => {
  await semLoja(page);
  await page.goto(`${DEMO}/admin`);
  const cartao = page.locator('.cartao', { has: page.getByRole('heading', { name: 'Receitas × despesas' }) });
  await expect(cartao.getByText(/Receita indisponível/)).toBeVisible();
  const fills = await cartao.locator('.grafico svg rect[rx]').evaluateAll((rs) => rs.map((r) => getComputedStyle(r).fill));
  expect(fills).not.toContain('rgb(47, 107, 70)');
});

test('o filtro de período muda o intervalo pedido ao backend, nos dois regimes', async ({ page }) => {
  await page.goto(`${DEMO}/admin`);
  await expect(kpi(page, 'Receitas').locator('.indicador__valor')).not.toHaveText('—');
  for (const [botao, n] of [['Hoje', 0], ['7 dias', 6], ['30 dias', 29]] as const) {
    const pedido = page.waitForRequest((r) => /relatorios\/painel\?/.test(r.url()) && new URL(r.url()).searchParams.has('anterior_de') && (Date.parse(new URL(r.url()).searchParams.get('ate')!) - Date.parse(new URL(r.url()).searchParams.get('de')!)) / 86_400_000 === n);
    await page.getByRole('group', { name: 'Período' }).getByRole('button', { name: botao }).click();
    await pedido;
    await expect(page.getByRole('group', { name: 'Período' }).getByRole('button', { name: botao })).toHaveAttribute('aria-pressed', 'true');
    await expect(kpi(page, 'Despesas').locator('.indicador__valor')).toContainText('R$');
  }
  // Resultado também fora do mês civil: parcial, rotulado, nunca "apurado por mês".
  await expect(kpi(page, 'Resultado parcial')).toContainText('Parcial');
  const caixa = page.waitForRequest((r) => /relatorios\/painel\?/.test(r.url()) && /regime=caixa/.test(r.url()));
  await page.getByRole('group', { name: 'Regime' }).getByRole('button', { name: 'Caixa' }).click();
  await caixa;
  await expect(kpi(page, 'Saldo de caixa').locator('.indicador__valor')).toContainText('R$');
  await page.getByRole('group', { name: 'Período' }).getByRole('button', { name: 'Personalizado' }).click();
  await expect(page.locator('#vg-de')).toBeVisible();
});

test('sem a loja do PDV ligada: nenhum aviso amarelo, "—" e nunca R$ 0,00 de receita', async ({ page }) => {
  await semLoja(page);
  await page.goto(`${DEMO}/admin`);
  await expect(kpi(page, 'Receitas')).toContainText('Sem vendas sincronizadas');
  await expect(page.locator('.aviso')).toHaveCount(0);
  await expect(kpi(page, 'Receitas').locator('.indicador__valor')).toHaveText('—');
  await expect(kpi(page, 'Ticket médio').locator('.indicador__valor')).toHaveText('—');
  // as despesas continuam: vêm do Financeiro, não da Eyemobile
  await expect(kpi(page, 'Despesas').locator('.indicador__valor')).not.toHaveText('—');
  await expect(page.getByText('Receita indisponível: as vendas da Eyemobile ainda não estão sincronizadas.')).toBeVisible();
});

test('erro do painel fica nos indicadores financeiros, não vira "sem vendas", e o "Tentar de novo" recupera', async ({ page }) => {
  let falhar = true;
  await page.route('**/admin/api/financeiro/relatorios/painel*', (r) => (falhar ? r.fulfill({ status: 503, json: { detail: 'Fora do ar.' } }) : r.fallback()));
  await page.goto(`${DEMO}/admin`);
  const receita = kpi(page, 'Receitas');
  await expect(receita.locator('.indicador__falha')).toContainText('Fora do ar.');
  await expect(kpi(page, 'Despesas').locator('.indicador__falha')).toContainText('Fora do ar.');
  await expect(page.locator('a.indicador', { hasText: 'Receitas' })).toHaveCount(0);
  await expect(page.getByText('Sem vendas sincronizadas')).toHaveCount(0);
  await expect(kpi(page, 'Ticket médio').locator('.indicador__falha')).toHaveCount(0);
  falhar = false;
  await receita.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(receita.locator('.indicador__falha')).toHaveCount(0);
  await expect(receita.locator('.indicador__valor')).toContainText('R$');
});

test('erro da API de vendas fica no ticket médio, com nova tentativa', async ({ page }) => {
  let falhar = true;
  await page.route('**/admin/api/financeiro/relatorios/vendas*', (r) => (falhar ? r.fulfill({ status: 500, json: { detail: 'erro' } }) : r.fallback()));
  await page.goto(`${DEMO}/admin`);
  const ticket = kpi(page, 'Ticket médio');
  await expect(ticket.locator('.indicador__falha')).toContainText('O sistema teve um problema');
  await expect(kpi(page, 'Despesas').locator('.indicador__falha')).toHaveCount(0);
  falhar = false;
  await ticket.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(ticket.locator('.indicador__falha')).toHaveCount(0);
});

test('erro nos produtos aparece no cartão, sem trocar de assunto para as formas de pagamento', async ({ page }) => {
  let falhar = true;
  await page.route('**/admin/api/estoque/analises/produtos*', (r) => (falhar ? r.fulfill({ status: 500, json: { detail: 'erro' } }) : r.fallback()));
  await page.goto(`${DEMO}/admin`);
  const cartao = page.locator('.cartao', { has: page.getByRole('heading', { name: 'Produtos mais vendidos' }) });
  await expect(cartao.getByRole('heading', { name: 'Não foi possível carregar' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Vendas por forma de pagamento' })).toHaveCount(0);
  falhar = false;
  await cartao.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(cartao.getByRole('list', { name: 'Produtos mais vendidos' }).or(cartao.getByText('Sem vendas por produto no período'))).toBeVisible();
});

test('período sem nenhum dado: estados vazios, não números inventados', async ({ page }) => {
  const zero = { faturamento_bruto: '0.00', descontos: '0.00', receita_liquida_produtos: '0.00', devolucoes: '0.00', receita_liquida: '0.00', taxa_servico: '0.00', recebido_pdv: '0.00', vendas: 0, vendas_canceladas: 0, ticket_medio: null };
  await page.route('**/admin/api/financeiro/relatorios/vendas*', (r) => {
    const u = new URL(r.request().url());
    return r.fulfill({ json: { disponivel: true, de: u.searchParams.get('de'), ate: u.searchParams.get('ate'), agrupar: 'dia', periodos: [], totais: zero, por_meio: [], sincronizacao: { ultimo_sucesso_em: new Date().toISOString(), falhas_seguidas: 0, atrasada: false }, observacao: '' } });
  });
  await page.route('**/admin/api/financeiro/relatorios/painel*', async (r) => {
    const j = await (await r.fetch()).json();
    j.despesas = { ...j.despesas, total: '0.00', itens: [], periodos: j.despesas.periodos?.map((b: { inicio: string }) => ({ inicio: b.inicio, valor: '0.00' })) };
    return r.fulfill({ json: j });
  });
  await page.route('**/admin/api/estoque/analises/produtos*', (r) => r.fulfill({ json: [] }));
  await page.goto(`${DEMO}/admin`);
  await expect(page.getByText('Nenhuma despesa reconhecida no período')).toBeVisible();
  await expect(page.getByText('Sem vendas por produto no período')).toBeVisible();
  await expect(kpi(page, 'Ticket médio')).toContainText('Nenhuma venda no período');
});
