// Chave Pix pela Muse (0096): o dono libera no painel; a tela não mostra a chave e manda voltar à conversa.
import { expect, test } from '@playwright/test';
import { DEMO, entrarDemo, semRolagemHorizontal } from './apoio';

test('Liberar chaves Pix pela Muse no celular: só mascarada, um toque e volta para a conversa', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await entrarDemo(page, 'gerente');
  const op = {
    operacao_id: 'O0000ABCD', tipo: 'pix', titulo: 'Mostrar chaves Pix nesta conversa com a Muse', status: 'aguardando',
    resumo: [{ campo: 'Sônia', valor: 'cpf: ***.456.789-**' }], avisos: ['Aprove só se foi você que pediu. Nada é pago.'],
    motivo: 'Pagar passagens', impressao: 'a'.repeat(64), criada_em: '2026-12-29T12:00:00Z', expira_em: '2026-12-30T00:00:00Z',
    decidida_em: null, executada_em: null, resultado: null, erro: null, caso: null, arquivo_id: null, aceita_documento: false,
    pode_aprovar: true, permissao_exigida: 'equipe.dados_financeiros',
  };
  let aprovacoes = 0;
  await page.route('**/muse/operacoes/**', (rota) => {
    if (rota.request().method() === 'POST') aprovacoes += 1;
    return rota.fulfill({ json: rota.request().method() === 'POST' ? { operacao_id: op.operacao_id, status: 'executada', resultado: { pix_ids: ['x'] } } : op });
  });
  await page.goto(`${DEMO}/admin/aprovar-operacao/${'t'.repeat(32)}`);
  await expect(page.getByText('***.456.789-**')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aprovar e lançar' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Liberar as chaves' }).click();
  await expect(page.getByText('Volte à conversa com a Muse')).toBeVisible();
  await expect(page.getByText('Abrir o módulo')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Liberar as chaves' })).toHaveCount(0);
  expect(aprovacoes).toBe(1);
  await semRolagemHorizontal(page);
});
