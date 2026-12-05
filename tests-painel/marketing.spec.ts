// Marketing (backend 0046/0047) e faturamento Presencial × Delivery (0045), na demonstração (dados fictícios).
// Confere: marcas separadas; Gerente vê telefone mascarado e não abre a ficha nem exporta; Proprietário abre a ficha,
// cria público e gera o CSV só com quem autorizou anúncios; campanha de WhatsApp só com modelo oficial; o filtro de canal
// e o bloco consolidado nas Vendas; e, com o Rapidex na apuração, o indicador "Faturamento" com Presencial e Delivery.
import { test, expect, type Page } from '@playwright/test';
import { DEMO, entrarDemo } from './apoio';

const marketing = (page: Page, q = '') => page.goto(`${DEMO}/admin/marketing${q}`);

test('Gerente: números por marca, lista mascarada, sem ficha nem exportação', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await marketing(page);
  await expect(page.getByRole('link', { name: 'Marketing' })).toHaveAttribute('aria-current', 'page');
  const base = page.getByRole('region', { name: 'Base de clientes' });
  await expect(base.getByText('Contatos', { exact: true })).toBeVisible();
  await expect(page.getByText(/não é conversão de campanha/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Reservas do site por origem' })).toBeVisible();

  await page.getByRole('tab', { name: 'Clientes' }).click();
  await expect(page.getByText('Telefones mascarados e nomes abreviados')).toBeVisible();
  const tabela = page.getByRole('table', { name: 'Clientes' });
  await expect(tabela).toContainText('Ana D.');
  await expect(tabela).toContainText('•••• 0101');
  await expect(tabela).not.toContainText('+5585955550101');
  await tabela.getByText('Ana D.').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // A Roll é outra base: nada do Âmbar aparece nela.
  await page.getByRole('group', { name: 'Marca' }).getByRole('button', { name: 'Roll' }).click();
  await expect(tabela).toContainText('Diego T.');
  await expect(tabela).not.toContainText('Ana D.');
  await expect(tabela).toContainText('Cliente Comprador (histórico)');

  await page.getByRole('tab', { name: 'Públicos' }).click();
  await expect(page.getByRole('button', { name: 'Novo público' })).toHaveCount(0);
});

test('Proprietário: ficha com evidências, público e CSV só com quem autorizou anúncios', async ({ page }) => {
  await entrarDemo(page, 'admin');
  await marketing(page, '?aba=clientes&marca=roll');
  const tabela = page.getByRole('table', { name: 'Clientes' });
  await tabela.getByText('Diego Teste').click();
  const ficha = page.getByRole('dialog');
  await expect(ficha).toContainText('Conferir identidade');
  await expect(ficha).toContainText('9º dígito inferido');
  await expect(ficha).toContainText('Nada foi unificado automaticamente');
  await page.keyboard.press('Escape');

  await page.getByRole('tab', { name: 'Públicos' }).click();
  await page.getByRole('button', { name: 'Novo público' }).click();
  const gaveta = page.getByRole('dialog');
  await gaveta.getByLabel('Nome').fill('Compradores Roll');
  await gaveta.getByLabel('Classe').selectOption('cliente_comprador');
  await expect(gaveta.getByText(/3 contatos · 3 compradores · 1 autorizaram anúncios/)).toBeVisible();
  await gaveta.getByRole('button', { name: 'Salvar público' }).click();

  const publicos = page.getByRole('table', { name: 'Públicos' });
  await expect(publicos).toContainText('Compradores Roll');
  await publicos.getByRole('button', { name: 'CSV Meta' }).click();
  await expect(page.getByRole('dialog')).toContainText('Só entram os 1 contatos que autorizaram anúncios');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Gerar e baixar' }).click();
  const arquivo = await download;
  expect(arquivo.suggestedFilename()).toMatch(/^publico-\d+-meta\.csv$/);
  const conteudo = await (await arquivo.createReadStream()).toArray();
  const texto = Buffer.concat(conteudo).toString('utf8');
  expect(texto.split('\n').filter(Boolean)).toEqual(['phone', expect.stringMatching(/^[0-9a-f]{64}$/)]);
  expect(texto).not.toMatch(/5585955550/);
  await expect(page.getByText(/1 contato exportado de 3 · 2 sem autorização/)).toBeVisible();
});

test('Campanha de WhatsApp só com modelo oficial; nada é disparado', async ({ page }) => {
  await entrarDemo(page, 'admin');
  await marketing(page, '?aba=campanhas');
  await expect(page.getByText('nenhuma mensagem sai daqui')).toBeVisible();
  await page.getByRole('button', { name: 'Nova campanha' }).click();
  const g = page.getByRole('dialog');
  await g.getByLabel('Nome').fill('Volta do brunch');
  await g.getByLabel('Canal').selectOption('whatsapp');
  await g.getByLabel('Modelo oficial do WhatsApp').fill('mensagem_livre');
  await g.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Use um modelo oficial aprovado do WhatsApp.')).toBeVisible();
  await g.getByLabel('Modelo oficial do WhatsApp').fill('ambar_retomada_conversa');
  await g.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('table', { name: 'Campanhas' })).toContainText('Volta do brunch');
  await expect(page.getByRole('table', { name: 'Campanhas' })).toContainText('Rascunho');
});

