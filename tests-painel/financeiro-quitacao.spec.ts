// Valor definitivo (0097): conta paga por menos que o previsto se encerra com confirmação e pode ser revertida.
import { expect, test } from '@playwright/test';
import { DEMO, entrarDemo, semRolagemHorizontal } from './apoio';

for (const [nome, viewport] of [['computador', { width: 1366, height: 860 }], ['celular', { width: 390, height: 844 }]] as const) {
  test(`Encerrar conta paga a menos e reverter (${nome})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await entrarDemo(page, 'gerente');
    await page.goto(`${DEMO}/admin/financeiro?aba=contas`);
    await page.getByRole('searchbox', { name: 'Buscar conta a pagar' }).fill('Passagens da equipe');
    await page.getByText('Passagens da equipe (semana passada)').first().click();
    const gaveta = page.getByRole('dialog');
    await gaveta.getByRole('button', { name: 'Não falta mais nada' }).click();
    const form = gaveta.getByRole('form', { name: 'Definir valor definitivo' });
    await expect(form.getByLabel('Valor definitivo')).toHaveValue('166,20');
    await expect(form.getByLabel('Sônia')).toHaveValue('48,00');
    // Recebeu a mais na semana anterior: avisa que só "crédito usado" dá baixa nesse valor.
    await expect(form).toContainText('Sônia recebeu R$ 5,00 a mais');
    await expect(form).toContainText('Senão, a próxima semana desconta de novo.');
    await form.getByLabel('O que explica a diferença').selectOption('credito');
    await expect(form).toContainText('não é descontada de novo');
    await form.getByLabel('O que explica a diferença').selectOption('');
    // Sem dizer o que explica a diferença, não salva.
    await form.getByRole('button', { name: 'Confirmar e quitar' }).click();
    await expect(form).toContainText('Escolha o que explica a diferença.');
    await form.getByLabel('O que explica a diferença').selectOption('previsao_incorreta');
    await form.getByLabel('Sônia').fill('50,00');
    await form.getByLabel('Motivo').fill('A passagem saiu mais barata');
    await form.getByRole('button', { name: 'Confirmar e quitar' }).click();
    await expect(form).toContainText('Os itens não fecham');
    await form.getByLabel('Sônia').fill('48,00');
    await semRolagemHorizontal(page);
    await page.screenshot({ path: `test-results/quitacao-${nome}.png` });
    await form.getByRole('button', { name: 'Confirmar e quitar' }).click();
    await expect(page.getByText('Valor definitivo confirmado: a conta está quitada.')).toBeVisible();
    const historico = gaveta.getByRole('region', { name: 'Valor definitivo' });
    await expect(historico).toContainText('A passagem saiu mais barata');
    await expect(gaveta.getByRole('button', { name: 'Não falta mais nada' })).toHaveCount(0);
    await historico.getByRole('button', { name: 'Reverter' }).click();
    const pergunta = page.getByRole('alertdialog');
    await pergunta.getByLabel('Motivo').fill('Ainda faltava pagar');
    await pergunta.getByRole('button', { name: 'Reverter' }).click();
    await expect(historico).toContainText('Revertido por');
    await expect(gaveta.getByRole('button', { name: 'Não falta mais nada' })).toBeVisible();
  });
}
