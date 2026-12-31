// Financeiro → Equipe (29/12/2026): comissões e consumo interno, só para o Proprietário. Demonstração, nada real.
import { expect, test } from '@playwright/test';
import { DEMO, entrarDemo, semRolagemHorizontal } from './apoio';

test('Gerente não abre Equipe nem pelo endereço', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/financeiro?aba=equipe`);
  await expect(page.getByRole('tab', { name: /Movimentações/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'Equipe' })).toHaveCount(0);
});

for (const [nome, viewport] of [['computador', { width: 1366, height: 860 }], ['celular', { width: 390, height: 844 }]] as const) {
  test(`Comissões e consumo interno (${nome})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await entrarDemo(page, 'admin');
    await page.goto(`${DEMO}/admin/financeiro?aba=equipe`);
    if (nome === 'computador') {
      await page.getByRole('button', { name: 'Compensar' }).click();
      await expect(page.getByRole('dialog', { name: /Descontar/ })).toContainText(/de R\$\s?57,60 para R\$\s?48,00/);
      await page.getByRole('dialog', { name: /Descontar/ }).getByRole('button', { name: 'Descontar' }).click();
    }
    await expect(page.getByText('Passagens pagas a mais')).toHaveCount(0);
    await page.getByRole('button', { name: 'Comissões' }).click();
    const tabela = page.getByRole('table', { name: 'Comissão por vendedor' });
    await expect(tabela).toContainText(/40,00/);
    await expect(page.getByText('Nada foi lançado na folha.')).toBeVisible();
    await page.getByLabel('Percentual').fill('5');
    await expect(tabela).toContainText(/50,00/);
    await page.getByRole('button', { name: 'Ver o cálculo de Rita' }).click();
    await expect(page.getByRole('dialog')).toContainText('Brunch da casa');
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).last().click();
    await page.getByRole('button', { name: 'Comparar com a Eyemobile' }).click();
    await page.getByRole('dialog').getByLabel('Rita').fill('48,00');
    await page.getByRole('dialog').getByRole('button', { name: 'Comparar', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText(/diferença de R\$\s?2,00/);
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).last().click();
    // Item em dúvida: dá para escolher e desfazer; sem escolher, a folha pede a confirmação.
    await page.getByRole('button', { name: 'Ragù da comanda 40 é de Rita' }).click();
    await expect(page.getByText(/contado para Rita/)).toBeVisible();
    await page.getByRole('button', { name: 'Desfazer', exact: true }).click();
    await page.getByRole('button', { name: 'Levar para a folha' }).click();
    const folha = page.getByRole('dialog', { name: 'Levar a comissão para a folha' });
    const somar = folha.getByRole('button', { name: 'Somar à folha' });
    await expect(somar).toBeDisabled();
    await folha.getByLabel(/sem vendedor certo/).check();
    await folha.getByLabel('Miguel').uncheck();
    await expect(folha).toContainText(/Total na folha de .*50,00/);
    await somar.click();
    await expect(folha).toHaveCount(0);
    // A mesma pessoa não entra duas vezes.
    await page.getByRole('button', { name: 'Levar para a folha' }).click();
    await expect(folha.getByLabel('Rita')).toBeDisabled();
    await folha.getByRole('button', { name: 'Cancelar' }).click();
    await page.getByRole('button', { name: /^Desfazer Comissão .* de Rita$/ }).click();
    await page.getByRole('alertdialog').getByLabel('Motivo').fill('Lançada no teste');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Desfazer' }).click();
    await expect(page.getByText('Desfeito: Lançada no teste').first()).toBeVisible();
    await semRolagemHorizontal(page);

    await page.getByRole('button', { name: 'Consumo interno' }).click();
    await expect(page.getByText('Sem dono confirmado')).toBeVisible();
    await page.getByRole('button', { name: 'Registrar acerto' }).click();
    await expect(page.getByRole('dialog').getByLabel('Valor')).toHaveValue('34,00');
    await page.getByRole('dialog').getByLabel('Valor').fill('10,00');
    await page.getByRole('dialog').getByRole('button', { name: 'Registrar', exact: true }).click();
    await expect(page.getByText(/^R\$\s?24,00$/)).toBeVisible();
    await page.getByText('1 acerto', { exact: true }).click();
    await page.getByRole('button', { name: /^Cancelar acerto/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar acerto' }).click();
    await expect(page.getByText(/^R\$\s?24,00$/)).toHaveCount(0);
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `test-results/consumo-${nome}.png`, fullPage: true });
  });
}