test('Vendas: filtro de canal e o faturamento consolidado com a situação de cada fonte', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/financeiro?aba=relatorios&relatorio=vendas`);
  const bloco = page.getByRole('region', { name: 'Faturamento do período' });
  await expect(bloco.getByText('Presencial', { exact: true })).toBeVisible();
  // Delivery sem integração configurada: "—", nunca R$ 0,00.
  const delivery = bloco.locator('.indicador', { hasText: 'Delivery' });
  await expect(delivery.locator('.indicador__valor')).toHaveText('—');
  await expect(delivery).toContainText('integração não configurada');
  await expect(page.locator('[data-situacao-fontes]')).toContainText('Rapidex (Delivery): integração não configurada');
  const pedido = page.waitForRequest((r) => /relatorios\/vendas\?.*canal=presencial/.test(r.url()));
  await page.getByRole('group', { name: 'Canal' }).getByRole('button', { name: 'Presencial' }).click();
  await pedido;
  await expect(bloco.getByText('Faturamento presencial', { exact: true })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Vendas por período', exact: true })).toBeVisible();
});

test('Visão Geral com o Rapidex na apuração: "Faturamento" = Presencial + Delivery, parcial quando falta dia', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.route(/\/admin\/api\/financeiro\/relatorios\/vendas\?/, async (rota) => {
    const r = await rota.fetch();
    const corpo = await r.json();
    const bloco = (v: string | null, conhecido?: string) => ({ faturamento: v, ...(conhecido ? { faturamento_conhecido: conhecido } : {}), vendas: 4, ticket_medio: null, disponivel: v !== null, configurado: true, dias_faltando: v === null ? ['2026-12-04'] : [] });
    corpo.consolidado = {
      ...corpo.consolidado,
      totais: { ...corpo.consolidado.totais, faturamento: '1263.00', vendas: 12, ticket_medio: '105.25', completo: false, faturamento_confirmado: null, presencial: bloco('1000.00'), delivery: bloco(null, '263.00') },
      fontes: corpo.consolidado.fontes.map((f: { fonte: string }) => (f.fonte === 'rapidex' ? { ...f, configurada: true, em_escopo: true, situacao: 'indisponivel', texto: 'integração com falha' } : f)),
    };
    await rota.fulfill({ response: r, json: corpo });
  });
  await page.goto(`${DEMO}/admin`);
  const kpi = page.locator('.indicador', { has: page.getByText('Faturamento', { exact: true }) });
  await expect(kpi.locator('.indicador__valor')).toHaveText(/1\.263,00/);
  await expect(kpi).toContainText('Parcial');
  await expect(kpi).toContainText(/Presencial R\$\s?1\.000,00 · Delivery R\$\s?263,00/);
  await expect(page.getByText('Faturamento PDV', { exact: true })).toHaveCount(0);
});
