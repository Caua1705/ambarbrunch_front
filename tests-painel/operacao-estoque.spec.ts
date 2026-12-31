// Estoque no Modo Operação (0088): o Atendente registra produção, perda e contagem no tablet, sem ver custo nem saldo; e
// Compras só com Pendentes e Histórico, com arquivar e reabrir.
import { test, expect } from '@playwright/test';
import { DEMO, entrarDemo } from './apoio';

let erros: string[] = [];
test.beforeEach(({ page }) => {
  erros = [];
  page.on('pageerror', (e) => erros.push(e.message));
});
test.afterEach(() => expect(erros).toEqual([]));

test('tablet: produção por número de receitas com o rendimento à parte, perda e contagem; nada de custo ou saldo', async ({ page }, info) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await entrarDemo(page, 'operador');
  await page.goto(`${DEMO}/admin/operacao?secao=estoque`);
  await expect(page.getByRole('tab', { name: 'Produção' })).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Quem está registrando').selectOption('Alice (demo)');
  await page.getByLabel('O que foi produzido').last().selectOption({ label: 'Creme de cream cheese (preparo)' });
  const cream = page.getByLabel('Quantidade de Cream cheese', { exact: true });
  await expect(cream).toHaveValue('800');
  await page.getByRole('button', { name: '½×' }).click();
  await expect(cream).toHaveValue('400');
  await page.getByRole('button', { name: '2×' }).click();
  await expect(cream).toHaveValue('1600');
  await expect(page.getByText('Esperado: 2 kg')).toBeVisible();
  // Rendeu menos: o que foi usado continua igual.
  await page.getByLabel('Unidade de Quanto rendeu').selectOption('1000');
  await page.getByLabel('Quanto rendeu', { exact: true }).last().fill('1,8');
  await expect(cream).toHaveValue('1600');
  const envio = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/estoque/operacao/producoes'));
  await page.screenshot({ path: info.outputPath('producao.png'), fullPage: true });
  await page.getByRole('button', { name: 'Registrar produção' }).click();
  const corpo = (await envio).postDataJSON();
  expect([Number(corpo.receitas), Number(corpo.rendeu), Number(corpo.ingredientes[0].quantidade)]).toEqual([2, 1800, 1600]);
  const hoje = page.getByRole('region', { name: 'Registrado hoje' });
  await expect(hoje).toContainText('Creme de cream cheese (preparo) · 1,8 kg');

  await page.getByRole('tab', { name: 'Perda' }).click();
  await page.getByRole('button', { name: 'Registrar perda' }).click();
  await expect(page.getByText('Escolha o item.')).toBeVisible();
  await page.getByLabel('O que se perdeu').last().selectOption({ label: 'Ovos' });
  await page.getByLabel('Quanto se perdeu').fill('3');
  await page.getByLabel('Motivo').selectOption('quebra');
  await page.getByRole('button', { name: 'Registrar perda' }).click();
  await expect(hoje).toContainText('Ovos · 3 un');

  await page.getByRole('tab', { name: 'Contagem' }).click();
  await page.getByRole('button', { name: 'Bar', exact: true }).click();
  await page.getByLabel('Leite integral', { exact: true }).fill('41000');
  // Recarregar não perde o que já foi contado.
  await page.reload();
  await page.getByRole('tab', { name: 'Contagem' }).click();
  await expect(page.getByLabel('Leite integral', { exact: true })).toHaveValue('41000');
  await page.getByLabel('Quem está registrando').selectOption('Bento (demo)');
  await page.screenshot({ path: info.outputPath('contagem.png') });
  // A resposta se perde e a pessoa toca de novo: vai a mesma chave (o servidor não grava em dobro), mesmo depois de recarregar.
  const chaves: (string | undefined)[] = [];
  await page.route('**/operacao/contagens', (r) => {
    chaves.push(r.request().headers()['idempotency-key']);
    expect(r.request().postDataJSON().itens[0].ha_segundos).toBeGreaterThanOrEqual(0);
    return chaves.length === 1 ? r.abort() : r.continue();
  });
  await page.getByRole('button', { name: 'Registrar contagem (1)' }).click();
  await expect(page.getByText(/Sem conexão/)).toBeVisible();
  await page.reload();
  await page.getByRole('tab', { name: 'Contagem' }).click();
  await page.getByLabel('Quem está registrando').selectOption('Bento (demo)');
  await page.getByRole('button', { name: 'Registrar contagem (1)' }).click();
  await expect.poll(() => chaves.length).toBe(2);
  expect(chaves[0]).toBeTruthy();
  expect(chaves[1]).toBe(chaves[0]);
  await expect(hoje).toContainText('Contagem · 1 item');
  await expect(page.locator('.op-estoque')).not.toContainText('R$');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('compras: arquivar tira de Pendentes, fica no Histórico e volta ao reabrir', async ({ page }, info) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/estoque?aba=compras`);
  const linha = page.getByRole('table', { name: 'Compras pendentes' }).getByRole('row', { name: /Latic[ií]nios Serra Azul/i }).filter({ hasText: '3 itens' });
  await linha.click();
  await page.getByRole('button', { name: 'Arquivar', exact: true }).click();
  const c = page.getByRole('alertdialog').or(page.getByRole('dialog', { name: 'Arquivar esta compra?' })).last();
  await c.getByLabel(/Motivo/).fill('Já estava na contagem de 21/12');
  await c.getByRole('button', { name: 'Arquivar' }).click();
  await expect(page.getByText('Compra arquivada', { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('arquivada.png') });
  await page.keyboard.press('Escape');
  await expect(linha).toHaveCount(0);
  await page.getByRole('button', { name: 'Histórico' }).click();
  const antiga = page.getByRole('table', { name: 'Histórico de compras' }).getByRole('row', { name: /Latic[ií]nios Serra Azul/i }).filter({ hasText: 'Arquivada' });
  await expect(antiga).toBeVisible();
  await antiga.click();
  await page.getByRole('button', { name: 'Voltar para Pendentes' }).click();
  await expect(page.getByText('A compra voltou para Pendentes.')).toBeVisible();
});
