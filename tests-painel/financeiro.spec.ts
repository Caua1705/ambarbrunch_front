// Financeiro na demonstração (backend falso, nada real é lançado): as três abas (Movimentações, Contas a pagar,
// Pendências), os endereços antigos abrindo a parte nova certa, Movimentações em Receitas | Despesas sem filtros nem
// indicadores (fase final, 0031), o responsável Conjunto como padrão,
// criar despesa e outra receita, pagar uma conta sem duplicar registros, Pendências com dois motivos corrigidas na mesma
// despesa, Relatórios fora da navegação (o endereço antigo ainda abre), os cadastros em Configurações e o que é só do
// Proprietário (participação da Roll, acertos, contas pagadoras) — a gerente não vê na tela e a rota responde 403.
import { test, expect, type Page } from '@playwright/test';
import { DEMO, entrarDemo } from './apoio';

const API = `${DEMO}/admin/api/financeiro`;
const aba = (page: Page, nome: RegExp) => page.getByRole('tablist', { name: 'Seções' }).getByRole('tab', { name: nome });
const visao = (page: Page) => page.getByRole('group', { name: 'Visão de Movimentações' });
const despesas = (page: Page) => page.getByRole('table', { name: 'Despesas do período' });
const receitas = (page: Page) => page.getByRole('table', { name: 'Receitas do período' });
const listaPendencias = (page: Page) => page.getByRole('table', { name: 'Pendências: sem categoria, sem pagador ou sem competência' });
async function fecharDetalhe(page: Page, nome: string) {
  const detalhe = page.getByRole('dialog', { name: nome });
  await detalhe.getByRole('button', { name: 'Fechar' }).click();
  await expect(detalhe).toHaveCount(0);
}

let erros: string[] = [];
test.beforeEach(async ({ page }) => {
  erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await entrarDemo(page, 'gerente');
});
test.afterEach(() => expect(erros).toEqual([]));

