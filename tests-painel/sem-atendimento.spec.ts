// 13/12/2026: o Atendimento (caixa de conversas do WhatsApp, a aba Conversas do tablet, o contador de conversas e a base
// de conhecimento da IA) saiu do painel — a caixa comercial do WhatsApp é o Rapidex. Substitui atendimento.spec.ts e
// atendimento-eventos.spec.ts, que exercitavam a caixa removida. O que outras telas ainda usam continua testado aqui:
// cadastros duplicados (Configurações → Clientes) e o PDF do cardápio (Configurações → Cardápio). Nenhum dado do backend é
// apagado: as rotas atendimento/* seguem lá; a ponte do painel só não as oferece.
import { test, expect } from '@playwright/test';
import { DEMO, entrarDemo, post } from './apoio';

test('gerência: sem Atendimento no menu, no sino e em Configurações; /admin/atendimento cai no início', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin`);
  const nav = page.getByRole('navigation', { name: 'Módulos' });
  await expect(nav.getByRole('link', { name: /Atendimento|Conversas/ })).toHaveCount(0);
  await expect(page.locator('[data-modulo="atendimento"]')).toHaveCount(0);
  for (const caminho of ['/admin/atendimento', '/admin/atendimento?filtro=esperando', '/admin/atendimento?conversa=abc']) {
    const r = await page.request.get(`${DEMO}${caminho}`, { maxRedirects: 0 });
    expect(r.status(), caminho).toBe(303);
    expect(r.headers().location, caminho).toBe('/admin');
  }
  // o sino não pede mais o resumo das conversas
  const pedidos: string[] = [];
  page.on('request', (r) => pedidos.push(r.url()));
  await page.goto(`${DEMO}/admin`);
  await expect(page.locator('#avisos')).not.toHaveAttribute('data-fontes', /atendimento/);
  await page.getByRole('button', { name: 'Pendências' }).click();
  await expect(page.locator('[data-avisos-estado]')).not.toHaveText('Consultando…');
  expect(pedidos.filter((u) => u.includes('/admin/api/atendimento/'))).toEqual([]);
  await page.goto(`${DEMO}/admin/configuracoes?secao=atendimento`);
  const secoes = page.getByRole('navigation', { name: 'Grupos de configuração' });
  await expect(secoes.getByText('Clientes', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Base de conhecimento/ })).toHaveCount(0);
  await expect(secoes.getByText('Atendimento', { exact: true })).toHaveCount(0);
});

test('a ponte recusa conversas, campanhas, eventos e base de conhecimento, mesmo para o Proprietário', async ({ page }) => {
  await entrarDemo(page, 'admin');
  for (const r of ['atendimento/conversas', 'atendimento/resumo', 'atendimento/campanhas', 'atendimento/eventos', 'atendimento/conhecimento', 'atendimento/templates']) {
    const res = await page.request.get(`${DEMO}/admin/api/${r}`);
    expect(res.status(), r).toBe(403);
    expect((await res.json()).codigo, r).toBe('modulo_nao_liberado');
  }
  // o que outras telas usam continua: duplicidades (Configurações → Clientes), PDF do cardápio e capacidades
  for (const r of ['atendimento/duplicidades', 'atendimento/cardapio', 'atendimento/capacidades']) {
    expect((await page.request.get(`${DEMO}/admin/api/${r}`)).status(), r).toBe(200);
  }
});

test('Atendente: Modo Operação só com Reservas e Ponto; sem contador de conversas; link antigo de conversa cai na operação', async ({ page }) => {
  await entrarDemo(page, 'operador');
  await page.goto(`${DEMO}/admin/operacao`);
  const secoes = page.getByRole('navigation', { name: /Seções/ });
  await expect(secoes.getByRole('button')).toHaveCount(2);
  await expect(secoes.getByRole('button', { name: /Conversas/ })).toHaveCount(0);
  await expect(page.locator('.op-secoes__contador')).toHaveCount(0);
  const r = await page.request.get(`${DEMO}/admin/atendimento?conversa=abc`, { maxRedirects: 0 });
  expect(r.headers().location).toBe('/admin/operacao');
  await page.goto(`${DEMO}/admin/operacao?secao=atendimento&conversa=abc&filtro=esperando`);
  await expect(secoes.getByRole('button', { name: /Reservas/ })).toHaveAttribute('aria-current', 'page');
  await expect(page).not.toHaveURL(/conversa=|filtro=|secao=atendimento/);
});

test('a página Clientes saiu do menu e os links antigos caem no Marketing (aba Clientes)', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin`);
  await expect(page.getByRole('navigation', { name: 'Módulos' }).getByRole('link', { name: 'Clientes' })).toHaveCount(0);
  const r = await page.request.get(`${DEMO}/admin/clientes?id=c0000000-0000-4000-8000-000000000001`, { maxRedirects: 0 });
  expect(r.status()).toBe(303);
  expect(r.headers()['location']).toBe('/admin/marketing?aba=clientes');
  await page.goto(`${DEMO}/admin/clientes`);
  await expect(page).toHaveURL(`${DEMO}/admin/marketing?aba=clientes`);
  await expect(page.getByRole('table', { name: 'Clientes' })).toBeVisible();
});

