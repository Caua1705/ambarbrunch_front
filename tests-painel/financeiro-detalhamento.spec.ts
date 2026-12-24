// Detalhamento por competência (pedido do dono 06/12/2026) na demonstração (backend falso, nada real é lançado): uma
// despesa agrupada com itens — ajustar valores, incluir item, desconto com o motivo, total e saldo recalculados,
// pagamento parcial e confirmação do valor real. Previsto × confirmado da recorrência: provado no backend real
// (tests/test_financeiro_detalhamento_competencia.py).
import { test, expect, type Page } from '@playwright/test';
import { DEMO, entrarDemo } from './apoio';

let erros: string[] = [];
test.beforeEach(async ({ page }) => {
  erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await entrarDemo(page, 'gerente');
});
test.afterEach(() => expect(erros).toEqual([]));

async function novaFolha(page: Page, nome: string) {
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Nova despesa' });
  await gaveta.getByLabel('Descrição', { exact: true }).fill(nome);
  await gaveta.getByLabel('Categoria').selectOption({ label: 'Folha' });
  await gaveta.getByLabel('Adicionar detalhamento').check();
  for (const [n, [pessoa, valor]] of [['Ana', '3.000,00'], ['Bruno', '2.500,00'], ['Carla', '2.221,00']].entries()) {
    if (n > 0) await gaveta.getByRole('button', { name: 'Adicionar item' }).click();
    await gaveta.getByLabel(`Descrição do item ${n + 1}`).fill(pessoa);
    await gaveta.getByLabel(`Valor base de ${pessoa}`).fill(valor);
  }
  await expect(gaveta.getByLabel('Valor', { exact: true })).toHaveValue('7.721,00');
  await gaveta.getByRole('group', { name: 'Situação do pagamento' }).getByRole('button', { name: 'A pagar' }).click();
  // A2 (17/12): conta a pagar exige a competência (o vencimento não serve).
  await gaveta.getByLabel('Data da despesa', { exact: true }).fill('2026-12-01');
  await gaveta.getByRole('button', { name: 'Lançar despesa' }).click();
  await expect(gaveta).toHaveCount(0);
  return page.getByRole('dialog', { name: nome });
}

test('ajustar itens da competência: desconto com motivo, item novo, total e saldo recalculados, pagamento parcial', async ({ page }) => {
  const nome = `Folha teste ${Date.now()}`;
  const detalhe = await novaFolha(page, nome);
  const valores = detalhe.getByRole('region', { name: 'Valores da competência' });
  await expect(valores).toContainText('7.721,00');

  await detalhe.getByRole('button', { name: 'Ajustar itens' }).click();
  const form = detalhe.getByRole('form', { name: 'Ajustar itens' });
  await form.getByLabel('Valor base de Bruno').fill('2.400,00');
  await form.locator('.fin-item').filter({ has: page.getByLabel('Valor base de Ana') }).getByRole('button', { name: 'Desconto' }).click();
  await form.getByLabel('Valor do desconto de Ana').fill('100,00');
  // Sem o motivo: recusado antes de ir ao backend.
  await form.getByRole('button', { name: 'Salvar ajustes' }).click();
  await expect(form.getByText('Ana: informe o motivo de cada acréscimo e desconto.')).toBeVisible();
  await form.getByLabel('Motivo do desconto de Ana').fill('Falta em 02/12');
  await form.getByRole('button', { name: 'Adicionar item' }).click();
  await form.getByLabel('Descrição do item 4').fill('Davi');
  await form.getByLabel('Valor base de Davi').fill('1.800,00');
  await expect(form.locator('.fin-valores')).toContainText('9.321,00');
  await form.getByRole('button', { name: 'Salvar ajustes' }).click();
  await expect(form).toHaveCount(0);

  // Uma despesa só: o detalhamento mostra o desconto com o motivo; total e saldo acompanham.
  await expect(detalhe.getByText('− Falta em 02/12')).toBeVisible();
  await expect(valores).toContainText('9.321,00');
  await expect(detalhe.getByText('Davi')).toBeVisible();

  // Pagamento parcial a partir da gaveta.
  await detalhe.getByRole('button', { name: 'Pagar', exact: true }).click();
  const pagar = page.getByRole('dialog', { name: 'Registrar pagamento' });
  await pagar.getByLabel('Valor pago').fill('4.000,00');
  await pagar.getByRole('button', { name: 'Registrar pagamento parcial' }).click();
  await expect(pagar).toHaveCount(0);
  await expect(valores.locator('div').filter({ hasText: /^Pago/ })).toContainText('4.000,00');
  await expect(valores.locator('div').filter({ hasText: /^Saldo/ })).toContainText('5.321,00');
});