test('abas do Gerente (sem Repasses); Movimentações em Receitas | Despesas, sem indicadores, sem Filtros, botões pequenos', async ({ page }) => {
  await page.goto(`${DEMO}/admin/financeiro`);
  const abas = page.getByRole('tablist', { name: 'Seções' }).getByRole('tab');
  await expect(abas).toHaveCount(4);
  for (const [i, nome] of [/^Movimentações/, /^Contas a pagar/, /^Contas recorrentes/, /^Pendências/].entries()) await expect(abas.nth(i)).toHaveText(nome);
  await expect(aba(page, /^Movimentações/)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.indicador')).toHaveCount(0);
  // Sem a faixa dos cinco indicadores e sem o botão Filtros.
  await expect(page.getByLabel('Totais do período')).toHaveCount(0);
  // (O resumo compacto do cartão — "Pagamentos realizados · Total pago", 11/11 — não é a faixa de indicadores.)
  for (const t of ['Vendas do PDV (Eyemobile)', 'Despesas confirmadas', 'A pagar em aberto']) await expect(page.getByText(t, { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Filtros/ })).toHaveCount(0);
  // 0039: a terceira visão organiza despesas já lançadas (agrupamentos), sem somar de novo.
  // 17/11: agrupamentos ficam dentro de Despesas (sem terceira visão), pelo botão discreto Agrupar despesas.
  await expect(visao(page).getByRole('button')).toHaveText(['Receitas', 'Despesas']);
  await expect(page.getByRole('button', { name: 'Agrupar despesas' })).toHaveClass(/btn--fantasma/);
  // + Receita e + Despesa pequenos, no canto.
  await expect(page.getByRole('button', { name: 'Nova despesa' })).toHaveText('Despesa');
  await expect(page.getByRole('button', { name: 'Outra receita' })).toHaveText('Receita');
  await expect(page.getByRole('button', { name: 'Nova despesa' })).toHaveClass(/btn--p/);
  for (const coluna of ['Data', 'Descrição', 'Categoria', 'Valor', 'Pagador', 'Responsável', 'Situação']) await expect(despesas(page).getByRole('columnheader', { name: coluna })).toBeVisible();
  await expect(despesas(page).getByRole('columnheader', { name: 'Origem' })).toHaveCount(0);
  await expect(page.locator('.fin-totais')).toContainText('Pagamentos realizados');
  await expect(page.locator('.fin-totais')).toContainText('Total pago');
});

test('endereços antigos caem na aba e na parte novas', async ({ page }) => {
  const relatorio = (p: Page, nome: string) => expect(p.getByRole('navigation', { name: 'Relatórios' }).getByRole('button', { name: nome })).toHaveAttribute('aria-current', 'page');
  const casos: [string, RegExp | null, (p: Page) => Promise<void>][] = [
    ['aba=lancamentos', /^Movimentações/, async (p) => expect(despesas(p)).toBeVisible()],
    ['aba=contas', /^Contas a pagar/, async (p) => { await expect(p.getByRole('table', { name: 'Contas a pagar' })).toBeVisible(); await expect(p.getByRole('group', { name: 'Situação das contas' })).toHaveCount(0); }],
    ['tipo=a-pagar', /^Contas a pagar/, async (p) => expect(p.getByRole('table', { name: 'Contas a pagar' })).toBeVisible()],
    ['aba=contas&situacao=vencidas', /^Contas a pagar/, async (p) => { await expect(p.getByRole('table', { name: 'Contas a pagar' })).toBeVisible(); await expect(p.getByRole('group', { name: 'Situação das contas' })).toHaveCount(0); }],
    ['aba=contas-fixas', /^Contas recorrentes/, async (p) => expect(p.getByText('Aluguel da loja')).toBeVisible()],
    ['aba=revisao', /^Pendências/, async (p) => expect(p.getByRole('heading', { name: /Documentos do grupo/ })).toBeVisible()],
    ['aba=lancamentos&revisar=1', /^Pendências/, async (p) => expect(listaPendencias(p)).toBeVisible()],
    // 21/12: sem tela só de duplicidades nem de conciliação de despesas: as duas estão na lista de Pendências.
    ['aba=pendencias&vista=duplicidades', /^Pendências/, async (p) => expect(p.getByRole('list', { name: 'Pendências do extrato' })).toBeVisible()],
    ['aba=conciliacao&vista=despesas', /^Pendências/, async (p) => expect(p.getByRole('list', { name: 'Pendências do extrato' })).toBeVisible()],
    // Banco, extrato e recebíveis: Configurações → Contas bancárias.
    ['aba=conciliacao', null, async (p) => { await expect(p).toHaveURL(/configuracoes\?secao=contas-bancarias&parte=extrato/); await expect(p.getByRole('heading', { name: 'Extrato do mês' })).toBeVisible(); }],
    ['aba=conciliacao&vista=stone', null, async (p) => { await expect(p).toHaveURL(/parte=recebiveis/); await expect(p.getByText('Vendido (Eyemobile)')).toBeVisible(); }],
    ['aba=pendencias&vista=divergencias', null, async (p) => expect(p.getByRole('heading', { name: 'Extrato do mês' })).toBeVisible()],
    ['aba=taxas', null, async (p) => expect(p.getByText('Vendido (Eyemobile)')).toBeVisible()],
    // Relatórios saiu da navegação, mas o endereço antigo (sino, Visão Geral, link salvo) ainda abre a mesma tela.
    ['aba=relatorios', null, async (p) => relatorio(p, 'Resultado do mês')],
    ['aba=resultado', null, async (p) => relatorio(p, 'Resultado do mês')],
    ['aba=resultado&vista=evolucao', null, async (p) => relatorio(p, 'Evolução financeira')],
    ['aba=vendas', null, async (p) => relatorio(p, 'Vendas (Eyemobile)')],
  ];
  for (const [antigo, nomeAba, conferir] of casos) {
    await page.goto(`${DEMO}/admin/financeiro?${antigo}`);
    if (nomeAba) await expect(aba(page, nomeAba), antigo).toHaveAttribute('aria-selected', 'true');
    await conferir(page);
  }
  // A aba nova fica na URL (recarregar abre o mesmo lugar).
  await page.goto(`${DEMO}/admin/financeiro?aba=revisao`);
  await expect(page).toHaveURL(/aba=pendencias&vista=revisao|vista=revisao&aba=pendencias/);

  // Cadastros saíram do Financeiro: os endereços antigos levam a Configurações → Financeiro.
  await page.goto(`${DEMO}/admin/financeiro?aba=categorias`);
  await expect(page).toHaveURL(/\/admin\/configuracoes\?secao=financeiro/);
  await expect(page.getByRole('list', { name: 'Categorias ativas' })).toBeVisible();
  await page.goto(`${DEMO}/admin/financeiro?aba=relatorios&relatorio=fornecedores`);
  await expect(page).toHaveURL(/cadastro=fornecedores/);
  await expect(page.getByRole('table', { name: 'Fornecedores' })).toBeVisible();
});

test('Movimentações: Receitas (PDV por dia + outras) e Despesas são consultas separadas; o dia de vendas abre o detalhe', async ({ page }) => {
  const pedido = (grupo: string) => page.waitForRequest((r) => r.url().includes('/financeiro/lancamentos?') && new URL(r.url()).searchParams.get('grupo') === grupo);
  const primeiro = pedido('despesas');
  await page.goto(`${DEMO}/admin/financeiro`);
  const url = new URL((await primeiro).url());
  // Nenhum filtro escondido: só período, visão e (se houver) busca.
  expect([...url.searchParams.keys()].sort()).toEqual(['ate', 'de', 'grupo', 'limite']);
  await expect(despesas(page).getByRole('row').nth(1)).toBeVisible();

  const r = pedido('receitas');
  await visao(page).getByRole('button', { name: 'Receitas' }).click();
  await r;
  await expect(page).toHaveURL(/vista=receitas/);
  const linhaPdv = receitas(page).getByRole('row', { name: /Vendas PDV/ }).first();
  await expect(linhaPdv).toBeVisible();
  await expect(receitas(page).getByRole('row', { name: /Vendas PDV/ })).not.toHaveCount(0);
  await linhaPdv.click();
  const dia = page.getByRole('dialog', { name: /^Vendas de / });
  await expect(dia.getByText('Faturamento (como na Eyemobile)')).toBeVisible();
  await expect(dia.getByText(/^Receita líquida/)).toBeVisible();
  await expect(dia.getByText(/Venda não é dinheiro já recebido no banco/)).toBeVisible();
  await dia.getByRole('button', { name: 'Fechar' }).click();
});

// Produção em 08/11/2026: as despesas da Júlia têm data de set/out (a do comprovante) e "Este mês" ficava vazio e
// zerado, sem dizer que havia registros antes. O vazio aponta o mais recente e leva até ele. Desde eb7f3b3 a visão
// Despesas lista os PAGAMENTOS realizados: o lançamento antigo é o pagamento do comprovante.
test('Movimentações: período vazio aponta o lançamento mais recente antes dele e leva até lá', async ({ page }) => {
  const iso = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(d);
  const hoje = iso(new Date());
  const ultimo = iso(new Date(Date.now() - 40 * 86_400_000)); // sempre antes do dia 1º do mês atual
  const inicio = `${ultimo.slice(0, 7)}-01`;
  const item = {
    tipo: 'pagamento', id: 'p-antigo', data: ultimo, descricao: 'Comprovante antigo da Júlia', valor: '289.00', sinal: -1,
    categoria: 'a_classificar', origem: 'julia', fornecedor_id: null, fornecedor: null, status: 'confirmado', tem_comprovante: true,
    compra_id: null, despesa_id: 'd-antiga', detalhes: { motivos_revisao: ['categoria_a_classificar'], valor_a_confirmar: false, versao: 1 },
  };
  const pedidos: string[] = [];
  await page.route('**/admin/api/financeiro/lancamentos?**', (rota) => {
    const u = new URL(rota.request().url());
    const de = u.searchParams.get('de')!;
    const ate = u.searchParams.get('ate')!;
    pedidos.push(`${de}..${ate}`);
    const tem = de <= ultimo && ultimo <= ate;
    return rota.fulfill({ json: { total: tem ? 1 : 0, itens: tem ? [item] : [], totais: { receita_pdv: '0', outras_receitas: '0', despesas_confirmadas: '0', despesas_em_revisao: '0', pagamentos: tem ? '289.00' : '0' } } });
  });

  await page.goto(`${DEMO}/admin/financeiro`);
  await expect(page.getByText('Nenhuma movimentação no período')).toBeVisible();
  await expect(page.getByText(/A mais recente antes deste período é de/)).toBeVisible();
  await page.getByRole('button', { name: /^Ver desde/ }).click();
  await expect(despesas(page)).toContainText('Comprovante antigo da Júlia');
  void hoje;
  expect(pedidos.some((p) => p.startsWith(`${inicio}..`))).toBe(true);
});

// 17/11 (dono): a interface só diz ÂMBAR, ROLL e ÂMBARXROLL — o responsável "conjunto" e a conta conjunta (Stone, a
// padrão) aparecem os dois como ÂMBARXROLL.
test('Nova despesa já paga: ÂMBARXROLL por padrão, aparece uma vez em Despesas como Paga e não vira conta em aberto', async ({ page }) => {
  const nome = `Despesa paga ${Date.now()}`;
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Nova despesa' });
  await gaveta.getByLabel('Descrição').fill(nome);
  await gaveta.getByLabel('Valor').fill('37,90');
  await gaveta.getByLabel('Categoria').selectOption({ label: 'Operacional' });
  await expect(gaveta.getByLabel('Responsável')).toHaveValue('conjunto');
  await gaveta.getByRole('group', { name: 'Situação do pagamento' }).getByRole('button', { name: 'Já foi paga' }).click();
  await gaveta.getByRole('button', { name: 'Lançar despesa' }).click();
  await expect(gaveta).toHaveCount(0);
  await fecharDetalhe(page, nome); // o detalhe abre sozinho depois de lançar

  await page.getByLabel('Buscar movimentação').fill(nome);
  const linha = despesas(page).getByRole('row', { name: new RegExp(nome) });
  await expect(linha).toHaveCount(1);                          // a despesa, sem o pagamento repetido
  await expect(linha).toContainText(/ÂMBARXROLL.*ÂMBARXROLL/); // responsável e a conta padrão (Stone) como pagador
  await expect(linha).toContainText('Paga');

  await aba(page, /^Contas a pagar/).click();
  await page.getByLabel('Buscar conta a pagar').fill(nome);
  await expect(page.getByText('Nenhuma conta com essa busca')).toBeVisible();
});

test('Corrigir o valor de despesa paga (19/12): mostra anterior, novo, diferença e o efeito; só salva com a confirmação', async ({ page }) => {
  const nome = `Correção paga ${Date.now()}`;
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  const nova = page.getByRole('dialog', { name: 'Nova despesa' });
  await nova.getByLabel('Descrição').fill(nome);
  await nova.getByLabel('Valor').fill('37,90');
  await nova.getByLabel('Categoria').selectOption({ label: 'Operacional' });
  await nova.getByRole('group', { name: 'Situação do pagamento' }).getByRole('button', { name: 'Já foi paga' }).click();
  await nova.getByRole('button', { name: 'Lançar despesa' }).click();
  const detalhe = page.getByRole('dialog', { name: nome });
  await detalhe.getByRole('button', { name: 'Corrigir', exact: true }).click();
  await detalhe.getByLabel('Valor', { exact: true }).fill('30,00');
  const correcao = detalhe.getByLabel('Correção financeira', { exact: true });
  // Menor que o pago: nada vira ressarcimento sozinho — pede o que aconteceu com a diferença.
  await expect(correcao).toContainText('Nada vira ressarcimento sem a sua escolha');
  await expect(correcao.getByRole('checkbox', { name: 'Confirmo a correção financeira' })).toBeEnabled();
  await expect(correcao.getByLabel('Quem devolve a diferença')).toHaveCount(0);
  // Erro de digitação: não é ressarcimento; manda corrigir o pagamento.
  await correcao.getByRole('radio', { name: /Erro de digitação/ }).check();
  await expect(correcao).toContainText('Erro de digitação não é ressarcimento');
  await expect(correcao.getByLabel('Quem devolve a diferença')).toHaveCount(0);
  await detalhe.getByLabel('Motivo da correção').fill('digitei 37,90 em vez de 30,00');
  await correcao.getByRole('checkbox', { name: 'Confirmo a correção financeira' }).check();
  await detalhe.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(detalhe.getByText(/Corrija primeiro o pagamento/)).toBeVisible();
  await correcao.getByRole('checkbox', { name: 'Confirmo a correção financeira' }).uncheck();
  await detalhe.getByLabel('Motivo da correção').fill('');
  await detalhe.getByLabel('Valor', { exact: true }).fill('40,00');
  await expect(correcao).toContainText('R$ 37,90');
  await expect(correcao).toContainText('R$ 40,00');
  await expect(correcao).toContainText('+R$ 2,10');
  await expect(correcao).toContainText('R$ 2,10 ficam em aberto em Contas a pagar');
  await detalhe.getByLabel('Motivo da correção').fill('nota diz R$ 40,00');
  await detalhe.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(detalhe.getByText('Marque a confirmação da correção financeira.')).toBeVisible();
  await correcao.getByRole('checkbox', { name: 'Confirmo a correção financeira' }).check();
  await detalhe.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(page.getByText('Despesa corrigida.')).toBeVisible();
});

test('Corrigir para menos que o pago (19/12, revisado): ressarcimento só com tipo, quem devolve, justificativa e aceite', async ({ page }) => {
  const nome = `Correção excesso ${Date.now()}`;
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  const nova = page.getByRole('dialog', { name: 'Nova despesa' });
  await nova.getByLabel('Descrição').fill(nome);
  await nova.getByLabel('Valor').fill('357,98');
  await nova.getByLabel('Categoria').selectOption({ label: 'Operacional' });
  await nova.getByRole('group', { name: 'Situação do pagamento' }).getByRole('button', { name: 'Já foi paga' }).click();
  await nova.getByRole('button', { name: 'Lançar despesa' }).click();
  const detalhe = page.getByRole('dialog', { name: nome });
  await detalhe.getByRole('button', { name: 'Corrigir', exact: true }).click();
  await detalhe.getByLabel('Valor', { exact: true }).fill('328,08');
  const correcao = detalhe.getByLabel('Correção financeira', { exact: true });
  await detalhe.getByLabel('Motivo da correção').fill('compras pessoais no mesmo Pix');
  await correcao.getByRole('checkbox', { name: 'Confirmo a correção financeira' }).check();
  // Sem escolher o tipo: recusa (nada vira ressarcimento sozinho).
  await detalhe.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(detalhe.getByText('Diga o que aconteceu com a diferença.')).toBeVisible();
  await correcao.getByRole('radio', { name: /compra pessoal/ }).check();
  await expect(correcao).toContainText('A diferença de R$ 29,90 fica como ressarcimento a receber');
  await detalhe.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(detalhe.getByText('Diga quem devolve a diferença.')).toBeVisible();
  await correcao.getByLabel('Quem devolve a diferença').fill('Sócio (compras pessoais)');
  await detalhe.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(detalhe.getByText('Confirme que R$ 29,90 serão devolvidos por Sócio (compras pessoais).')).toBeVisible();
  await correcao.getByRole('checkbox', { name: /Confirmo o ressarcimento a receber de R\$ 29,90/ }).check();
  await detalhe.getByRole('button', { name: 'Salvar correção' }).click();
  await expect(page.getByText('Despesa corrigida: R$ 29,90 a receber de Sócio (compras pessoais).')).toBeVisible();
});

test('+ Conta a pagar (avulsa): aparece em Contas a pagar, é paga pela lista e a MESMA despesa fica Paga em Despesas', async ({ page }) => {
  const nome = `Conta a pagar ${Date.now()}`;
  await page.goto(`${DEMO}/admin/financeiro?aba=contas`);
  await page.getByRole('button', { name: 'Tipo da conta a pagar' }).click();
  await page.getByRole('menuitem', { name: /^Avulsa/ }).click();
  const gaveta = page.getByRole('dialog', { name: 'Nova despesa' });
  await expect(gaveta.getByRole('group', { name: 'Situação do pagamento' }).getByRole('button', { name: 'A pagar' })).toHaveAttribute('aria-pressed', 'true');
  await gaveta.getByLabel('Descrição').fill(nome);
  await gaveta.getByLabel('Valor').fill('120,00');
  await gaveta.getByLabel('Categoria').selectOption({ label: 'Operacional' });
  await gaveta.getByLabel('Data da despesa', { exact: true }).fill(new Date().toISOString().slice(0, 10)); // e2ebcb4: competência obrigatória na conta a pagar
  await gaveta.getByRole('button', { name: 'Lançar despesa' }).click();
  await expect(gaveta).toHaveCount(0);
  await fecharDetalhe(page, nome);

  const contas = page.getByRole('table', { name: 'Contas a pagar' });
  await page.getByLabel('Buscar conta a pagar').fill(nome);
  const linha = contas.getByRole('row', { name: new RegExp(nome) });
  await expect(linha).toHaveCount(1);
  // Colunas: Vencimento, Descrição, Valor e Situação (A pagar | Parcialmente paga | Vencida) — os nomes de Movimentações.
  await expect(linha).toContainText(/A pagar|Parcialmente paga|Vencida/);
  await linha.getByRole('button', { name: 'Pagar', exact: true }).click();
  const pagar = page.getByRole('dialog', { name: 'Registrar pagamento' });
  await expect(pagar.getByLabel('Pago com a conta')).toHaveValue(/.+/); // a conta padrão já vem escolhida
  await pagar.getByRole('button', { name: /^Registrar pagamento/ }).click();
  await expect(pagar).toHaveCount(0);
  // 0056 (tabela única): a conta continua na lista, agora Paga e sem o botão Pagar.
  await expect(linha).toContainText('Paga');
  await expect(linha.getByRole('button', { name: 'Pagar', exact: true })).toHaveCount(0);

  await aba(page, /^Movimentações/).click();
  await page.getByLabel('Buscar movimentação').fill(nome);
  const mov = despesas(page).getByRole('row', { name: new RegExp(nome) });
  await expect(mov).toHaveCount(1);
  await expect(mov).toContainText('Paga');
});

test('Pagamento com juros (0042): R$ 574,96 numa conta de R$ 500 só passa separando os encargos; conta quitada, Despesas mostra o total', async ({ page }) => {
  const nome = `Aluguel de Máquina de Café ${Date.now()}`;
  await page.goto(`${DEMO}/admin/financeiro?aba=contas`);
  await page.getByRole('button', { name: 'Tipo da conta a pagar' }).click();
  await page.getByRole('menuitem', { name: /^Avulsa/ }).click();
  const gaveta = page.getByRole('dialog', { name: 'Nova despesa' });
  await gaveta.getByLabel('Descrição').fill(nome);
  await gaveta.getByLabel('Valor').fill('500,00');
  await gaveta.getByLabel('Categoria').selectOption({ label: 'Operacional' });
  await gaveta.getByLabel('Data da despesa', { exact: true }).fill(new Date().toISOString().slice(0, 10)); // e2ebcb4: competência obrigatória na conta a pagar
  await gaveta.getByRole('button', { name: 'Lançar despesa' }).click();
  await expect(gaveta).toHaveCount(0);
  await fecharDetalhe(page, nome);

  const contas = page.getByRole('table', { name: 'Contas a pagar' });
  await page.getByLabel('Buscar conta a pagar').fill(nome);
  const linha = contas.getByRole('row', { name: new RegExp(nome) });
  await linha.getByRole('button', { name: 'Pagar', exact: true }).click();
  const pagar = page.getByRole('dialog', { name: 'Registrar pagamento' });

  // Excedente acidental: não passa sem identificar os encargos.
  await pagar.getByLabel('Valor pago').fill('574,96');
  await expect(pagar.getByText(/passa do saldo da conta em/)).toBeVisible();
  await pagar.getByRole('button', { name: /^Registrar pagamento/ }).click();
  await expect(pagar.getByText(/Se a diferença foi juros, multa ou encargos, informe-a separadamente/)).toBeVisible();
  await expect(pagar).toHaveCount(1);

  // Separar: a conta fica pelo saldo e o que passou vira juros/encargos.
  await pagar.getByRole('button', { name: 'Separar como juros/encargos' }).click();
  await expect(pagar.getByLabel('Valor da conta quitado')).toHaveValue('500,00');
  await expect(pagar.getByLabel('Juros, multa ou encargos')).toHaveValue('74,96');
  await expect(pagar.getByText('Total pago (sai do caixa)')).toBeVisible();
  await expect(pagar.locator('.fin-valores').last()).toContainText('574,96');
  await pagar.getByRole('button', { name: 'Registrar pagamento com encargos' }).click();
  await expect(pagar).toHaveCount(0);
  await expect(linha).toContainText('Paga');             // quitada: Paga na mesma tabela (0056)
  await expect(linha.getByRole('button', { name: 'Pagar', exact: true })).toHaveCount(0);

  await aba(page, /^Movimentações/).click();
  await page.getByLabel('Buscar movimentação').fill(nome);
  const mov = despesas(page).getByRole('row', { name: new RegExp(nome) });
  await expect(mov).toHaveCount(1);                      // um pagamento só, sem despesa a mais
  await expect(mov).toContainText('574,96');
  await expect(mov).toContainText('inclui R$ 74,96 de juros/encargos');
});

test('Pagamento parcial continua igual: sem encargos, fica o saldo em aberto', async ({ page }) => {
  const nome = `Conta parcial ${Date.now()}`;
  await page.goto(`${DEMO}/admin/financeiro?aba=contas`);
  await page.getByRole('button', { name: 'Tipo da conta a pagar' }).click();
  await page.getByRole('menuitem', { name: /^Avulsa/ }).click();
  const gaveta = page.getByRole('dialog', { name: 'Nova despesa' });
  await gaveta.getByLabel('Descrição').fill(nome);
  await gaveta.getByLabel('Valor').fill('500,00');
  await gaveta.getByLabel('Categoria').selectOption({ label: 'Operacional' });
  await gaveta.getByLabel('Data da despesa', { exact: true }).fill(new Date().toISOString().slice(0, 10)); // e2ebcb4: competência obrigatória na conta a pagar
  await gaveta.getByRole('button', { name: 'Lançar despesa' }).click();
  await expect(gaveta).toHaveCount(0);
  await fecharDetalhe(page, nome);
  await page.getByLabel('Buscar conta a pagar').fill(nome);
  const linha = page.getByRole('table', { name: 'Contas a pagar' }).getByRole('row', { name: new RegExp(nome) });
  await linha.getByRole('button', { name: 'Pagar', exact: true }).click();
  const pagar = page.getByRole('dialog', { name: 'Registrar pagamento' });
  await pagar.getByLabel('Valor pago').fill('200,00');
  await expect(pagar.getByText(/ficam R\$\s?300,00 em aberto/)).toBeVisible();
  await pagar.getByRole('button', { name: 'Registrar pagamento parcial' }).click();
  await expect(pagar).toHaveCount(0);
  await expect(linha).toContainText('Parcialmente paga');
});

test('Contas a pagar: parcelada e recorrente pela mesma aba, sem o botão Contas fixas', async ({ page }) => {
  await page.goto(`${DEMO}/admin/financeiro?aba=contas`);
  await expect(page.getByRole('button', { name: /Contas fixas/ })).toHaveCount(0);
  const nome = `Tablet ${Date.now()}`;
  await page.getByRole('button', { name: 'Tipo da conta a pagar' }).click();
  await page.getByRole('menuitem', { name: /^Parcelada/ }).click();
  const gaveta = page.getByRole('dialog', { name: 'Nova despesa' });
  await expect(gaveta.getByRole('group', { name: 'Situação do pagamento' }).getByRole('button', { name: 'Parcelada' })).toHaveAttribute('aria-pressed', 'true');
  await gaveta.getByLabel('Descrição').fill(nome);
  await gaveta.getByLabel('Valor').fill('900,00');
  await gaveta.getByLabel('Categoria').selectOption({ label: 'Operacional' });
  await gaveta.getByLabel('Data da despesa', { exact: true }).fill(new Date().toISOString().slice(0, 10)); // e2ebcb4: competência obrigatória na conta a pagar
  await gaveta.getByRole('button', { name: 'Lançar despesa' }).click();
  await expect(gaveta).toHaveCount(0);
  await fecharDetalhe(page, nome);
  await page.getByLabel('Buscar conta a pagar').fill(nome);
  const parcelas = page.getByRole('table', { name: 'Contas a pagar' }).getByRole('row', { name: new RegExp(nome) });
  expect(await parcelas.count()).toBeGreaterThan(1); // uma linha por parcela em aberto, uma despesa só

  await aba(page, /^Contas recorrentes/).click();
  await expect(page.getByText('Aluguel da loja')).toBeVisible();
  // Na aba das recorrentes o botão já é o da recorrente (sem o menu de tipo).
  await page.getByRole('button', { name: 'Conta recorrente', exact: true }).click();
  const rec = page.getByRole('dialog', { name: 'Nova conta recorrente' });
  await expect(rec.getByLabel('Responsável')).toHaveValue('');
  await rec.getByRole('button', { name: 'Cancelar' }).click();
});

test('Outras receitas: lançada aparece no filtro e pode ser cancelada com motivo', async ({ page }) => {
  await page.goto(`${DEMO}/admin/financeiro?tipo=receitas`);
  await page.getByRole('button', { name: 'Outra receita' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Outra receita' });
  await expect(gaveta.getByText(/Venda do PDV e pedido do delivery entram sozinhos/)).toBeVisible();
  await gaveta.getByLabel('Descrição').fill('Evento teste da demonstração');
  await gaveta.getByLabel('Valor').fill('1250,00');
  // 08/12: "Empresa responsável" (antes "Operação"), com ÂMBARXROLL para eventos e reservas da operação conjunta.
  await expect(gaveta.getByLabel('Operação', { exact: true })).toHaveCount(0);
  const empresa = gaveta.getByLabel('Empresa responsável');
  await expect(empresa.locator('option')).toHaveText(['Não identificada', 'ÂMBAR', 'ROLL', 'ÂMBARXROLL']);
  await empresa.selectOption('ambarxroll');
  const envio = page.waitForRequest((q) => q.method() === 'POST' && q.url().includes('/financeiro/outras-receitas'));
  await gaveta.getByRole('button', { name: 'Lançar receita' }).click();
  expect((await envio).postDataJSON()).toMatchObject({ operacao: 'ambarxroll' });
  await expect(gaveta).toHaveCount(0);
  const linha = page.getByRole('row', { name: /Evento teste da demonstração/ });
  await expect(linha).toBeVisible();
  await linha.getByRole('button', { name: /Ações para/ }).click();
  await page.getByRole('menuitem', { name: 'Cancelar receita' }).click();
  await page.getByRole('alertdialog').getByRole('textbox').fill('Lançada por engano no teste');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar receita' }).click();
  await expect(linha.getByText('Cancelada')).toBeVisible();
});

test('Outras receitas: a receber, depois recebida pela correção; aporte fica fora do faturamento', async ({ page }) => {
  await page.goto(`${DEMO}/admin/financeiro?tipo=receitas`);
  await expect(visao(page).getByRole('button', { name: 'Receitas' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Outra receita' }).click();
  let gaveta = page.getByRole('dialog', { name: 'Outra receita' });
  await gaveta.getByLabel('Descrição').fill('Locação do salão — teste');
  await gaveta.getByLabel('Valor').fill('900,00');
  await gaveta.getByLabel('Categoria').selectOption('locacao_espaco');
  await gaveta.getByRole('group', { name: 'Situação do recebimento' }).getByRole('button', { name: 'A receber' }).click();
  await gaveta.getByLabel('Forma de recebimento').selectOption('pix');
  await gaveta.getByLabel('Origem').fill('Empresa do evento');
  await gaveta.getByRole('button', { name: 'Lançar receita' }).click();
  await expect(page.getByText('Receita lançada como a receber.')).toBeVisible();
  const linha = receitas(page).getByRole('row', { name: /Locação do salão — teste/ });
  await expect(linha).toContainText('a receber');
  await expect(linha).toContainText('Locação do espaço');

  // A linha abre a correção: marcar como recebida, com motivo (vai para o histórico).
  await linha.click();
  gaveta = page.getByRole('dialog', { name: 'Corrigir receita' });
  await gaveta.getByRole('group', { name: 'Situação do recebimento' }).getByRole('button', { name: 'Recebida' }).click();
  const salvar = gaveta.getByRole('button', { name: 'Salvar correção' });
  await salvar.click();
  await expect(gaveta.getByText('Diga por que está corrigindo.')).toBeVisible();
  await gaveta.getByLabel('Motivo da correção').fill('PIX caiu hoje');
  await salvar.click();
  await expect(page.getByText('Receita corrigida.')).toBeVisible();
  await expect(linha).toContainText('recebida em');

  // Aporte de sócio: registrado, mas fora do faturamento.
  await page.getByRole('button', { name: 'Outra receita' }).click();
  gaveta = page.getByRole('dialog', { name: 'Outra receita' });
  await gaveta.getByLabel('Descrição').fill('Aporte do sócio — teste');
  await gaveta.getByLabel('Valor').fill('5000,00');
  await gaveta.getByLabel('Categoria').selectOption('aporte_socio');
  await expect(gaveta.getByText('Fica registrada, mas não entra no faturamento nem no resultado.')).toBeVisible();
  await gaveta.getByRole('button', { name: 'Lançar receita' }).click();
  await expect(receitas(page).getByRole('row', { name: /Aporte do sócio — teste/ })).toContainText('fora do faturamento');
});

test('Outras receitas: valor igual a uma venda do PDV no mesmo dia só entra se a pessoa confirmar', async ({ page }) => {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
  const lista = await (await page.request.get(`${API}/lancamentos?de=${hoje.slice(0, 8)}01&ate=${hoje}&tipo=venda_dia`)).json();
  const venda = lista.itens[0] as { data: string; valor: string };
  await page.goto(`${DEMO}/admin/financeiro?tipo=receitas`);
  await page.getByRole('button', { name: 'Outra receita' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Outra receita' });
  await gaveta.getByLabel('Descrição').fill('Caixa do dia lançado à mão');
  await gaveta.getByLabel('Valor').fill(venda.valor.replace('.', ','));
  await gaveta.getByLabel('Data').fill(venda.data);
  await gaveta.getByRole('button', { name: 'Lançar receita' }).click();
  await expect(gaveta.getByText(/Há venda do PDV com este valor no mesmo dia/)).toBeVisible();
  await gaveta.getByRole('button', { name: 'Lançar receita' }).click();
  await expect(gaveta.getByText('Confirme que é outro dinheiro, ou cancele.')).toBeVisible();
  await gaveta.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('row', { name: /Caixa do dia lançado à mão/ })).toHaveCount(0);
});

test('Pendências: uma lista só (sem categoria e/ou sem pagador), corrigida na MESMA despesa pelo modal', async ({ page }) => {
  const resumo = await (await page.request.get(`${API}/resumo`)).json();
  const total = resumo.pendencias.total as number;
  expect(total).toBeGreaterThan(0);
  await page.goto(`${DEMO}/admin/financeiro?aba=pendencias`);
  // A aba soma as despesas a completar e o que o extrato pede (21/12); a lista de baixo é só das despesas.
  const banco = (await (await page.request.get(`${API}/pendencias/banco`)).json()).total as number;
  await expect(aba(page, /^Pendências/)).toHaveText(`Pendências${total + banco}`);
  const lista = listaPendencias(page);
  for (const coluna of ['Descrição', 'Data', 'Valor', 'Categoria', 'Pagador']) await expect(lista.getByRole('columnheader', { name: coluna })).toBeVisible();
  // Sem os filtros antigos, sem "+1", sem botão Classificar.
  await expect(page.getByRole('group', { name: 'Filtrar a revisão' })).toHaveCount(0);
  await expect(lista.getByRole('button', { name: 'Classificar' })).toHaveCount(0);
  await expect(lista.getByRole('row')).toHaveCount(total + 1);

  // A primeira linha sem pagador: o modal escolhe a categoria (se faltar) e o pagador; salva na mesma despesa.
  const antes = await (await page.request.get(`${API}/pendencias`)).json();
  const alvo = antes.itens.find((i: { falta: string[] }) => i.falta.includes('pagador'));
  await lista.getByRole('row', { name: new RegExp(alvo.descricao.slice(0, 12)) }).first().click();
  const modal = page.getByRole('dialog', { name: alvo.descricao });
  if (alvo.falta.includes('categoria')) await modal.getByLabel('Categoria').selectOption({ label: 'Operacional' });
  const { padrao_id } = await (await page.request.get(`${API}/contas-pagadoras`)).json();
  await modal.getByLabel('Pagador').selectOption(padrao_id);
  await expect(modal.getByLabel('Responsável')).toBeVisible();      // ajustável, mas não é pendência
  await modal.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Pendência resolvida.')).toBeVisible();
  await expect(lista.getByRole('row')).toHaveCount(total);
  const depois = await (await page.request.get(`${API}/despesas/${alvo.despesa_id}`)).json();
  expect(depois.id).toBe(alvo.despesa_id);

  // Sem o aviso de documentos e sem os links secundários na lista (as ferramentas seguem por endereço).
  await expect(page.getByText(/não vir(ou|aram) lançamento/)).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Conferências' })).toHaveCount(0);
  for (const nome of ['Banco', 'Stone e recebíveis', 'Acertos Âmbar × Roll', 'Documentos da Júlia']) await expect(page.getByRole('button', { name: nome, exact: true })).toHaveCount(0);
  await page.goto(`${DEMO}/admin/financeiro?aba=pendencias&vista=stone`);
  await expect(page.getByText('Líquido estimado', { exact: true })).toBeVisible();
  await page.goto(`${DEMO}/admin/financeiro?aba=pendencias&vista=revisao`);
  await expect(page.getByRole('heading', { name: /Documentos do grupo/ })).toBeVisible();
  expect((await page.request.get(`${API}/acertos`)).status()).toBe(403);
});

test('Repasses do Conjunto e contas pagadoras: só o Proprietário', async ({ page }) => {
  await entrarDemo(page, 'admin');
  // Endereço antigo dos Acertos cai em Repasses.
  await page.goto(`${DEMO}/admin/financeiro?aba=pendencias&vista=acertos`);
  await expect(aba(page, /^Repasses/)).toHaveAttribute('aria-selected', 'true');
  // 17/11: Repasses é a última aba.
  const abas = page.getByRole('tablist', { name: 'Seções' }).getByRole('tab');
  for (const [i, nome] of [/^Movimentações/, /^Contas a pagar/, /^Contas recorrentes/, /^Pendências/, /^Repasses/].entries()) await expect(abas.nth(i)).toHaveText(nome);
  // 0053 (08/12): três empresas (ÂMBAR, ROLL, ÂMBARXROLL) com bruto, pago e saldo líquido; valores prontos do backend
  // (GET /entre-empresas/saldos, que a demonstração devolve zerado: a resposta vem daqui).
  const item = (descricao: string, empresa: 'ambar' | 'roll' | null, valor: string, a_receber: string, pendencia: string | null = null) => ({
    descricao, categoria: 'operacional', valor_original: valor, pagador_empresa: empresa, pagador_conta: null, pagador_natureza: 'empresarial',
    responsavel: 'conjunto', percentual_ressarcimento: a_receber === '0.00' ? '0' : '0.5', valor_a_receber: a_receber,
    devedor: empresa === 'ambar' ? 'roll' : empresa === 'roll' ? 'ambar' : null, pendencia, origem: 'lancamento',
    data_pagamento: '2026-11-20', despesa_id: `d-${descricao}`, pagamento_id: `p-${descricao}`,
  });
  const gas = item('Gás do mês', 'ambar', '300.00', '150.00');
  const soAmbar = { ...item('Material só da ÂMBAR', 'ambar', '10.00', '0.00'), responsavel: 'ambar' };
  const semPagador = item('Compra sem pagador', null, '80.00', '0.00', 'sem_pagador');
  const pendencias = { sem_pagador: { quantidade: 1, valor: '80.00', itens: [semPagador] }, antes_da_divisao: { quantidade: 0, valor: '0', itens: [] } };
  const emp = (a_receber_bruto: string, a_pagar_bruto: string, recebido: string, pago: string, saldo_liquido: string) => ({ a_receber_bruto, a_pagar_bruto, recebido, pago, saldo_liquido, despesas_pagas: '0.00' });
  const sentido = (devedor: string, credor: string, bruto: string, pago: string) => ({ devedor, credor, automatico: bruto, ajustes: '0.00', bruto, pago });
  await page.route('**/admin/api/financeiro/entre-empresas/saldos**', (rota) => rota.fulfill({ json: {
    de: null, ate: null, rateio: { ambar: '50', roll: '50', configurado: true }, inicio_divisao: '2026-10-26',
    empresas: { ambar: emp('350.00', '0.00', '50.00', '0.00', '300.00'), roll: emp('0.00', '150.00', '0.00', '50.00', '-100.00'), ambarxroll: emp('0.00', '200.00', '0.00', '0.00', '-200.00') },
    pares: [
      { empresas: ['ambar', 'roll'], devedor: 'roll', credor: 'ambar', saldo: '100.00', sentidos: [sentido('roll', 'ambar', '150.00', '50.00'), sentido('ambar', 'roll', '0.00', '0.00')] },
      { empresas: ['ambar', 'ambarxroll'], devedor: 'ambarxroll', credor: 'ambar', saldo: '200.00', sentidos: [sentido('ambar', 'ambarxroll', '0.00', '0.00'), sentido('ambarxroll', 'ambar', '200.00', '0.00')] },
      { empresas: ['roll', 'ambarxroll'], devedor: null, credor: null, saldo: '0.00', sentidos: [sentido('roll', 'ambarxroll', '0.00', '0.00'), sentido('ambarxroll', 'roll', '0.00', '0.00')] },
    ],
    lancamentos: [{ id: 'l1', tipo: 'pagamento', devedor: 'roll', credor: 'ambar', valor: '50.00', data: '2026-11-25', descricao: 'Pix parcial', pagamento_id: null, conta_origem: null, conta_destino: null, arquivo_id: null, criado_por: 'demo', criado_em: '2026-11-25T12:00:00Z', cancelado_em: null, cancelado_motivo: null }],
    acertos_antigos: [], substituidos: [], pendencias,
    aportes: [{ id: 'a1', data: '2026-11-28', valor: '200.00', descricao: 'Capital de giro', origem_tipo: 'empresa', origem_empresa: 'ambar', origem_nome: 'ambar', origem_conta: null, destino_empresa: 'ambarxroll', destino_conta: null, reembolsavel: true, vencimento: null, devolvido: '0.00', saldo: '200.00', situacao: 'a_devolver', arquivo_id: null, criado_por: 'demo', criado_em: '2026-11-28T12:00:00Z', cancelado_em: null, cancelado_motivo: null, devolucoes: [] }],
    calculo: { disponivel: true, de: null, ate: null, rateio: { ambar: '0.5', roll: '0.5', configurado: true }, inicio_divisao: '2026-10-26',
      empresas: { ambar: { a_receber: '150.00', pago: '310.00', quantidade: 2, itens: [gas, soAmbar] }, roll: { a_receber: '0.00', pago: '0.00', quantidade: 0, itens: [] }, ambarxroll: { a_receber: '0.00', pago: '0.00', quantidade: 0, itens: [] } },
      total_a_receber: '150.00', saldo: { devedor: 'roll', credor: 'ambar', valor: '150.00' }, pagamentos: 2, pendencias },
  } }));
  // Todos os aportes do período (para o total desembolsado): o reembolsável (a1) e um que não gera valor a receber.
  await page.route('**/admin/api/financeiro/aportes**', (rota) => rota.fulfill({ json: { itens: [
    { id: 'a1', data: '2026-11-28', valor: '200.00', descricao: 'Capital de giro', origem_tipo: 'empresa', origem_empresa: 'ambar', destino_empresa: 'ambarxroll', reembolsavel: true, devolvido: '0.00', cancelado_em: null, devolucoes: [] },
    { id: 'a2', data: '2026-11-29', valor: '50.00', descricao: 'Ajuda sem volta', origem_tipo: 'empresa', origem_empresa: 'ambar', destino_empresa: 'roll', reembolsavel: false, devolvido: '0.00', cancelado_em: null, devolucoes: [] },
  ], totais: { aportado: '250.00', reembolsavel: '200.00', devolvido: '0.00', a_devolver: '200.00' } } }));
  await page.reload();
  // Layout de 17/11 (08/12, pedido do dono): três cartões "a receber", Ver cálculo e só os dois botões novos.
  for (const [nome, valor] of [['ÂMBAR', 'R$ 300,00'], ['ROLL', 'R$ 0,00']]) {
    await expect(page.getByRole('heading', { name: `${nome} a receber`, exact: true })).toBeVisible();
    await expect(page.locator('.fin-repasses .cartao').filter({ hasText: `${nome} a receber` }).first()).toContainText(valor);
  }
  // ÂMBARXROLL zerado: o cartão some. Sem a frase "Compensando os dois lados".
  await expect(page.getByRole('heading', { name: 'ÂMBARXROLL a receber', exact: true })).toHaveCount(0);
  await expect(page.getByText(/Compensando os dois lados/)).toHaveCount(0);
  for (const sumiu of ['Saldos entre empresas', 'Pagamentos e ajustes de repasse']) await expect(page.getByRole('table', { name: sumiu })).toHaveCount(0);
  await expect(page.getByText('Para decidir')).toHaveCount(0);
  await expect(aba(page, /^Valores a receber/)).toHaveCount(0);
  // Sem pagador identificado: fica para conferir, fora do cálculo (nunca um saldo inventado).
  await expect(page.getByRole('heading', { name: /Sem pagador identificado/ })).toBeVisible();
  // Ajuste manual já vem ROLL → ÂMBARXROLL (vendas recebidas pela ROLL que eram da ÂMBARXROLL).
  await page.getByRole('button', { name: 'Ajuste manual' }).click();
  const ajuste = page.getByRole('dialog');
  await expect(ajuste).toBeVisible();
  await ajuste.getByRole('button', { name: 'Fechar' }).click();
  await expect(ajuste).toBeHidden();
  await expect(page.getByRole('button', { name: 'Registrar pagamento' })).toBeVisible();
  // Cálculo: UMA tabela em ordem de data — despesa (50%), pagamento recebido (abate), aporte (100%) — e o total = cartão.
  await page.getByRole('button', { name: 'Ver cálculo' }).first().click();
  const calculo = page.getByRole('dialog', { name: /Cálculo · ÂMBAR a receber/ });
  await expect(calculo.getByRole('table')).toHaveCount(1);
  const tabela = calculo.getByRole('table', { name: 'Cálculo do que ÂMBAR tem a receber' });
  const linhas = tabela.locator('tbody tr');
  await expect(linhas).toHaveCount(3);
  await expect(linhas.nth(0)).toContainText('Gás do mês');
  await expect(linhas.nth(0)).toContainText('50%');
  await expect(linhas.nth(1)).toContainText('Pagamento recebido');
  await expect(linhas.nth(1)).toContainText('− R$ 50,00');
  await expect(linhas.nth(2)).toContainText('Aporte');
  await expect(linhas.nth(2)).toContainText('100%');
  await expect(tabela).not.toContainText('Material só da ÂMBAR'); // R$ 0,00 a receber: fora da lista
  // 0056: totais num bloco compacto acima da tabela (desembolsado separado do a receber; os principais em negrito).
  const totais = calculo.locator('.fin-calculo-totais');
  const valorDe = (rotulo: string) => totais.locator('dt', { hasText: rotulo }).locator('xpath=following-sibling::dd[1]');
  await expect(valorDe('Despesas pagas')).toHaveText('R$ 310,00');
  await expect(valorDe('Aportes realizados')).toHaveText('R$ 250,00');
  await expect(valorDe('Total desembolsado')).toHaveText('R$ 560,00');
  await expect(valorDe('Total a receber')).toHaveText('R$ 300,00');
  await expect(totais.locator('strong')).toHaveCount(4);
  // Por padrão só o que mexe no valor; a opção discreta mostra também os pagamentos de R$ 0,00 a receber.
  await expect(calculo.getByText('1 pagamento sem valor a receber fora da lista.')).toBeVisible();
  await calculo.getByRole('button', { name: 'Mostrar todos os pagamentos' }).click();
  await expect(tabela).toContainText('Material só da ÂMBAR');
  await expect(linhas).toHaveCount(4);
  await expect(valorDe('Total a receber')).toHaveText('R$ 300,00');
  await calculo.getByRole('button', { name: 'Mostrar só o que entra no valor' }).click();
  await expect(linhas).toHaveCount(3);
  await calculo.getByRole('button', { name: 'Fechar' }).click();
  await expect(calculo).toBeHidden();
  // Endereço antigo da aba Valores a receber cai em Repasses.
  await page.goto(`${DEMO}/admin/financeiro?aba=a-receber`);
  await expect(aba(page, /^Repasses/)).toHaveAttribute('aria-selected', 'true');

  await page.goto(`${DEMO}/admin/configuracoes?secao=financeiro&cadastro=contas`);
  // Três grupos (17/11: ÂMBAR, ROLL e ÂMBARXROLL), cada um com os seus pagadores; a empresa conjunta (Stone) é a padrão.
  for (const g of [/^ÂMBAR ·/, /^ROLL ·/, /^ÂMBARXROLL$/]) await expect(page.getByRole('heading', { name: g })).toBeVisible();
  const conjunto = page.getByRole('table', { name: 'Pagadores do grupo ÂMBARXROLL' });
  await expect(conjunto.getByRole('row', { name: /ÂmbarRoll — Empresa/ })).toContainText('padrão');
  await expect(page.getByRole('table', { name: 'Pagadores do grupo ÂMBAR' }).getByRole('row', { name: /Giardini — Antiga/ })).toContainText('Santander');
  await expect(page.locator('.config-cadastros')).not.toContainText(/\d{3}\.\d{3}\.\d{3}-\d{2}/); // CPF nunca inteiro
  await expect(page.getByLabel('Responsável padrão das despesas novas')).toHaveValue('conjunto');
  // "Conta inativa" marcada numa edição desfeita não passa para a conta nova (travava a opção de conta padrão).
  await page.getByRole('table', { name: 'Pagadores do grupo ÂMBAR' }).getByRole('row', { name: /Giardini — Antiga/ }).click();
  await page.getByRole('dialog').getByLabel(/^Conta inativa/).check();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Nova conta' }).click();
  const form = page.getByRole('dialog', { name: 'Nova conta' });
  await expect(form.getByLabel('Grupo').locator('option')).toHaveText(['ÂMBAR', 'ROLL', 'ÂMBARXROLL (conta conjunta)']);
  await expect(form.getByLabel('Tipo de conta')).toHaveValue('pessoal');
  await form.getByLabel('Grupo').selectOption('conjunta');
  await expect(form.getByLabel('Tipo de conta')).toHaveValue('empresarial');
  await expect(form.getByLabel('Tipo de conta')).toBeDisabled();
  await expect(form.getByLabel('Conta padrão de novos pagamentos')).toBeEnabled();
  await form.getByRole('button', { name: 'Cancelar' }).click();

  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/configuracoes?secao=financeiro`);
  await expect(page.getByRole('group', { name: 'Cadastros do Financeiro' }).getByRole('button', { name: 'Contas e pagadores' })).toHaveCount(0);
  expect((await page.request.get(`${API}/contas-pagadoras/cadastro`)).status()).toBe(403);
});

test('Aportes (só Proprietário) no lugar de Entre contas, e produtos do Rapidex', async ({ page }) => {
  await entrarDemo(page, 'admin');
  const ap = (id: string, data: string, valor: string, origem: string, reembolsavel: boolean, extra: Record<string, unknown> = {}) => ({
    id, data, valor, descricao: `Aporte ${id}`, origem_tipo: 'empresa', origem_empresa: origem, origem_nome: origem, origem_conta: null,
    destino_empresa: 'ambarxroll', destino_conta: null, reembolsavel, vencimento: null, devolvido: '0.00', saldo: valor, situacao: 'a_devolver',
    arquivo_id: null, criado_por: 'demo', criado_em: `${data}T12:00:00Z`, cancelado_em: null, cancelado_motivo: null, devolucoes: [], ...extra,
  });
  await page.route('**/admin/api/financeiro/aportes**', (rota) => rota.fulfill({ json: {
    itens: [ap('a1', '2026-12-07', '2262.77', 'ambar', true, { arquivo_id: 'arq1' }), ap('a2', '2026-12-08', '100.00', 'roll', false),
      ap('a3', '2026-12-06', '9.00', 'roll', true, { cancelado_em: '2026-12-07T10:00:00Z' })],
    totais: { aportado: '2362.77', reembolsavel: '2262.77', devolvido: '0.00', a_devolver: '2262.77' } } }));
  await page.goto(`${DEMO}/admin/financeiro?vista=entre`);
  await expect(visao(page).getByRole('button')).toHaveText(['Receitas', 'Despesas', 'Aportes']);
  await expect(visao(page).getByRole('button', { name: 'Aportes' })).toHaveAttribute('aria-pressed', 'true');
  const tabela = page.getByRole('table', { name: 'Aportes do período' });
  await expect(tabela.getByRole('columnheader')).toContainText(['Data', 'Descrição', 'Valor', 'Empresa pagadora', 'Empresa destinatária', 'Gera ressarcimento', 'Comprovante']);
  // Cancelado não aparece; o mais recente primeiro.
  await expect(tabela.locator('tbody tr')).toHaveCount(2);
  await expect(tabela.locator('tbody tr').nth(0)).toContainText('ROLL');
  await expect(tabela.locator('tbody tr').nth(0)).toContainText('Não');
  await expect(tabela.locator('tbody tr').nth(1)).toContainText('R$ 2.262,77');
  await expect(tabela.locator('tbody tr').nth(1)).toContainText('Sim');
  await expect(tabela.locator('tbody tr').nth(1).getByRole('button', { name: 'comprovante' })).toBeVisible();
  // Editar abre o formulário preenchido.
  await tabela.getByRole('button', { name: 'Editar Aporte a1' }).click();
  const editar = page.getByRole('dialog', { name: 'Editar aporte' });
  await expect(editar.getByLabel('Valor', { exact: true })).toHaveValue(/2\.262,77/);
  await expect(editar.getByLabel('Descrição', { exact: true })).toHaveValue('Aporte a1');
  await editar.getByRole('button', { name: 'Fechar' }).click();
  await expect(editar).toBeHidden();
  await tabela.getByRole('button', { name: 'Ações para Aporte a2' }).click();
  await expect(page.getByRole('menuitem', { name: 'Cancelar aporte' })).toBeVisible();
  await page.keyboard.press('Escape');
  // O cartão do Rapidex (titular e conta) foi para Configurações → Contas e pagadores.
  await page.goto(`${DEMO}/admin/configuracoes?secao=financeiro&cadastro=contas`);
  await expect(page.getByRole('heading', { name: 'Rapidex (delivery)' })).toBeVisible();
  await expect(page.getByLabel('Titular da receita')).toHaveValue('');
  await page.goto(`${DEMO}/admin/financeiro`);
  // Aporte: só empresas (sem sócio), com "Gera valor a receber?".
  await page.getByRole('button', { name: 'Novo aporte' }).click();
  const aporte = page.getByRole('dialog', { name: 'Aporte' });
  for (const campo of ['Empresa de origem', 'Empresa de destino', 'Valor', 'Data', 'Descrição']) await expect(aporte.getByLabel(campo, { exact: true })).toBeVisible();
  await expect(aporte.getByRole('group', { name: 'Gera valor a receber?' }).getByRole('button')).toHaveText(['Sim', 'Não']);
  await expect(aporte.getByText(/sócio/i)).toHaveCount(0);
  await aporte.getByRole('button', { name: 'Fechar' }).click();
  await expect(aporte).toBeHidden();
  await visao(page).getByRole('button', { name: 'Receitas' }).click();
  await page.getByRole('button', { name: 'Produtos do Rapidex' }).click();
  await expect(page.getByRole('dialog', { name: 'Produtos vendidos no Rapidex' })).toContainText('Nenhum pedido faturado');
});

test('Pendências no celular: lista compacta e modal sem rolagem horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${DEMO}/admin/financeiro?aba=pendencias`);
  const lista = listaPendencias(page);
  await expect(lista).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await lista.getByRole('row').nth(1).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('Relatórios: os três principais primeiro, fechamento e vendas num grupo discreto, sem cadastros', async ({ page }) => {
  await page.goto(`${DEMO}/admin/financeiro?aba=relatorios`);
  const nav = page.getByRole('navigation', { name: 'Relatórios' });
  await expect(nav.getByRole('list', { name: 'Principais' }).getByRole('button')).toHaveText(['Resultado do mês', 'Despesas por categoria', 'Evolução financeira']);
  await expect(nav.getByRole('list', { name: 'Mais relatórios' }).getByRole('button')).toHaveText(['Fechamento do mês', 'Vendas (Eyemobile)']);
  await expect(nav.getByRole('button', { name: /Categorias|Fornecedores/ })).toHaveCount(0);
  await expect(page.getByText(/Resultado gerencial ·/)).toBeVisible();
  await nav.getByRole('button', { name: 'Despesas por categoria' }).click();
  await expect(page.getByRole('heading', { name: /Despesas por categoria ·/ })).toBeVisible();
  // 0078/19-12: grupos (Pessoal, Estoque, Fixo…) fechados; a seta abre as categorias com valores.
  const grupos = page.getByRole('list', { name: 'Despesas por grupo' });
  await expect(grupos.locator('.grupo-despesas')).not.toHaveCount(0);
  for (const n of await grupos.locator('.grupo-despesas__nome').allTextContents()) expect(['Pessoal', 'Estoque', 'Fixo', 'Operacional', 'Marketing', 'Investimentos', 'Financeiro', 'Fora do resultado', 'Sem categoria']).toContain(n);
  await grupos.locator('button.grupo-despesas__botao').first().click();
  await expect(grupos.locator('.grupo-despesas__itens li').first()).toContainText('R$');
  await nav.getByRole('button', { name: 'Evolução financeira' }).click();
  await expect(page.getByRole('heading', { name: 'Evolução mensal' })).toBeVisible();
});

test('Vendas: por dia, semana e mês, com o recebido por meio', async ({ page }) => {
  await page.goto(`${DEMO}/admin/financeiro?aba=relatorios&relatorio=vendas`);
  await expect(page.getByRole('table', { name: 'Vendas por período', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recebido por meio' })).toBeVisible();
  // Faturamento PDV (igual à Eyemobile) e receita líquida (sem a taxa de serviço): dois números, dois nomes.
  const totais = page.getByRole('region', { name: 'Totais do período' });
  for (const k of ['Faturamento PDV', 'Receita líquida', 'Ticket médio presencial', 'Taxa de serviço']) await expect(totais.getByText(k, { exact: true })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Faturamento PDV' })).toBeVisible();
  await expect(page.getByText(/Conferido com a Eyemobile/)).toBeVisible();
  await page.getByRole('group', { name: 'Agrupar por' }).getByRole('button', { name: 'Mês' }).click();
  await expect(page.getByRole('columnheader', { name: 'Mês' })).toBeVisible();
});

test('Resultado: participação da Roll só para o Proprietário (simulação)', async ({ page }) => {
  await entrarDemo(page, 'admin');
  await page.goto(`${DEMO}/admin/financeiro?aba=relatorios`);
  await expect(page.getByText('Participação da Roll — simulação')).toBeVisible();
  await expect(page.getByRole('table', { name: /Simulação da participação/ })).toBeVisible();

  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/financeiro?aba=relatorios`);
  await expect(page.getByText(/Resultado gerencial ·/)).toBeVisible();
  await expect(page.getByText(/Participação da Roll/)).toHaveCount(0);
  const mes = new Date().toISOString().slice(0, 7);
  expect((await page.request.get(`${DEMO}/admin/api/financeiro/apuracoes/${mes}/participacao`)).status()).toBe(403);
});

test('Recorrentes em aba própria (link antigo também); taxas contratadas em Stone e recebíveis, com nova vigência', async ({ page }) => {
  await page.goto(`${DEMO}/admin/financeiro?aba=contas&situacao=recorrentes`);
  await expect(aba(page, /^Contas recorrentes/)).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Aluguel da loja')).toBeVisible();
  await aba(page, /^Contas a pagar/).click();
  await expect(page.getByRole('table', { name: 'Contas a pagar' })).toBeVisible();

  await page.goto(`${DEMO}/admin/financeiro?aba=pendencias&vista=stone`);
  await expect(page.getByText('Vendido (Eyemobile)')).toBeVisible();
  await page.getByRole('button', { name: 'Taxas contratadas' }).click();
  const taxas = page.getByRole('table', { name: 'Taxas por meio de pagamento' });
  await expect(taxas.getByText('Em vigor').first()).toBeVisible();
  await page.getByRole('button', { name: 'Registrar taxa' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Registrar taxa' });
  await gaveta.getByLabel('Meio').selectOption('pix');
  await gaveta.getByLabel('Taxa (%)').fill('0,79');
  await gaveta.getByRole('button', { name: 'Registrar' }).click();
  await expect(gaveta).toHaveCount(0);
  await expect(taxas.getByText('0,79%')).toBeVisible();
});

test('Contas bancárias (Configurações): integração, dias cobertos e histórico; sem conciliação em aba própria', async ({ page }) => {
  await page.goto(`${DEMO}/admin/configuracoes?secao=contas-bancarias`);
  const contas = page.getByRole('list', { name: 'Contas bancárias' });
  await expect(contas).toContainText('Extrato por arquivo');
  await expect(contas).toContainText('Dias cobertos');
  await expect(contas).toContainText('Nenhum dia coberto');                    // a conta reserva, sem extrato
  await expect(page.getByRole('list', { name: 'Histórico de sincronizações' })).toContainText('arquivo OFX');
  await page.getByRole('button', { name: 'Extrato', exact: true }).click();
  await expect(page).toHaveURL(/parte=extrato/);
  await expect(page.getByRole('table', { name: 'Movimentações bancárias' })).toBeVisible();
  await page.goto(`${DEMO}/admin/financeiro`);
  await expect(page.getByRole('tab', { name: /Concilia|Banco/ })).toHaveCount(0);
});

test('Pendências: saída sem lançamento vincula ao pagamento já lançado e some da lista; duplicidades na mesma tela', async ({ page }) => {
  // A demonstração não tem par duplicado: a resposta real do backend da demonstração ganha um, só neste teste.
  const par = { automatica_id: '00000000-0000-4000-8000-000000000001', automatica: 'Frete da compra', automatica_origem: 'julia', automatica_pago_em: '2026-12-13', automatica_comprovante: true, manual_id: '00000000-0000-4000-8000-000000000002', manual: 'Frete', manual_pago_em: '2026-12-13', manual_comprovante: false, manual_versao: 1, valor: '95.09', manual_lancada_em: '2026-12-13T23:57:00Z', motivo: 'mesmo_comprovante', nivel: 'forte' };
  await page.route('**/financeiro/pendencias/banco*', async (rota) => {
    const r = await rota.fetch();
    const j = await r.json();
    await rota.fulfill({ response: r, json: { ...j, duplicidades: [par], total: j.total + 1 } });
  });
  let descarte: unknown = null;
  await page.route('**/financeiro/duplicidades/descartar*', (rota) => { descarte = rota.request().postDataJSON(); return rota.fulfill({ status: 204 }); });
  await page.goto(`${DEMO}/admin/financeiro?aba=pendencias`);
  const pares = page.getByRole('list', { name: 'Pares possivelmente duplicados' });
  await expect(pares).toContainText('Forte: mesmo comprovante');
  await expect(page.getByRole('button', { name: 'Cancelar a lançada à mão' })).toHaveCount(0);   // só o Proprietário
  await pares.getByRole('button', { name: 'Não é duplicidade' }).click();
  await page.getByRole('dialog').getByRole('textbox').fill('São dois fretes');
  await page.getByRole('dialog').getByRole('button', { name: 'Manter as duas' }).click();
  await expect.poll(() => descarte).toEqual({ despesa_id: par.manual_id, par_id: par.automatica_id, motivo: 'São dois fretes' });

  const lista = page.getByRole('list', { name: 'Pendências do extrato' });
  const papelaria = lista.getByRole('listitem').filter({ hasText: 'PAPELARIA CENTRAL' });
  await expect(papelaria).toContainText('Saída sem lançamento');
  await papelaria.getByRole('button', { name: 'Resolver' }).click();
  const gaveta = page.getByRole('dialog', { name: /Saída de R\$\s?127,50/ });
  await gaveta.getByRole('button', { name: 'Classificar' }).click();
  await expect(gaveta.getByText('Aporte de sócio')).toHaveCount(0);                              // saída como aporte: só o Proprietário
  await gaveta.getByRole('button', { name: 'Já lançada' }).click();
  await gaveta.getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Confirmar decisão' }).click();
  await expect(page.getByText('Saída vinculada ao pagamento.')).toBeVisible();
  await expect(papelaria).toHaveCount(0);
});

test('B2: o mesmo arquivo não prova duas despesas; a Nova despesa avisa ao anexar um arquivo já enviado', async ({ page }) => {
  const RAIZ = `${DEMO}/admin/api`;
  const arquivo = { name: 'pix-b2-repetido.png', mimeType: 'image/png', buffer: Buffer.from('comprovante B2 da demonstração') };
  const subir = async () => (await page.request.post(`${RAIZ}/arquivos`, { headers: { 'X-Painel': '1', Origin: DEMO, 'Sec-Fetch-Site': 'same-origin' }, multipart: { arquivo, tipo: 'comprovante' } })).json();
  const primeiro = await subir();
  expect(primeiro.ja_existia).toBe(false);
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
  const despesa = (n: number) => ({ descricao: `Material de limpeza B2 ${n}`, valor: '42.00', competencia: hoje, categoria: 'operacional', arquivo_id: primeiro.id, pagamento: { pago_em: hoje, forma: 'pix' } });
  const json = { 'X-Painel': '1', 'Content-Type': 'application/json', Origin: DEMO };
  expect((await page.request.post(`${RAIZ}/financeiro/despesas`, { headers: json, data: despesa(1) })).status()).toBe(201);
  const segunda = await page.request.post(`${RAIZ}/financeiro/despesas`, { headers: json, data: despesa(2) });
  expect(segunda.status()).toBe(409);
  expect((await segunda.json()).codigo).toBe('arquivo_ja_registrado');

  // No painel: anexar o mesmo arquivo mostra o aviso antes de lançar.
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Nova despesa' });
  await gaveta.getByRole('button', { name: 'Fornecedor e comprovante' }).click();
  await gaveta.locator('input[type="file"]').setInputFiles(arquivo);
  await expect(gaveta.getByText(/Este arquivo já tinha sido enviado/)).toBeVisible();
});

test('Fornecedores em Configurações: busca no cadastro, recusa o repetido e a Nova despesa escolhe do cadastro', async ({ page }) => {
  await page.goto(`${DEMO}/admin/configuracoes?secao=financeiro&cadastro=fornecedores`);
  const tabela = page.getByRole('table', { name: 'Fornecedores' });
  await expect(tabela.getByRole('row').nth(1)).toBeVisible();
  const primeiro = (await tabela.getByRole('row').nth(1).locator('.principal-celula').textContent())!.trim();

  // o mesmo nome de novo: o backend devolve 409 fornecedor_existente e o painel oferece o existente
  await page.getByRole('button', { name: 'Novo fornecedor' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Novo fornecedor' });
  await gaveta.getByLabel('Nome').fill(primeiro);
  await gaveta.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(gaveta.getByRole('button', { name: 'Abrir o existente' })).toBeVisible();
  await gaveta.getByRole('button', { name: 'Fechar' }).click();

  // Nova despesa: o fornecedor vem da busca (vai o id), não de um texto livre
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  const nova = page.getByRole('dialog', { name: 'Nova despesa' });
  await nova.getByRole('button', { name: 'Fornecedor e comprovante' }).click();
  await nova.getByRole('combobox', { name: 'Fornecedor' }).fill(primeiro.slice(0, 4));
  await expect(nova.getByRole('option', { name: new RegExp(primeiro.slice(0, 4)) }).first()).toBeVisible();
});

test('Configurações → Financeiro: Categorias e Fornecedores ali dentro, com atalhos para o que ficou no Financeiro', async ({ page }) => {
  await page.goto(`${DEMO}/admin/configuracoes?secao=financeiro`);
  const cadastros = page.getByRole('group', { name: 'Cadastros do Financeiro' });
  await expect(cadastros.getByRole('button', { name: 'Categorias' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('list', { name: 'Categorias ativas' })).toBeVisible();
  await cadastros.getByRole('button', { name: 'Fornecedores' }).click();
  await expect(page.getByRole('table', { name: 'Fornecedores' })).toBeVisible();
  await page.getByRole('link', { name: /Contas recorrentes/ }).click();
  await expect(aba(page, /^Contas recorrentes/)).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Aluguel da loja')).toBeVisible();
});

test('Parcelar compra (tablet 3x paga de uma vez): só a parcela paga hoje sai em Despesas; as outras viram contas', async ({ page }) => {
  const nome = `Tablet 3x ${Date.now()}`;
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Nova despesa' });
  await gaveta.getByLabel('Descrição').fill(nome);
  await gaveta.getByLabel('Valor').fill('300,00');
  await gaveta.getByLabel('Categoria').selectOption({ label: 'Operacional' });
  await gaveta.getByRole('group', { name: 'Situação do pagamento' }).getByRole('button', { name: 'Já foi paga' }).click();
  await gaveta.getByLabel('Forma de pagamento').selectOption('cartao');
  await gaveta.getByRole('button', { name: 'Lançar despesa' }).click();
  await expect(gaveta).toHaveCount(0);

  const detalhe = page.getByRole('dialog', { name: nome });
  await detalhe.getByRole('button', { name: 'Parcelar compra' }).click();
  await expect(detalhe.getByRole('spinbutton', { name: 'Parcelas' })).toHaveValue('3');   // "3x" da descrição
  await detalhe.getByLabel('1º vencimento').fill(hoje);
  const parcelas = detalhe.getByRole('list', { name: 'Plano das parcelas' }).getByRole('listitem');
  await expect(parcelas).toHaveCount(3);
  await parcelas.first().getByLabel('já paga').check();
  await expect(detalhe).toContainText('Saída registrada agora: R$ 100,00');
  await detalhe.getByRole('button', { name: 'Parcelar em 3x' }).click();
  await expect(detalhe.getByText('Parcelas (3)')).toBeVisible();
  await fecharDetalhe(page, nome);

  await page.getByLabel('Buscar movimentação').fill(nome);
  const linhas = despesas(page).getByRole('row', { name: new RegExp(nome) });
  await expect(linhas).toHaveCount(1);                  // a parcela paga, não os R$ 300 nem o pagamento estornado
  await expect(linhas).toContainText('R$ 100,00');

  await aba(page, /^Contas a pagar/).click();
  await page.getByLabel('Buscar conta a pagar').fill(nome);
  // Tabela única (0056): a parcela paga (Paga) e as duas em aberto.
  const contas = page.getByRole('table').getByRole('row', { name: new RegExp(nome) });
  await expect(contas).toHaveCount(3);
  await expect(contas.filter({ hasText: /Paga(?!r)/ })).toHaveCount(1);
});

test('Agrupamentos dentro de Despesas: uma linha consolidada que expande, sem somar de novo, e desfazer não apaga (17/11)', async ({ page }) => {
  const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, ' ');
  const resposta = page.waitForResponse((r) => r.url().includes('/financeiro/lancamentos') && r.url().includes('grupo=despesas') && !r.url().includes('busca='));
  await page.goto(`${DEMO}/admin/financeiro`);
  const lista = await (await resposta).json() as { itens: { tipo: string; id: string; despesa_id: string; descricao: string; valor: string }[] };
  // Duas despesas com UM pagamento cada no período (a demonstração sorteia as compras do mês).
  const porDespesa = new Map<string, typeof lista.itens>();
  for (const l of lista.itens.filter((x) => x.tipo === 'pagamento')) porDespesa.set(l.despesa_id, [...(porDespesa.get(l.despesa_id) ?? []), l]);
  const [p1, p2] = [...porDespesa.values()].filter((v) => v.length === 1).map((v) => v[0]);
  expect(p2).toBeTruthy();
  const soma = Math.round(Number(p1.valor) * 100 + Number(p2.valor) * 100) / 100;
  const totalPago = page.locator('.fin-totais > div', { hasText: 'Total pago' }).locator('strong');
  const quantidade = page.locator('.fin-totais > div', { hasText: 'Pagamentos realizados' }).locator('strong');
  await expect(despesas(page)).toBeVisible();
  const antes = { total: await totalPago.textContent(), qtd: await quantidade.textContent() };

  // O botão discreto abre a seleção de despesas já lançadas (a mesma de antes).
  await page.getByRole('button', { name: 'Agrupar despesas' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Agrupar despesas' });
  await expect(gaveta.getByLabel('Buscar despesa para agrupar')).toBeVisible();
  await gaveta.getByRole('button', { name: 'Criar agrupamento' }).click();
  await expect(gaveta.getByText('Dê um nome ao agrupamento.')).toBeVisible();
  await page.keyboard.press('Escape');

  const titulo = 'Passagens — 3ª semana de teste';
  const criado = await page.request.post(`${API}/agrupamentos`, { headers: { 'X-Painel': '1', 'Content-Type': 'application/json', Origin: DEMO }, data: { titulo, despesas: [p1.despesa_id, p2.despesa_id] } });
  expect(criado.status()).toBe(201);
  const grupo = await criado.json() as { id: string };
  await page.reload();

  // Uma linha só, com nome, quantidade e o total; os totais do topo não mudam (nada é contado duas vezes).
  const linha = despesas(page).getByRole('row', { name: new RegExp(titulo) });
  await expect(linha).toHaveCount(1);
  await expect(linha).toContainText('2 despesas');
  await expect(linha.locator('td[data-col="valor"]')).toHaveText(brl(soma));
  await expect(totalPago).toHaveText(antes.total!);
  await expect(quantidade).toHaveText(antes.qtd!);
  await expect(despesas(page).locator('tr[data-filha]')).toHaveCount(0);

  // Expandir: as despesas do grupo aparecem logo abaixo, com os valores reais e a edição de cada uma.
  await linha.getByRole('button', { name: `Expandir ${titulo}` }).click();
  const filhas = despesas(page).locator('tr[data-filha]');
  await expect(filhas).toHaveCount(2);
  expect((await filhas.locator('td[data-col="valor"]').allTextContents()).map((t) => t.replace(/\s/g, ' ')).sort()).toEqual([brl(Number(p1.valor)), brl(Number(p2.valor))].sort());
  await expect(filhas.first().getByRole('button', { name: /^Editar / })).toBeVisible();
  // As filhas seguem a mãe mesmo depois de ordenar.
  await despesas(page).getByRole('columnheader', { name: 'Valor' }).getByRole('button').click();
  const linhas = despesas(page).locator('tbody tr');
  const i = await linhas.evaluateAll((trs, t) => trs.findIndex((tr) => tr.textContent?.includes(t)), titulo);
  await expect(linhas.nth(i + 1)).toHaveAttribute('data-filha', '');
  await expect(linhas.nth(i + 2)).toHaveAttribute('data-filha', '');
  // A linha da despesa abre o detalhe original.
  await filhas.filter({ hasText: p1.descricao }).first().locator('td[data-col="descricao"]').click();
  await expect(page.getByRole('dialog', { name: p1.descricao })).toBeVisible();
  await page.keyboard.press('Escape');
  await linha.getByRole('button', { name: `Recolher ${titulo}` }).click();
  await expect(filhas).toHaveCount(0);

  // A busca acha o agrupamento pelo nome (já aberto) e o topo continua batendo com a tabela.
  await page.getByLabel('Buscar movimentação').fill('3ª semana de teste');
  await expect(despesas(page).getByRole('row')).toHaveCount(4);   // cabeçalho + grupo + 2 despesas
  await expect(filhas).toHaveCount(2);
  await expect(totalPago).toHaveText(brl(soma));
  await expect(quantidade).toHaveText('2');
  await page.getByLabel('Buscar movimentação').fill('');

  // Desfazer: só o agrupamento sai; as despesas voltam a ser linhas comuns, com os mesmos totais.
  await despesas(page).getByRole('row', { name: new RegExp(titulo) }).getByRole('button', { name: `Ações para ${titulo}` }).click();
  await page.getByRole('menuitem', { name: 'Desfazer agrupamento' }).click();
  await page.getByRole('dialog', { name: 'Desfazer este agrupamento?' }).getByRole('button', { name: 'Desfazer agrupamento' }).click();
  await expect(despesas(page).getByRole('row', { name: new RegExp(titulo) })).toHaveCount(0);
  await expect(totalPago).toHaveText(antes.total!);
  await expect(quantidade).toHaveText(antes.qtd!);
  for (const p of [p1, p2]) expect((await page.request.get(`${API}/despesas/${p.despesa_id}`)).status()).toBe(200);
  expect((await page.request.get(`${API}/agrupamentos/${grupo.id}`)).status()).toBe(404);
});

test('Contas a pagar: sem "valor previsto" na linha nem "Dos quais previstos" no topo (18/11, dono)', async ({ page }) => {
  await page.goto(`${DEMO}/admin/financeiro?aba=contas`);
  const tabela = page.getByRole('table', { name: 'Contas a pagar' });
  await expect(tabela.getByRole('row').nth(1)).toBeVisible();
  await expect(page.getByText('Total a pagar')).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/previst/i);
});

test('Contas a pagar numa tabela só (0056): abertas e pagas juntas, o período de Movimentações pelo vencimento e os quatro totais', async ({ page }) => {
  await page.goto(`${DEMO}/admin/financeiro?aba=contas`);
  await expect(page.getByRole('group', { name: 'Contas pendentes ou pagas' })).toHaveCount(0);
  const tabela = page.getByRole('table', { name: 'Contas a pagar' });
  await expect(tabela.getByRole('row').nth(1)).toBeVisible();
  const totais = page.locator('.fin-totais');
  for (const t of ['Quantidade de contas', 'Total do período', 'Total pago', 'Total a pagar']) await expect(totais).toContainText(t);
  // A mesma tabela traz conta Paga e conta em aberto.
  await expect(tabela.getByRole('row').filter({ hasText: 'Paga' }).first()).toBeVisible();
  await expect(tabela.getByRole('row').filter({ hasText: /A pagar|Vencida|Parcialmente paga/ }).first()).toBeVisible();
  // O mesmo filtro de período de Movimentações, com Personalizado (data inicial e final), aplicado ao vencimento.
  const periodo = page.getByLabel('Período do vencimento');
  await expect(periodo.locator('option')).toHaveText(['Hoje', 'Próximos 7 dias', 'Próximos 30 dias', 'Últimos 7 dias', 'Últimos 30 dias', 'Este mês', 'Mês anterior', 'Todo o período', 'Personalizado']);
  const pedido = page.waitForRequest((r) => /financeiro\/contas-a-pagar\?/.test(r.url()) && new URL(r.url()).searchParams.get('de') === '2020-01-01');
  await periodo.selectOption('personalizado');
  await page.getByLabel('Data inicial').fill('2020-01-01');
  const u = new URL((await pedido).url());
  expect(u.searchParams.get('situacao')).toBe('todas');
  // Busca no servidor (descrição ou fornecedor).
  const busca = page.waitForRequest((r) => /financeiro\/contas-a-pagar\?/.test(r.url()) && new URL(r.url()).searchParams.get('busca') === 'Aluguel');
  await page.getByLabel('Buscar conta a pagar').fill('Aluguel');
  await busca;
});
