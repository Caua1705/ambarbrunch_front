// Reposição (0087), aberta por "O que comprar" em Insumos: o que comprar por fornecedor com o motivo, o pedido registrado que deixa de ser
// recomendado, a chegada parcial e total, o cancelamento com motivo e os campos de reposição no cadastro do insumo.
// O estado da demonstração é compartilhado: a ordem dos testes importa (1 worker).
import { test, expect } from '@playwright/test';
import { DEMO, entrarDemo } from './apoio';

let erros: string[] = [];
test.beforeEach(async ({ page }) => {
  erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await entrarDemo(page, 'gerente');
});
test.afterEach(() => expect(erros).toEqual([]));

test('reposição: por fornecedor, com quanto há, quanto dura e o motivo; a semana aumenta o não perecível', async ({ page }) => {
  await page.goto(`${DEMO}/admin/estoque?aba=reposicao`);
  await expect(page.getByRole('tab', { name: 'Insumos' })).toHaveAttribute('aria-selected', 'true');
  const lat = page.getByRole('list', { name: 'Comprar de Laticínios Serra Azul' });
  const leite = lat.getByRole('listitem').filter({ hasText: 'Leite integral' });
  await expect(leite).toContainText('9 L (estimado desde a contagem)');
  await expect(leite).toContainText('dura 1 dia');
  await expect(leite).toContainText('Risco de falta');
  await expect(leite).toContainText('3 × caixa (12 L)');
  await expect(page.getByRole('list', { name: 'Comprar de fornecedor não definido' })).toContainText('Morango');
  await expect(page.getByRole('list', { name: 'Outros alertas do estoque' })).toContainText('Preço subiu');
  await expect(page.getByRole('list', { name: 'Faltas avisadas pela equipe' })).toContainText('Papel toalha, Água com gás');
  await expect(page.getByText('Contar o estoque (nunca contado ou contagem antiga)')).toBeVisible();
  await page.getByRole('button', { name: 'Planejar a semana' }).click();
  await expect(leite).toContainText('5 × caixa (12 L)');
});

test('reposição: pedido registrado sai de Comprar e a chegada parcial e a total aparecem', async ({ page }) => {
  await page.goto(`${DEMO}/admin/estoque?aba=reposicao`);
  await page.getByRole('button', { name: 'Registrar pedido: Laticínios Serra Azul' }).click();
  const g = page.getByRole('dialog', { name: 'Registrar pedido' });
  await expect(g).toContainText('Nada é comprado, pago nem enviado');
  await g.getByLabel('Quantidade de Cream cheese (kg)').fill('0');
  await g.getByRole('button', { name: 'Registrar' }).click();
  await expect(g).toContainText('Quantidade inválida em Cream cheese');
  await g.getByLabel('Quantidade de Cream cheese (kg)').fill('3');
  await g.getByRole('button', { name: 'Registrar' }).click();
  await expect(page.getByText('Pedido registrado.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'Comprar de Laticínios Serra Azul' })).toHaveCount(0);
  const pedido = page.getByRole('list', { name: 'Pedidos em andamento' }).getByRole('listitem').filter({ hasText: 'Laticínios Serra Azul' });
  await expect(pedido).toContainText('Já solicitado');
  await expect(pedido).toContainText('Cream cheese 3 kg');

  await pedido.getByRole('button', { name: 'Chegou' }).click();
  const c = page.getByRole('dialog', { name: 'O que chegou?' });
  await c.getByLabel('Cream cheese (kg)').fill('1');
  await c.getByRole('button', { name: 'Registrar chegada' }).click();
  await expect(pedido).toContainText('Chegou uma parte');
  await pedido.getByRole('button', { name: 'Chegou' }).click();
  await c.getByRole('button', { name: 'Registrar chegada' }).click();
  await expect(pedido).toContainText('Chegou: conferir a nota');
  await pedido.getByRole('button', { name: 'Conferir a nota' }).click();
  await expect(page.getByRole('table', { name: 'Compras pendentes' })).toBeVisible();
});

test('reposição: cancelar pede o motivo', async ({ page }) => {
  await page.goto(`${DEMO}/admin/estoque?aba=reposicao`);
  const pedido = page.getByRole('list', { name: 'Pedidos em andamento' }).getByRole('listitem').filter({ hasText: 'Empório Grão Fino' });
  await expect(pedido).toContainText('Aguardando recebimento');
  await expect(pedido).toContainText('pela Muse');
  await pedido.getByRole('button', { name: 'Cancelar' }).click();
  const d = page.getByRole('alertdialog', { name: 'Cancelar este pedido?' });
  await expect(d.getByRole('button', { name: 'Cancelar pedido' })).toBeDisabled();
  await d.getByLabel('Por quê?').fill('Fornecedor sem produto');
  await d.getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect(pedido).toHaveCount(0);
});

test('cadastro do insumo: entrega, embalagem e validade ficam salvas e o branco limpa', async ({ page }) => {
  await page.goto(`${DEMO}/admin/estoque`);
  await page.getByRole('button', { name: 'Detalhes de Farinha de trigo' }).click();
  const g = page.getByRole('dialog', { name: 'Farinha de trigo' });
  await g.getByRole('button', { name: /Editar/ }).click();
  await g.getByText('Fornecedor, entrega e reposição').click();
  await g.getByLabel('Embalagem de compra').fill('saco');
  await g.getByRole('button', { name: 'Salvar' }).click();
  await expect(g).toContainText('informe o nome (ex.: caixa) e quanto vem nela');
  await g.getByLabel(/Quanto vem na embalagem/).fill('25');
  await g.getByLabel('seg', { exact: true }).check();
  await g.getByLabel('Validade (dias)').fill('90');
  const envio = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().includes('/estoque/insumos/'));
  const relida = page.waitForResponse((r) => r.request().method() === 'GET' && /\/estoque\/insumos\/[0-9a-f-]{36}(\?|$)/.test(r.url()));
  await g.getByRole('button', { name: 'Salvar' }).click();
  const corpo = (await envio).postDataJSON();
  expect(corpo).toMatchObject({ unidade_compra: 'saco', fator_compra: '25000', dias_entrega: [1], validade_dias: 90, compra_minima: null, fornecedor_id: null });
  await relida;
  await g.getByRole('button', { name: /Editar/ }).click();
  await expect(g.getByLabel('Embalagem de compra')).toHaveValue('saco');
});

test('produzir (0098): lista à parte do que a casa faz, sem compras nem pedidos', async ({ page }, info) => {
  await page.goto(`${DEMO}/admin/estoque`);
  await page.getByRole('button', { name: 'Comprar e produzir' }).click();
  await page.getByRole('button', { name: 'Produzir', exact: true }).click();
  const lista = page.getByRole('list', { name: 'Produzir' });
  await expect(lista.getByRole('listitem')).toHaveCount(1);
  await expect(lista).toContainText('Creme de cream cheese');
  await expect(lista).toContainText('1,6 kg');
  await expect(page.getByRole('button', { name: /Registrar pedido/ })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('produzir.png') });
});