test('funcionário de cada item (19/12): escolhido no próprio Ajustar itens, pelo cadastro', async ({ page }) => {
  // Na demonstração o módulo de ponto fica desligado: a lista de funcionários vem daqui (como a API real devolve).
  await page.route('**/ponto/funcionarios**', (rota) => rota.fulfill({ json: { itens: [
    { id: '11111111-1111-4111-8111-111111111111', nome_completo: 'Ana Teste', nome_exibicao: 'Ana', cargo: 'Cozinha', ativo: true },
    { id: '22222222-2222-4222-8222-222222222222', nome_completo: 'Bruno Antigo', nome_exibicao: 'Bruno', cargo: 'Atendente', ativo: false },
  ], total: 2, limite: 200, deslocamento: 0 } }));
  const nome = `Folha pessoas ${Date.now()}`;
  const detalhe = await novaFolha(page, nome);
  await detalhe.getByRole('button', { name: 'Ajustar itens' }).click();
  const form = detalhe.getByRole('form', { name: 'Ajustar itens' });
  const ana = form.getByLabel('Funcionário de Ana');
  await expect(ana).toBeVisible();
  await expect(ana).toHaveValue('');
  // Ativos para escolher; quem saiu só aparece no item que já é dele.
  await expect(ana.locator('option')).toHaveText(['Sem funcionário ligado', 'Ana · Cozinha']);
  await ana.selectOption({ label: 'Ana · Cozinha' });
  await expect(ana).toHaveValue('11111111-1111-4111-8111-111111111111');
});

test('conta recorrente a confirmar: confirmar o valor real antes de pagar', async ({ page }) => {
  await page.goto(`${DEMO}/admin/financeiro?aba=contas`);
  await page.getByLabel('Buscar conta a pagar').fill('Energia elétrica');
  await page.getByText(/^Energia elétrica/).first().click();
  const detalhe = page.getByRole('dialog', { name: /^Energia elétrica/ });
  const valores = detalhe.getByRole('region', { name: 'Valores da competência' });
  await expect(valores).toContainText('a confirmar');
  await detalhe.getByRole('button', { name: 'Confirmar valor' }).click();
  await page.getByRole('dialog', { name: /como o valor real/ }).getByRole('button', { name: 'Confirmar valor' }).click();
  await expect(valores).not.toContainText('a confirmar');
  await expect(detalhe.getByRole('button', { name: 'Confirmar valor' })).toHaveCount(0);
});

test('pagamento por pessoa na mesma folha: quem recebeu, saldo de cada um, sem tirar quem já recebeu; o resto num agrupado', async ({ page }) => {
  const nome = `Folha por pessoa ${Date.now()}`;
  const detalhe = await novaFolha(page, nome);
  const pessoa = (n: string) => detalhe.locator('dd').filter({ has: page.getByRole('button', { name: `Pagar ${n}` }) });

  // Ana recebe tudo, com o identificador do PIX.
  await detalhe.getByRole('button', { name: 'Pagar Ana' }).click();
  let pagar = page.getByRole('dialog', { name: 'Registrar pagamento' });
  await expect(pagar.getByLabel('Quem foi pago')).toHaveValue(/.+/);
  await expect(pagar.getByLabel('Valor pago')).toHaveValue('3.000,00');
  await pagar.getByLabel('Identificador da transação').fill('E2E-ANA-DEMO');
  await pagar.getByRole('button', { name: 'Registrar pagamento', exact: true }).click();
  await expect(pagar).toHaveCount(0);
  await expect(detalhe.getByText('Pago R$ 3.000,00', { exact: true })).toBeVisible();
  await expect(detalhe.getByRole('button', { name: 'Pagar Ana' })).toHaveCount(0);
  await expect(detalhe.locator('.fin-pagamento').filter({ hasText: 'Ana ·' })).toHaveCount(1);

  // Bruno recebe uma parte.
  await detalhe.getByRole('button', { name: 'Pagar Bruno' }).click();
  pagar = page.getByRole('dialog', { name: 'Registrar pagamento' });
  await pagar.getByLabel('Valor pago').fill('1.000,00');
  await pagar.getByRole('button', { name: 'Registrar pagamento parcial' }).click();
  await expect(pagar).toHaveCount(0);
  await expect(pessoa('Bruno')).toContainText('Pago R$ 1.000,00 · falta R$ 1.500,00');

  // Ajustar itens: quem já recebeu não sai (o botão de remover fica desligado).
  await detalhe.getByRole('button', { name: 'Ajustar itens' }).click();
  const form = detalhe.getByRole('form', { name: 'Ajustar itens' });
  await expect(form.getByRole('button', { name: 'Ana já recebeu: não sai do detalhamento' })).toBeDisabled();
  await expect(form.getByText('Já recebeu R$ 3.000,00')).toBeVisible();
  await form.getByRole('button', { name: 'Voltar' }).click();

  // O restante (Bruno e Carla) numa transferência só.
  await detalhe.getByRole('button', { name: 'Pagar', exact: true }).click();
  pagar = page.getByRole('dialog', { name: 'Registrar pagamento' });
  await expect(pagar.getByLabel('Quem foi pago')).toHaveValue('');
  await expect(pagar.getByLabel('Valor pago')).toHaveValue('3.721,00');
  await pagar.getByRole('button', { name: 'Registrar pagamento', exact: true }).click();
  await expect(pagar).toHaveCount(0);
  await expect(detalhe.getByText('Pago no pagamento agrupado')).toHaveCount(2);
  await expect(detalhe.getByRole('region', { name: 'Valores da competência' }).locator('div').filter({ hasText: /^Saldo/ })).toContainText('0,00');

  // 0056: em Movimentações → Despesas os três pagamentos da folha viram UMA linha (descrição e total) que expande
  // nos pagamentos, cada um com quem recebeu; o total do topo continua a soma dos pagamentos, uma vez só.
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByLabel('Período', { exact: true }).selectOption('todo');
  await page.getByLabel('Buscar movimentação').fill(nome);
  const tabela = page.getByRole('table', { name: 'Despesas do período' });
  const linha = tabela.getByRole('row').filter({ hasText: '3 pagamentos' });
  await expect(linha).toHaveCount(1);
  await expect(linha).toContainText(nome);
  await expect(linha).toContainText('7.721,00');
  await expect(tabela.getByRole('row').filter({ hasText: 'Ana' }).filter({ hasText: '3.000,00' })).toHaveCount(1);
  await expect(tabela.getByRole('row').filter({ hasText: 'Bruno' }).filter({ hasText: '1.000,00' })).toHaveCount(1);
  await expect(page.locator('.fin-totais').getByText('Total pago').locator('xpath=following-sibling::strong')).toHaveText('R$ 7.721,00');
  await linha.getByRole('button', { name: `Recolher ${nome}` }).click();
  await expect(tabela.getByRole('row').filter({ hasText: 'Bruno' })).toHaveCount(0);
});

