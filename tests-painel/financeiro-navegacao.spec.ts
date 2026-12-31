// Financeiro (30/12/2026): a barra tem só as telas do dia a dia. Planejamento, Equipe e Relatórios continuam abrindo pelo
// endereço, com as mesmas permissões, e a barra segue utilizável pelo teclado sem nenhuma aba marcada.
import { expect, test, type Page } from '@playwright/test';
import { DEMO, entrarDemo, semRolagemHorizontal } from './apoio';

const abas = (page: Page) => page.getByRole('tablist', { name: 'Seções' }).getByRole('tab');
/** Rótulos sem a contagem ("Pendências3" → "Pendências"). */
const rotulos = async (page: Page) => (await abas(page).allInnerTexts()).map((t) => t.replace(/[\s\d]+$/, ''));
const GERENTE = ['Movimentações', 'Contas a pagar', 'Contas recorrentes', 'Pendências'];

test('ordem da barra: a gerente sem Repasses, o Proprietário com Repasses por último', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/financeiro`);
  await expect(abas(page)).toHaveCount(4);
  expect(await rotulos(page)).toEqual(GERENTE);
  await entrarDemo(page, 'admin');
  await page.goto(`${DEMO}/admin/financeiro`);
  await expect(abas(page)).toHaveCount(5);
  expect(await rotulos(page)).toEqual([...GERENTE, 'Repasses']);
});

for (const [endereco, nome, controle] of [
  ['planejamento', 'Planejamento', 'Parte do planejamento'], ['equipe', 'Equipe', 'Parte da equipe'],
] as const) {
  test(`?aba=${endereco} abre sem aba na barra, com o painel nomeado e o endereço mantido`, async ({ page }) => {
    await entrarDemo(page, 'admin');
    await page.goto(`${DEMO}/admin/financeiro?aba=${endereco}`);
    await expect(page.getByRole('tabpanel', { name: nome, exact: true })).toBeVisible();
    await expect(page.getByRole('group', { name: controle })).toBeVisible();
    await expect(page.getByRole('tab', { selected: true })).toHaveCount(0);
    expect(await rotulos(page)).toEqual([...GERENTE, 'Repasses']);
    await expect(page).toHaveURL(new RegExp(`aba=${endereco}$`));
    await page.reload();
    await expect(page.getByRole('tabpanel', { name: nome, exact: true })).toBeVisible();
  });
}

test('permissões dos endereços diretos: a gerente abre Planejamento; Equipe e Repasses caem em Movimentações', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/financeiro?aba=planejamento`);
  await expect(page.getByRole('tabpanel', { name: 'Planejamento', exact: true })).toBeVisible();
  for (const endereco of ['equipe', 'repasses']) {
    await page.goto(`${DEMO}/admin/financeiro?aba=${endereco}`);
    await expect(page.getByRole('tab', { name: /^Movimentações/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('group', { name: 'Parte da equipe' })).toHaveCount(0);
  }
});

test('teclado: numa tela sem aba, Tab chega à barra e as setas andam a partir da aba em foco', async ({ page }) => {
  await entrarDemo(page, 'admin');
  const aba = (nome: RegExp) => page.getByRole('tab', { name: nome });
  await page.goto(`${DEMO}/admin/financeiro?aba=planejamento`);
  await expect(page.getByRole('tabpanel', { name: 'Planejamento', exact: true })).toBeVisible();
  // Uma única parada de Tab na barra, na primeira aba.
  await expect(page.locator('[role=tablist] [role=tab][tabindex="0"]')).toHaveText(/^Movimentações/);
  await aba(/^Movimentações/).focus();
  await page.keyboard.press('ArrowRight');
  await expect(aba(/^Contas a pagar/)).toHaveAttribute('aria-selected', 'true');
  await expect(aba(/^Contas a pagar/)).toBeFocused();
  // Para a esquerda da primeira dá a volta e cai na última.
  await page.goto(`${DEMO}/admin/financeiro?aba=equipe`);
  await expect(page.getByRole('tabpanel', { name: 'Equipe', exact: true })).toBeVisible();
  await aba(/^Movimentações/).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(aba(/^Repasses/)).toHaveAttribute('aria-selected', 'true');
  await expect(aba(/^Repasses/)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(aba(/^Pendências/)).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: /^Pendências/ })).toBeVisible();
});

test('o módulo Funcionários continua no menu principal', async ({ page }) => {
  await entrarDemo(page, 'admin');
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByRole('navigation', { name: 'Módulos' }).getByRole('link', { name: 'Funcionários' }).click();
  await expect(page).toHaveURL(/\/admin\/equipe/);
});

test('período inválido avisa em vez de carregar para sempre (Consumo interno e Histórico do caixa)', async ({ page }) => {
  await entrarDemo(page, 'admin');
  const aviso = page.getByText('Confira o período: a data inicial é depois da final ou falta uma data.');
  await page.goto(`${DEMO}/admin/financeiro?aba=equipe`);
  await page.getByRole('button', { name: 'Consumo interno' }).click();
  await page.getByLabel('De', { exact: true }).fill('2099-01-01');
  await expect(aviso).toBeVisible();
  await expect(page.locator('.esqueleto')).toHaveCount(0);
  await page.goto(`${DEMO}/admin/financeiro?aba=planejamento`);
  await page.getByRole('button', { name: 'Caixa físico' }).click();
  await page.getByRole('button', { name: 'Ver histórico' }).click();
  await page.getByLabel('De', { exact: true }).fill('2099-01-01');
  await expect(aviso).toBeVisible();
});

test('Outra receita: se as categorias não carregam, a tela diz e deixa tentar de novo', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  let falhar = true;
  await page.route('**/admin/api/financeiro/outras-receitas/opcoes*', (r) => (falhar ? r.fulfill({ status: 503, json: { detail: 'Em manutenção.', codigo: 'indisponivel' } }) : r.continue()));
  await page.goto(`${DEMO}/admin/financeiro`);
  await page.getByRole('button', { name: 'Outra receita' }).click();
  const gaveta = page.getByRole('dialog', { name: 'Outra receita' });
  await expect(gaveta.getByText(/As categorias não carregaram/)).toBeVisible();
  falhar = false;
  await gaveta.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(gaveta.getByText(/As categorias não carregaram/)).toHaveCount(0);
  await expect(gaveta.getByLabel('Categoria').locator('option')).not.toHaveCount(1);
});

test('celular: Planejamento, Equipe e Repasses abrem sem rolagem horizontal da página', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrarDemo(page, 'admin');
  await page.goto(`${DEMO}/admin/financeiro?aba=planejamento`);
  await page.getByRole('button', { name: 'Caixa físico' }).click();
  await expect(page.getByRole('button', { name: 'Ver histórico' })).toBeVisible();
  expect(await semRolagemHorizontal(page), 'caixa físico').toBe(true);
  for (const [endereco, nome] of [['equipe', 'Equipe'], ['repasses', 'Repasses']]) {
    await page.goto(`${DEMO}/admin/financeiro?aba=${endereco}`);
    await expect(page.getByRole('tabpanel', { name: nome, exact: true })).toBeVisible();
    await expect(page.locator('.esqueleto')).toHaveCount(0);
    expect(await semRolagemHorizontal(page), nome).toBe(true);
  }
});