test('cadastros duplicados em Configurações → Clientes: liga ao principal sem apagar nada', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/configuracoes?secao=clientes`);
  await page.getByRole('button', { name: /Cadastros duplicados/ }).click();
  const g = page.getByRole('dialog', { name: 'Cadastros duplicados' });
  await expect(g.getByText('Nada é apagado nem fundido.', { exact: false })).toBeVisible();
  const grupo = g.locator('.grupo-duplicado', { hasText: 'Provável mesma pessoa' });
  await grupo.getByRole('button', { name: /Ligar 1 cadastro ao principal/ }).click();
  const confirmar = page.getByRole('dialog', { name: /^Ligar 1 cadastro a / });
  await confirmar.getByLabel('Por que são a mesma pessoa?').fill('Mesmo nome e e-mail, confirmado pelo WhatsApp');
  await confirmar.getByRole('button', { name: 'Ligar' }).click();
  await expect(page.getByText('Cadastros ligados ao principal.')).toBeVisible();
  await expect(g.locator('.grupo-duplicado', { hasText: 'Provável mesma pessoa' })).toHaveCount(0);
});

test('cardápio em PDF em Configurações: a gerência troca a versão sem deploy (07/12)', async ({ page }) => {
  await entrarDemo(page, 'gerente');
  await page.goto(`${DEMO}/admin/configuracoes?secao=cardapio`);
  await page.getByRole('button', { name: /Cardápio \(PDF\)/ }).click();
  const g = page.getByRole('dialog', { name: 'Cardápio e capacidades' });
  await expect(g.getByRole('region', { name: 'PDF do cardápio' })).toContainText('Versão');
  await expect(g.getByRole('link', { name: 'Abrir o PDF vigente' })).toHaveAttribute('href', '/admin/api/atendimento/cardapio/pdf');
  await g.getByRole('button', { name: 'Nova versão' }).click();
  await expect(g.getByLabel('Arquivo PDF')).toHaveAttribute('accept', 'application/pdf,.pdf');
  await expect(g.getByRole('button', { name: 'Usar esta versão' })).toBeDisabled();
  await g.getByLabel('Arquivo PDF').setInputFiles({ name: 'cardapio.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') });
  await g.getByLabel('Versão').fill('2026-12');
  await g.getByLabel('Fonte').fill('Dono, 07/12');
  await g.getByRole('button', { name: 'Usar esta versão' }).click();
  await expect(g.getByText('Na demonstração o PDF não é trocado.')).toBeVisible();
  expect((await post(page.request, `${DEMO}/admin/api/atendimento/cardapio/pdf`, {}, { 'X-Painel': '1', Origin: DEMO })).status()).not.toBe(403);
});