test('compra mista (0083): categoria de cada item e a divisão — uma despesa só', async ({ page }) => {
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Nova despesa' });
  await gaveta.getByLabel('Descrição', { exact: true }).fill('Mercado');
  await gaveta.getByLabel('Categoria').selectOption('compras_insumos');
  await gaveta.getByLabel('Adicionar detalhamento').check();
  for (const [n, [descricao, valor]] of [['Frios', '170,00'], ['Pão da equipe', '45,00'], ['Sacolas', '35,00']].entries()) {
    if (n > 0) await gaveta.getByRole('button', { name: 'Adicionar item' }).click();
    await gaveta.getByLabel(`Descrição do item ${n + 1}`).fill(descricao);
    await gaveta.getByLabel(`Valor base de ${descricao}`).fill(valor);
  }
  // Sem escolher nada: tudo na categoria da despesa, sem divisão.
  await expect(gaveta.getByRole('status', { name: 'Divisão por categoria' })).toHaveCount(0);
  // (Na demonstração só as categorias novas estão em uso: Operacional e Fixo fazem o papel das outras partes.)
  await gaveta.getByLabel('Categoria de Pão da equipe').selectOption('operacional');
  await gaveta.getByLabel('Categoria de Sacolas').selectOption('fixo');
  const divisao = gaveta.getByRole('status', { name: 'Divisão por categoria' });
  await expect(divisao.locator('li')).toHaveCount(3);
  await expect(divisao.locator('li').first()).toContainText('170,00');
  await expect(divisao).toContainText('45,00');
  await expect(divisao).toContainText('35,00');
  await expect(gaveta.getByLabel('Valor', { exact: true })).toHaveValue('250,00');
});

test('compra paga em duas formas: uma despesa, dois itens e dois pagamentos que fecham', async ({ page }) => {
  const nome = `Mercado teste ${Date.now()}`;
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Nova despesa' });
  await gaveta.getByLabel('Descrição', { exact: true }).fill(nome);
  await gaveta.getByLabel('Valor', { exact: true }).fill('51,15');
  await gaveta.getByLabel('Categoria').selectOption({ index: 1 });
  await gaveta.getByLabel('Forma de pagamento').selectOption('dinheiro');
  await gaveta.getByRole('button', { name: 'Pagou de mais de uma forma' }).click();
  await expect(gaveta.getByLabel('Forma do pagamento 2')).toHaveValue('pix');
  // Sem valor, ou passando do total: não envia.
  await gaveta.getByRole('button', { name: 'Lançar despesa' }).click();
  await expect(gaveta.getByText('Informe o valor e a data de cada pagamento.')).toBeVisible();
  await gaveta.getByLabel('Valor do pagamento 2').fill('60,00');
  await gaveta.getByRole('button', { name: 'Lançar despesa' }).click();
  await expect(gaveta.getByText(/já somam o valor da despesa/)).toBeVisible();
  await gaveta.getByLabel('Valor do pagamento 2').fill('14,15');
  await expect(gaveta.getByText(/Pagamento 1 \(acima\)/)).toContainText('37,00');
  const envio = page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('financeiro/despesas'));
  await gaveta.getByRole('button', { name: 'Lançar despesa' }).click();
  const corpo = (await envio).postDataJSON();
  expect(corpo.pagamento).toBeNull();
  expect(corpo.pagamentos.map((p: { valor: string; forma: string }) => [p.valor, p.forma])).toEqual([['37.00', 'dinheiro'], ['14.15', 'pix']]);
  await expect(gaveta).toHaveCount(0);
  const detalhe = page.getByRole('dialog', { name: nome });
  await expect(detalhe).toContainText('37,00');
  await expect(detalhe).toContainText('14,15');
});
