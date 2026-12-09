// Configurações → Cardápio (0057) na demonstração: UMA tabela do catálogo do site (preço vindo da Eyemobile, disponibilidade,
// visibilidade, vínculo), edição comercial sem preço, "Sincronizar agora" desligado enquanto a sincronização estiver
// desligada no servidor, e o PDF do cardápio acessível aqui (fora do Atendimento).
import { test, expect } from '@playwright/test';
import { DEMO, entrarDemo, semRolagemHorizontal } from './apoio';

test('Cardápio em Configurações: tabela, busca, edição sem preço e sincronização desligada', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/configuracoes?secao=cardapio`);
  const tabela = page.getByRole('table', { name: 'Itens do cardápio' });
  await expect(tabela).toContainText('Croissant Clássico');
  await expect(tabela).toContainText('Sem vínculo');
  await expect(page.getByRole('button', { name: 'Sincronizar agora' })).toBeDisabled();
  await expect(page.getByText('Sincronização com a Eyemobile ainda desligada', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: /Cardápio \(PDF\)/ })).toBeVisible();

  await page.getByRole('searchbox', { name: 'Buscar no cardápio' }).fill('american');
  await expect(tabela).not.toContainText('Croissant Clássico');
  await tabela.getByText('American Brunch').click();
  const g = page.getByRole('dialog', { name: 'American Brunch' });
  await expect(g.getByLabel('Preço')).toHaveCount(0);                       // preço vem da Eyemobile
  await g.getByLabel('Descrição').fill('Ovos, bacon e pão de fermentação natural.');
  await g.getByLabel(/Visível no site/).uncheck();
  await g.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Cardápio atualizado.')).toBeVisible();
  await expect(tabela.getByText('Oculto')).toBeVisible();
  expect(await semRolagemHorizontal(page)).toBe(true);
});

test('Cardápio: o Atendente não vê a seção nem a rota', async ({ page }) => {
  await entrarDemo(page, 'operador');
  await page.goto(`${DEMO}/admin/configuracoes?secao=cardapio`);
  await expect(page.getByRole('table', { name: 'Itens do cardápio' })).toHaveCount(0);
  expect((await page.request.get(`${DEMO}/admin/api/estoque/cardapio-comercial`)).status()).toBe(403);
});
