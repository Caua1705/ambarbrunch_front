// Conciliar vários pagamentos da mesma conta numa confirmação (23/12/2026). Demonstração, com a busca e a gravação
// respondidas pelo teste (nada real).
import { test, expect } from '@playwright/test';
import { DEMO, entrarDemo, semRolagemHorizontal } from './apoio';

const PARCELA = '00000000-0000-4000-8000-000000000001';
const pagamento = (n: number, descricao: string, valor: string) => ({
  pagamento_id: `00000000-0000-4000-8000-0000000001${String(n).padStart(2, '0')}`, despesa_id: PARCELA, descricao, valor, pago_em: '2026-12-22', forma: 'pix', origem: 'julia', categoria: 'passagens',
  fornecedor: null, em_revisao: false, conta_pagadora_id: null, conta_pagadora: null, pontos: 0, compativel: true, valor_confere: 'parcial', diferenca: '0.00', dias: 1, evidencias: [], so_valor: false,
});
const SEIS = [pagamento(1, 'Passagem Rita', '18.00'), pagamento(2, 'Passagem Isabelly', '18.00'), pagamento(3, 'Passagem Lara', '18.00'), pagamento(4, 'Passagem Sonia', '42.00'), pagamento(5, 'Passagem Miguel', '43.20'), pagamento(6, 'Passagem Vitoriano', '64.80')];
const CONTA = { parcela_id: PARCELA, despesa_id: PARCELA, numero: 1, parcelas_total: 1, vencimento: '2026-12-21', valor: '204.00', valor_pago: '0.00', saldo: '204.00', descricao: 'Passagens da semana', categoria: 'passagens', fornecedor: null, valor_a_confirmar: true };
const EXTRA = pagamento(7, 'Uber', '5.00');

for (const [nome, viewport] of [['computador', { width: 1366, height: 860 }], ['celular', { width: 390, height: 844 }]] as const) {
  test(`Seis pagamentos, uma confirmação (${nome})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await entrarDemo(page, 'gerente');
    const enviados: unknown[] = [];
    await page.route('**/financeiro/parcelas/*/pagamentos-candidatos*', (r) => r.fulfill({ json: {
      conta: CONTA,
      itens: [...SEIS, EXTRA], total: 7 } }));
    await page.route('**/financeiro/conciliacao-contas/sugestoes*', (r) => r.fulfill({ json: { itens: [{ conta: CONTA, candidatos: SEIS.slice(0, 5), ambigua: true }], total: 1 } }));
    await page.route('**/financeiro/parcelas/*/conciliar-varios', (r) => {
      enviados.push(r.request().postDataJSON());
      return r.fulfill({ status: 201, json: { itens: [], conta: { situacao: 'paga', valor: '204.00', valor_pago: '204.00', saldo: '0.00' } } });
    });
    await page.goto(`${DEMO}/admin/financeiro?aba=contas`);
    // No celular entra pelo aviso "Pagamentos encontrados"; no computador, pela linha da conta.
    if (nome === 'celular') await page.getByRole('button', { name: 'Conciliar vários de uma vez' }).click();
    else await page.getByRole('button', { name: /^Buscar pagamento de/ }).first().click();
    const grupo = page.getByRole('group', { name: 'Pagamentos marcados' });
    await expect(grupo).toHaveCount(0);
    for (const p of SEIS.slice(0, 5)) await page.getByRole('checkbox', { name: new RegExp(p.descricao) }).check();
    await expect(grupo).toContainText(/faltam R\$\s?64,80/);
    await page.getByRole('checkbox', { name: /Vitoriano/ }).check();
    await expect(grupo).toContainText('a conta fica paga');
    await page.getByRole('checkbox', { name: /Uber/ }).check();
    await expect(grupo).toContainText(/R\$\s?5,00 a mais/);
    await expect(grupo.getByRole('button', { name: /^Conciliar/ })).toBeDisabled();
    await page.getByRole('checkbox', { name: /Uber/ }).uncheck();
    await semRolagemHorizontal(page);
    await grupo.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/conciliar-varios-${nome}.png` });
    await grupo.getByRole('button', { name: 'Conciliar 6 pagamentos' }).click();
    await expect(page.getByText('6 pagamentos conciliados: a conta está paga.')).toBeVisible();
    expect(enviados).toEqual([{ pagamentos_ids: SEIS.map((p) => p.pagamento_id) }]);
  });
}
