// Visão Geral (demonstração e respostas simuladas): os números na tela são os do backend (GET /relatorios/painel, no PAGO
// por competência desde 18/12/2026: sem seletor de regime, sem parágrafos explicativos; 31/12: o Resultado diz quanto falta pagar), sem
// loja ligada não há zero nem faixa de aviso, e falha de API aparece onde aconteceu, com nova tentativa. Não prova a
// integração real com a Eyemobile.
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
    j.receitas = { ...j.receitas, disponivel: false, total: null, faturamento: null, ticket_medio: null, ticket_presencial: null, periodos: j.receitas.periodos?.map((b: { inicio: string }) => ({ inicio: b.inicio, valor: null })) };
    j.resultado = { ...j.resultado, valor: null, tipo: j.regime === 'caixa' ? 'caixa' : 'indisponivel', rotulo: 'Resultado indisponível' };
    return r.fulfill({ json: j });
  });
}

test.beforeEach(async ({ page }) => {
  await entrarDemo(page, 'gerente');
});

test('receitas, despesas e resultado vêm do painel do backend (pago por competência); ticket também', async ({ page }) => {
  // "Este mês", o período padrão: do dia 1 até hoje (as outras consultas pedem o mês anterior e a janela do gráfico).
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
  const doPeriodo = (u: string) => u.includes(`de=${hoje.slice(0, 8)}01`) && u.includes(`ate=${hoje}`);
  const respostaVendas = page.waitForResponse((r) => /relatorios\/vendas\?/.test(r.url()) && doPeriodo(r.url()) && r.ok());
  const respostaPainel = page.waitForResponse((r) => /relatorios\/painel\?/.test(r.url()) && doPeriodo(r.url()) && r.ok());
  await page.goto(`${DEMO}/admin`);
  await respostaVendas;
  const rPainel = await respostaPainel;
  const painel = await rPainel.json();
  // 18/12/2026: o pago por competência (visão gerencial), sem seletor de regime; o painel não calcula nada.
  expect(new URL(rPainel.url()).searchParams.get('regime')).toBe('realizado');
  await expect(page.getByRole('group', { name: 'Regime' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Caixa', exact: true })).toHaveCount(0);
  await expect(kpi(page, 'Receitas').locator('.indicador__valor')).toHaveText(brl(painel.receitas.total));
  await expect(kpi(page, 'Despesas').locator('.indicador__valor')).toHaveText(brl(painel.despesas.total));
  // Resultado = Receitas − Despesas: os MESMOS dois números da tela, sem outra base nem frase de CMV.
  await expect(kpi(page, 'Resultado').locator('.indicador__valor')).toHaveText(brl(painel.resultado.valor));
  expect(Number(painel.resultado.valor)).toBeCloseTo(Number(painel.receitas.total) - Number(painel.despesas.total), 2);
  for (const t of ['parcial', 'Parcial', 'CMV', 'tributos', 'taxas de cartão']) await expect(kpi(page, 'Resultado')).not.toContainText(t);
  await expect(kpi(page, 'Ticket médio por venda').locator('.indicador__valor')).toHaveText(brl(painel.receitas.ticket_medio));
  for (const t of ['Total da Eyemobile', 'sem a taxa de serviço', 'Pagas em', 'Não é lucro contábil', 'por pagamento', 'a pagar']) await expect(page.locator('.indicadores')).not.toContainText(t);
  // Sem o parágrafo explicativo embaixo dos KPIs.
  for (const t of ['até hoje (', 'Despesas do mês completo', 'fora da conta', 'Compras de estoque não entram']) await expect(page.locator('body')).not.toContainText(t);
  await expect(page.getByText('Em conferência')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Produtos mais vendidos' })).toBeVisible();
  // Despesas por GRUPO (19/12, consolidação): fechados de início, barra sempre visível; a seta abre as categorias (nome e valor).
  const grupos = page.locator('.cartao', { has: page.getByRole('heading', { name: 'Despesas por grupo' }) });
  await expect(grupos.locator('.grupo-despesas')).not.toHaveCount(0);
  const nomes = await grupos.locator('.grupo-despesas__nome').allTextContents();
  for (const n of nomes) expect(['Pessoal', 'Estoque', 'Fixo', 'Operacional', 'Marketing', 'Investimentos', 'Financeiro', 'Fora do resultado', 'Sem categoria']).toContain(n);
  await expect(grupos.locator('.barra-progresso')).toHaveCount(await grupos.locator('.grupo-despesas').count());
  await expect(grupos.locator('.grupo-despesas__itens')).toHaveCount(0);
  const seta = grupos.locator('button.grupo-despesas__botao').first();
  await expect(seta).toHaveAttribute('aria-expanded', 'false');
  await seta.click();
  await expect(seta).toHaveAttribute('aria-expanded', 'true');
  await expect(grupos.locator('.grupo-despesas__itens li').first()).toBeVisible();
  await seta.click();
  await expect(grupos.locator('.grupo-despesas__itens')).toHaveCount(0);
  await expect(grupos).not.toContainText('lançamento');
  const somaGrupos = painel.despesas.itens.reduce((t: number, i: { valor: string }) => t + Number(i.valor), 0);
  expect(somaGrupos).toBeCloseTo(Number(painel.despesas.total), 2);
  await expect(page.getByRole('heading', { name: 'Receitas × despesas' })).toBeVisible();
  // A regra do gráfico fica numa dica discreta, não num texto embaixo do gráfico.
  const grafico = page.locator('.cartao', { has: page.getByRole('heading', { name: 'Receitas × despesas' }) });
  await expect(grafico).not.toContainText('Por competência: vendas');
  await expect(grafico).not.toContainText('Pelo caixa');
  await expect(grafico.locator('.dica-info')).toHaveAttribute('title', /só o valor já pago/);
});

test('endereço antigo com ?regime=caixa continua no pago por competência (o caixa fica em Movimentações)', async ({ page }) => {
  const pedido = page.waitForResponse((r) => /relatorios\/painel\?/.test(r.url()) && r.ok());
  await page.goto(`${DEMO}/admin?regime=caixa`);
  expect(new URL((await pedido).url()).searchParams.get('regime')).toBe('realizado');
  await expect(kpi(page, 'Despesas').locator('.indicador__valor')).not.toHaveText('—');
  for (const sumiu of ['Despesas pagas', 'Receitas recebidas', 'Saldo de caixa']) await expect(kpi(page, sumiu)).toHaveCount(0);
  await expect(page.locator('.cartao', { has: page.getByRole('heading', { name: 'Despesas por grupo' }) }).getByRole('link', { name: 'Movimentações' })).toBeVisible();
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

test('o filtro de período (Hoje, 7 dias, 30 dias, Este mês, Personalizado) muda o intervalo pedido ao backend', async ({ page }) => {
  // Dia fixo: no dia 30 "30 dias" é o mesmo intervalo de "Este mês" (já em cache) e não há pedido novo; no 1 e no 7, idem.
  await page.clock.setFixedTime(new Date(`${new Date().toISOString().slice(0, 7)}-15T15:00:00Z`));
  await page.goto(`${DEMO}/admin`);
  await expect(kpi(page, 'Receitas').locator('.indicador__valor')).not.toHaveText('—');
  for (const [botao, n] of [['Hoje', 0], ['7 dias', 6], ['30 dias', 29]] as const) {
    const pedido = page.waitForRequest((r) => /relatorios\/painel\?/.test(r.url()) && new URL(r.url()).searchParams.has('anterior_de') && (Date.parse(new URL(r.url()).searchParams.get('ate')!) - Date.parse(new URL(r.url()).searchParams.get('de')!)) / 86_400_000 === n);
    await page.getByRole('group', { name: 'Período' }).getByRole('button', { name: botao }).click();
    await pedido;
    await expect(page.getByRole('group', { name: 'Período' }).getByRole('button', { name: botao })).toHaveAttribute('aria-pressed', 'true');
    await expect(kpi(page, 'Despesas').locator('.indicador__valor')).toContainText('R$');
  }
  // Resultado também fora do mês civil: Receitas − Despesas, sem rótulo de parcial.
  await expect(kpi(page, 'Resultado').locator('.indicador__valor')).toContainText('R$');
  await expect(kpi(page, 'Resultado')).not.toContainText('Parcial');
  await expect(page.getByRole('group', { name: 'Período' }).getByRole('button')).toHaveText(['Hoje', '7 dias', '30 dias', 'Este mês', 'Personalizado']);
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
  await expect(kpi(page, 'Ticket médio').locator('.indicador__falha')).toContainText('Fora do ar.');
  falhar = false;
  await receita.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(receita.locator('.indicador__falha')).toHaveCount(0);
  await expect(receita.locator('.indicador__valor')).toContainText('R$');
});

test('ticket e resultado com os números de dezembro: Presencial + Delivery e o que falta pagar', async ({ page }) => {
  await page.route('**/admin/api/financeiro/relatorios/painel*', async (r) => {
    const j = await (await r.fetch()).json();
    j.receitas = { ...j.receitas, total: '30145.33', faturamento: '28280.53', presencial: '26208.10', delivery: '2072.43', outras: '1864.80', vendas: 345, ticket_medio: '81.97', ticket_presencial: '83.73', ticket_delivery: '64.76' };
    j.a_pagar_do_periodo = { qtd: 4, valor: '16368.60', vencido: '9.60' };
    return r.fulfill({ json: j });
  });
  await page.goto(`${DEMO}/admin`);
  const ticket = kpi(page, 'Ticket médio');
  await expect(ticket.locator('.indicador__valor')).toHaveText(brl('81.97'));
  await expect(ticket).toContainText('Presencial');
  await expect(ticket).toContainText('83,73');
  await expect(ticket).toContainText('64,76');
  await expect(kpi(page, 'Resultado')).toContainText('16.368,60 a pagar do período');
});

test('backend anterior, sem o ticket no painel: usa o do relatório de vendas', async ({ page }) => {
  await page.route('**/admin/api/financeiro/relatorios/painel*', async (r) => {
    const j = await (await r.fetch()).json();
    for (const k of ['ticket_medio', 'ticket_presencial', 'ticket_delivery']) delete j.receitas[k];
    return r.fulfill({ json: j });
  });
  await page.goto(`${DEMO}/admin`);
  await expect(kpi(page, 'Ticket médio').locator('.indicador__valor')).toContainText('R$');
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
    j.receitas = { ...j.receitas, total: '0.00', faturamento: '0.00', presencial: '0.00', vendas: 0, ticket_medio: null, ticket_presencial: null, ticket_delivery: null };
    j.despesas = { ...j.despesas, total: '0.00', itens: [], periodos: j.despesas.periodos?.map((b: { inicio: string }) => ({ inicio: b.inicio, valor: '0.00' })) };
    return r.fulfill({ json: j });
  });
  await page.route('**/admin/api/estoque/analises/produtos*', (r) => r.fulfill({ json: [] }));
  await page.goto(`${DEMO}/admin`);
  await expect(page.getByText('Nenhuma despesa paga no período')).toBeVisible();
  await expect(page.getByText('Sem vendas por produto no período')).toBeVisible();
  await expect(kpi(page, 'Ticket médio')).toContainText('Nenhuma venda no período');
});

test('comandas abertas: linha discreta fora do faturamento, com o detalhe num diálogo; fora do ar, some sem virar zero', async ({ page }) => {
  await page.goto(`${DEMO}/admin`);
  await expect(page.getByText(/2 comandas abertas agora, .* ainda fora do faturamento/)).toBeVisible();
  await page.getByRole('button', { name: 'Ver comandas' }).click();
  const lista = page.getByRole('list', { name: 'Comandas abertas' });
  await expect(lista.getByRole('listitem').first()).toContainText('Comanda 4');
  await expect(lista).toContainText('1 h 15');
  // 0089: o número da equipe sai da conta dos clientes e pode voltar.
  await page.getByRole('button', { name: 'Comanda 6: é da equipe ou de sócio' }).click();
  await expect(page.getByRole('list', { name: 'Comandas da equipe e dos sócios' })).toContainText('Comanda 6');
  await expect(lista.getByRole('listitem')).toHaveCount(1);
  // 24/12: de quem é, escolhido por alguém.
  await page.getByLabel('Comanda 6: de quem é').selectOption('socio');
  await expect(page.getByRole('list', { name: 'Comandas da equipe e dos sócios' })).toContainText('De um sócio');
  await page.getByRole('button', { name: 'Comanda 6: é de cliente' }).click();
  await expect(lista.getByRole('listitem')).toHaveCount(2);
  await page.route('**/admin/api/financeiro/relatorios/comandas-abertas*', (r) => r.fulfill({ json: { disponivel: false, motivo: 'A Eyemobile não respondeu.' } }));
  await page.reload();
  await expect(kpi(page, 'Receitas').locator('.indicador__valor')).not.toHaveText('');
  await expect(page.getByText(/comandas? abertas?/)).toHaveCount(0);
});
